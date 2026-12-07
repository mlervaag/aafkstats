import type { MatchEvent } from "@aafkstats/schema";
import { sameNameWrittenDifferently } from "../enrich.js";

/**
 * Resultatboksen i en avis: én kamp, én linje fakta.
 *
 * ## Hva den er
 *
 * Riksavisene trykker NTBs resultatservice for de øverste divisjonene. Hver
 * kamp er en liten boks i samme form:
 *
 *     Skeid - Aalesund 4-1 (3-0)
 *     1.299 tilskuere.
 *     Mål: 1-0 Daniel Braaten (6), 2-0 Stian Theting (37), … 4-1 Daniel Braaten (80).
 *     Gult kort: Espen Grina, Skeid. Eirik Hoseth, Aalesund.
 *
 * Det er fakta på fast form, ikke et referat, og det er derfor de lar seg lese
 * maskinelt: resultatet, pausen og målrekka må gå opp mot hverandre, og gjør
 * de ikke det, er boksen feillest og brukes ikke.
 *
 * ## Hvorfor denne veien
 *
 * For 1. divisjon 2001–2006 har ingen åpen, strukturert kilde mer enn
 * resultatet. Sunnmørsposten er lukket hos Nasjonalbiblioteket fra 1936, og
 * API-et gir ikke lenger tekst rundt et søketreff. Dagsavisen er derimot åpen
 * for alle fra 1998, med sideteksten tilgjengelig, og boksen står der dagen
 * etter kampen.
 *
 * ## Hva som er sikkert, og hva som ikke er det
 *
 * Tallene kontrollerer hverandre: målrekka må ende på sluttresultatet, og
 * resultatet må være det arkivet har. Navnene har ingen slik kontroll. De er
 * lest med OCR fra avistrykk, og «Braaten» kan være «Braathen». Kallet sier
 * derfor fra om at navnene ikke er kontrollert mot faksimilen, og retter bare
 * et AaFK-navn når det ligger ett tegn fra et navn arkivet kjenner.
 *
 * Kortene står uten minutt og leses ikke.
 */

export interface ResultBox {
  /** Teksten foran resultatet: de to lagene, slik OCR-en satte dem sammen. */
  teams: string;
  homeScore: number;
  awayScore: number;
  homeHalfTime: number;
  awayHalfTime: number;
  attendance?: number;
  /** Banen, når boksen navngir den foran tilskuertallet («Kråmyra: 6098 tilsk.»). */
  venue?: string;
  referee?: string;
  goals: MatchEvent[];
  /** Forhold som gjør at boksen ikke skal brukes. */
  issues: string[];
  /** Ting et menneske kan ville se på. */
  remarks: string[];
}

const SCORE = /(\d{1,2})\s*-\s*(\d{1,2})\s*\(\s*(\d{1,2})\s*-\s*(\d{1,2})\s*\)/g;
// Stillingen står som «3-0», men OCR-en mister av og til streken og gir «30».
// Den formen godtas bare for to enkeltsifre rett foran et navn, og målrekka må
// uansett gå opp, så en feiltolkning stopper boksen i stedet for å slippe inn.
const GOAL = /(?:(\d{1,2})\s*-\s*(\d{1,2})|(?<![\d-])(\d)(\d)(?=\s+\p{Lu}))\s+([^()]+?)\s*\(\s*(str\.?|straffe|selvmål|selvm\.?|s\.m\.?)?\s*(\d{1,3})\s*\)/giu;
/** Der målrekka slutter og noe annet begynner. */
const AFTER_GOALS = /Gult kort|Gule kort|Rødt kort|Røde kort|Utvist|Dommer\s*:|Tilskuere\s*:|[¦■•●]/u;
/** Der lagnavnene begynner: etter forrige boks, forrige setning eller en overskrift. */
const BEFORE_TEAMS = /.*(?:[¦■•●|]|\.\s|:\s|\d\s{2,})/su;

function readNumber(raw: string): number | undefined {
  const digits = raw.replace(/[.\s]/g, "");
  return /^\d{1,6}$/.test(digits) && Number(digits) > 0 ? Number(digits) : undefined;
}

