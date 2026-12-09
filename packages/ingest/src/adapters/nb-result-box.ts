import type { MatchEvent, TimedMatchEvent } from "@aafkstats/schema";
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
  /** Mangler når pausen i parentesen ikke lot seg lese. */
  homeHalfTime?: number;
  awayHalfTime?: number;
  attendance?: number;
  /** Banen, når boksen navngir den foran tilskuertallet («Kråmyra: 6098 tilsk.»). */
  venue?: string;
  referee?: string;
  goals: TimedMatchEvent[];
  /** Forhold som gjør at boksen ikke skal brukes. */
  issues: string[];
  /** Ting et menneske kan ville se på. */
  remarks: string[];
}

// OCR-en leser tall som bokstaver og omvendt: «(0-0)» blir «(OG)» eller «(00)»,
// «1-0» blir «lO», «Mål:» blir «Måt» og «Dommer:» blir «Dommen». Mønstrene
// under tåler det. De slipper ikke inn feil av den grunn: målrekka må fortsatt
// ende på sluttresultatet, og resultatet må være arkivets.
const DIGITISH = "0-9OoQGDlI";
const SCORE = new RegExp(`(\\d{1,2})\\s*-\\s*(\\d{1,2})\\s*\\(\\s*([${DIGITISH}]{1,2})\\s*-?\\s*([${DIGITISH}]{0,2})\\s*\\)`, "g");
const GOAL = new RegExp(
  `(?:(?<![\\p{L}\\d])([${DIGITISH}]{1,2})\\s*-\\s*([${DIGITISH}]{1,2})|(?<![\\p{L}\\d-])([${DIGITISH}])([${DIGITISH}])(?=\\s+\\p{Lu}))`
  + "\\s+([^()]+?)\\s*\\(\\s*(str\\.?|straffe|selvmål|selvm\\.?|s\\.m\\.?)?\\s*(\\d{1,3})\\s*\\)",
  "giu",
);
const GOALS_LABEL = /M[åa][lt1i]\s*[:;.]?\s+(?=[0-9OoQGDlI])/u;
// Punktum etter en forbokstav eller en forkortelse er en del av navnet. Ellers ble
// «Hans Chr. Stormoen» til «Hans Chr» og «Jon E. Skjervold» til «Jon E».
const REFEREE = /Domme[rn]\s*[:;]?\s+([\p{Lu}][\p{L} .'-]{3,40}?)(?:,|(?<![\s.](?:\p{Lu}|Chr|Kr|Th|Joh))\.|$| [¦■•●])/u;
/** Der målrekka slutter og noe annet begynner. */
const AFTER_GOALS = /Gult kort|Gule kort|Rødt kort|Røde kort|Utvist|Domme[rn]\b|Tilskuere\s*:|[¦■•●]/u;
/** Der lagnavnene begynner: etter forrige boks, forrige setning eller en overskrift. */
const BEFORE_TEAMS = /.*(?:[¦■•●|]|\.\s|:\s|\d\s{2,}|\b[A-Z]\s(?=\p{Lu}))/su;

/** Sifferet et OCR-tegn står for. */
function ocrDigits(raw: string): number | undefined {
  const digits = raw.replace(/[OoQGD]/g, "0").replace(/[lI]/g, "1");
  return /^\d{1,2}$/.test(digits) ? Number(digits) : undefined;
}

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
      goals: [], issues: [], remarks: [],
    };
    // «(3-0)», «(30)», «(OG)»: to tegn, med eller uten strek.
    const inner = `${hit[3]}${hit[4]}`;
    const halfHome = hit[4] === "" ? ocrDigits(inner.slice(0, 1)) : ocrDigits(hit[3]!);
    const halfAway = hit[4] === "" ? ocrDigits(inner.slice(1)) : ocrDigits(hit[4]!);
    if (halfHome !== undefined && halfAway !== undefined && halfHome <= box.homeScore && halfAway <= box.awayScore) {
      box.homeHalfTime = halfHome;
      box.awayHalfTime = halfAway;
    }

    // Tre former: «1.299 tilskuere.», «Kråmyra: 6098 tilsk.» og
    // «Kråmyra stadion 764 tilskuere». De to siste navngir banen.
    const attendance = /^\s*-?\s*(?:([\p{Lu}][\p{L} ./-]{1,30}?)\s*:?\s+)?(\d[\d.\s]{0,8}?)\s*tilsk(?:uere|\.)/u.exec(tail)
      ?? /()Tilskuere\s*:\s*(\d[\d.\s]{0,8})/iu.exec(tail);
    if (attendance) {
      const value = readNumber(attendance[2]!);
      if (value !== undefined) box.attendance = value;
      if (attendance[1]) box.venue = attendance[1].trim();
    }

    const referee = REFEREE.exec(tail);
    if (referee) box.referee = referee[1]!.trim();

    const goalsAt = GOALS_LABEL.exec(tail);
    if (goalsAt) {
      const rest = tail.slice(goalsAt.index + goalsAt[0].length);
      const stop = AFTER_GOALS.exec(rest);
      const goalText = stop ? rest.slice(0, stop.index) : rest;
      let running = { home: 0, away: 0 };
      for (const goal of goalText.matchAll(GOAL)) {
        const home = ocrDigits(goal[1] ?? goal[3] ?? "");
        const away = ocrDigits(goal[2] ?? goal[4] ?? "");
        if (home === undefined || away === undefined) continue;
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
        const player = goal[5]!.replace(/^[\s,;.]+|[\s,;.]+$/g, "").replace(/^og\s+/i, "").replace(/\s+/g, " ");
        // «2-0 Selvmål (61)»: avisa oppgir ikke hvem, og da gjør ikke vi det heller.
        if (/^selvmål$/i.test(player)) {
          box.goals.push({ minute: Number(goal[7]), type: "own_goal", team });
          continue;
        }
        const type: MatchEvent["type"] = marker.startsWith("str") ? "penalty_goal" : marker === "" ? "goal" : "own_goal";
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

    // Etternavn alene betyr samme mann som tidligere i boksen, som hos RSSSF:
    // «Hans Jørgen Andersen (55) … Andersen (70)».
    const seen: string[] = [];
    for (const goal of box.goals) {
      if (!goal.player) continue;
      const short = goal.player;
      if (!short.includes(" ")) {
        const full = [...new Set(seen.filter((name) => name.endsWith(` ${short}`)))];
        if (full.length === 1) goal.player = full[0]!;
      }
      seen.push(goal.player);
    }

    // Pausen skal være målene til og med det 45. minutt. Et mål på overtid i
    // første omgang trykkes som «(45)», så dette går opp når boksen er rett lest.
    if (box.issues.length === 0 && box.homeHalfTime !== undefined && box.awayHalfTime !== undefined) {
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
  // «Årøy» og «Aarøy» er samme navn; begge foldes til samme form før de sammenlignes.
  const fold = (value: string) => value.toLowerCase().replace(/å/g, "aa").replace(/ø/g, "oe").replace(/æ/g, "ae");
  const lower = name.toLowerCase();
  const exact = all.find((entry) => entry.toLowerCase() === lower)
    ?? ((): string | undefined => {
      const folded = all.filter((entry) => fold(entry) === fold(name));
      return folded.length === 1 ? folded[0] : undefined;
    })();
  if (exact) return exact;
  // Ett ord i navnet er to tegn unna, resten er likt: «Joachim Austnes» og
  // «Joakim Austnes», «Amund Skin» og «Amund Skiri». Ordet må begynne på samme
  // bokstav, så «Lasse Nilsen» ikke blir «Lasse Olsen».
  const sameSurnameCloseFirstName = (entry: string): boolean => {
    const a = entry.toLowerCase().split(" ");
    const b = lower.split(" ");
    if (a.length !== b.length || a.length < 2) return false;
    const differing = a.map((token, index) => [token, b[index]!] as const).filter(([left, right]) => left !== right);
    return differing.length === 1
      && differing[0]![0][0] === differing[0]![1][0]
      && editDistance(differing[0]![0], differing[0]![1]) <= 2;
  };
  const candidates = all.filter((entry) =>
    (Math.abs(entry.length - name.length) <= 1 && editDistance(entry.toLowerCase(), lower) <= 1)
    || sameSurnameCloseFirstName(entry)
    || (name.includes(" ") && entry.includes(" ") && sameNameWrittenDifferently(entry, name) && entry.split(" ").length !== name.split(" ").length)
    // Etternavnet alene, også når det er to ord: «Holm», «dos Santos».
    || (name.split(" ").length <= 2 && entry.split(" ").length > name.split(" ").length && entry.toLowerCase().endsWith(` ${lower}`)),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}

/**
 * Én skrivemåte per spiller for en hel kjøring.
 *
 * Samme mann står i mange bokser, og OCR-en leser ham ikke likt hver gang:
 * «Erling Ytterland», «Erling Ytteriand», «Erling Vtterland». Hver boks for
 * seg kan ikke avgjøre hva som er rett, men sesongen sett under ett kan:
 *
 * 1. Et navn avisa har trykt likt minst tre ganger, står. Det er sterkere
 *    belegg enn én forekomst i arkivet, som kan være en annen kildes skrivefeil.
 * 2. Ellers brukes navnet arkivet eller regel 1 kjenner, når lesningen peker
 *    på nøyaktig ett.
 * 3. Ellers samles lesningene som ligner hverandre, og den som ligger nærmest
 *    alle de andre brukes for hele gruppa.
 *
 * `readings` er hver lesning, med gjentakelser.
 */
export function canonicalNames(readings: string[], known: Iterable<string>): Map<string, string> {
  const counts = new Map<string, number>();
  for (const name of readings) counts.set(name, (counts.get(name) ?? 0) + 1);
  const squash = (value: string) => value.toLowerCase().replace(/\s+/g, "");
  const firm = [...counts].filter(([, count]) => count >= 3).map(([name]) => name);
  const trusted = [...new Set([...firm, ...known])];
  const result = new Map<string, string>();
  const loose: string[] = [];

  for (const name of counts.keys()) {
    if (firm.includes(name)) { result.set(name, name); continue; }
    // Regel 1 foran arkivet: «Paulo» trykt åtte ganger slår én «Paolo».
    const viaFirm = knownNameFor(name, firm);
    const target = viaFirm ?? knownNameFor(name, trusted);
    if (target) result.set(name, target);
    else loose.push(name);
  }

  const alike = (a: string, b: string) =>
    knownNameFor(a, [b]) !== undefined || knownNameFor(b, [a]) !== undefined || editDistance(squash(a), squash(b)) <= 2;
  const remaining = new Set(loose);
  while (remaining.size > 0) {
    const [seed] = remaining;
    const group = [seed!];
    remaining.delete(seed!);
    for (let i = 0; i < group.length; i++) {
      for (const other of [...remaining]) {
        if (alike(group[i]!, other)) { group.push(other); remaining.delete(other); }
      }
    }
    const cost = (name: string) => group.reduce((total, other) => total + editDistance(squash(name), squash(other)), 0);
    const best = [...group].sort((a, b) =>
      cost(a) - cost(b) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0)
      // «Ytt erland» og «Ytterland» er like langt fra de andre. Færrest ord
      // vinner: et mellomrom midt i et navn er OCR-en, ikke navnet.
      || a.split(" ").length - b.split(" ").length || a.localeCompare(b, "nb"))[0]!;
    for (const name of group) result.set(name, best);
  }
  return result;
}