/** Alle resultatbokser i sideteksten, i den rekkefølgen de står. */
export function parseResultBoxes(text: string): ResultBox[] {
  const page = text.replace(/\s+/g, " ");
  const hits = [...page.matchAll(SCORE)];
  const boxes: ResultBox[] = [];

  for (const [index, hit] of hits.entries()) {
    const start = hit.index!;
    const head = page.slice(Math.max(0, start - 70), start);
    const teams = head.replace(BEFORE_TEAMS, "").replace(/\s+-\s+|\s+-$|^-\s+/g, " ").trim();
    const end = index + 1 < hits.length ? hits[index + 1]!.index! : Math.min(page.length, start + 900);
    const tail = page.slice(start + hit[0].length, end);

    const box: ResultBox = {
      teams,
      homeScore: Number(hit[1]), awayScore: Number(hit[2]),
      homeHalfTime: Number(hit[3]), awayHalfTime: Number(hit[4]),
      goals: [], issues: [], remarks: [],
    };

    // To former: «1.299 tilskuere.» og «Kråmyra: 6098 tilsk.». Den siste
    // navngir banen, og den tas med.
    const attendance = /^\s*-?\s*(?:([\p{L}][\p{L} .-]{1,30}?)\s*:\s*)?([\d.\s]{1,9}?)\s*tilsk(?:uere|\.)/iu.exec(tail)
      ?? /()Tilskuere\s*:\s*([\d.\s]{1,9})/iu.exec(tail);
    if (attendance) {
      const value = readNumber(attendance[2]!);
      if (value !== undefined) box.attendance = value;
      if (attendance[1]) box.venue = attendance[1].trim();
    }

    const referee = /Dommer\s*:\s*([\p{L}][\p{L} .'-]{3,40}?)(?:,|\.|$| ¦)/u.exec(tail);
    if (referee) box.referee = referee[1]!.trim();

    const goalsAt = /Mål\s*:/iu.exec(tail);
    if (goalsAt) {
      const rest = tail.slice(goalsAt.index + goalsAt[0].length);
      const stop = AFTER_GOALS.exec(rest);
      const goalText = stop ? rest.slice(0, stop.index) : rest;
      let running = { home: 0, away: 0 };
      for (const goal of goalText.matchAll(GOAL)) {
        const home = Number(goal[1] ?? goal[3]);
        const away = Number(goal[2] ?? goal[4]);
        let team: "home" | "away";
        if (home === running.home + 1 && away === running.away) team = "home";
        else if (away === running.away + 1 && home === running.home) team = "away";
        else {
          box.issues.push(`stillingen ${home}-${away} følger ikke av ${running.home}-${running.away}`);
          running = { home, away };
          continue;
        }
        running = { home, away };
        const marker = (goal[6] ?? "").toLowerCase();
        const type: MatchEvent["type"] = marker.startsWith("str") ? "penalty_goal" : marker === "" ? "goal" : "own_goal";
        const player = goal[5]!.replace(/^[\s,;.]+|[\s,;.]+$/g, "").replace(/^og\s+/i, "").replace(/\s+/g, " ");
        if (!/^\p{L}[\p{L} .'-]{1,40}$/u.test(player)) {
          box.issues.push(`uleselig målscorer: «${player}»`);
          continue;
        }
        box.goals.push({ minute: Number(goal[7]), type, team, player });
      }
      if (running.home !== box.homeScore || running.away !== box.awayScore) {
        box.issues.push(`målrekka ender på ${running.home}-${running.away}, resultatet er ${box.homeScore}-${box.awayScore}`);
      }
    } else if (box.homeScore + box.awayScore > 0) {
      box.issues.push("boksen har mål, men ingen målrekke");
    }

    // Pausen skal være målene til og med det 45. minutt. Et mål på overtid i
    // første omgang trykkes som «(45)», så dette går opp når boksen er rett lest.
    if (box.issues.length === 0) {
      const first = box.goals.filter((goal) => goal.minute <= 45);
      const home = first.filter((goal) => goal.team === "home").length;
      const away = first.filter((goal) => goal.team === "away").length;
      if (home !== box.homeHalfTime || away !== box.awayHalfTime) {
        box.remarks.push(`pausen står som ${box.homeHalfTime}-${box.awayHalfTime}, målene før pause gir ${home}-${away}`);
      }
    }
    boxes.push(box);
  }
  return boxes;
}

/** Hvilken side AaFK står på i lagteksten, når den sier det. */
export function aafkSide(teams: string): "home" | "away" | undefined {
  const at = teams.search(/Aalesund|AaFK|Ålesund/i);
  if (at === -1) return undefined;
  const before = teams.slice(0, at).trim();
  const after = teams.slice(at).replace(/^(?:Aalesunds?|AaFK|Ålesund)\s*/i, "").trim();
  if (before === "" && after !== "") return "home";
  if (before !== "" && after === "") return "away";
  return undefined;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}

/**
 * Navnet arkivet kjenner, når navnet i boksen peker på nøyaktig ett.
 *
 * Tre måter et navn kan peke på: det er likt, det ligger ett tegn unna
 * («Thor Hogne Aarøy»), eller det er samme navn med eller uten mellomnavn
 * («Joakim Rune Austnes»), eller det er bare etternavnet («Holm»). Ett tegn
 * er grensen for skrivefeil: «Lasse Nilsen» blir ikke «Lasse Olsen». Peker
 * navnet på flere, står det som avisa skrev det.
 */
export function knownNameFor(name: string, known: Iterable<string>): string | undefined {
  const all = [...new Set(known)];
  const lower = name.toLowerCase();
  const exact = all.find((entry) => entry.toLowerCase() === lower);
  if (exact) return exact;
  // Samme etternavn og et fornavn to tegn unna: «Joachim Austnes» og «Joakim
  // Austnes». Etternavnet må være helt likt for at fornavnet skal få slingre.
  const sameSurnameCloseFirstName = (entry: string): boolean => {
    const a = entry.toLowerCase().split(" ");
    const b = lower.split(" ");
    return a.length === b.length && a.length >= 2
      && a.slice(1).join(" ") === b.slice(1).join(" ")
      && a[0]![0] === b[0]![0]
      && editDistance(a[0]!, b[0]!) <= 2;
  };
  const candidates = all.filter((entry) =>
    (Math.abs(entry.length - name.length) <= 1 && editDistance(entry.toLowerCase(), lower) <= 1)
    || sameSurnameCloseFirstName(entry)
    || (name.includes(" ") && entry.includes(" ") && sameNameWrittenDifferently(entry, name) && entry.split(" ").length !== name.split(" ").length)
    || (!name.includes(" ") && entry.toLowerCase().endsWith(` ${lower}`)),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}
