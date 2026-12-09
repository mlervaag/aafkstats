import type { MatchEvent, TimedMatchEvent } from "@aafkstats/schema";

/**
 * Kampene i en sesongartikkel på italiensk Wikipedia.
 *
 * ## Hvorfor italiensk
 *
 * Norsk Wikipedia har ingen sesongartikler for AaFK. Den italienske har en per
 * sesong fra 2005, og de fleste fører hver obligatoriske kamp i malen
 * `{{Incontro di club}}`: dato, lag, resultat, bane, tilskuertall, dommer og
 * målscorere med minutt. Det er strukturerte felt, ikke prosa, og det er dem
 * vi leser.
 *
 * Ikke alle årganger har kampene. 2006 har bare stallen, og 2018 har ni
 * kamper. Parseren svarer med det som står der, og kallet ser av antallet om
 * artikkelen er verdt å bruke.
 *
 * ## Navn
 *
 * Målscorerne står som `[[Tor Hogne Aarøy|Aarøy]]`. Lenkemålet er det fulle
 * navnet, og det er det vi tar. En målscorer uten lenke står bare med
 * etternavn, og da er etternavnet alt kilden sier.
 *
 * ## Rettigheter
 *
 * Teksten er CC BY-SA og smitter. Det som leses her er ikke tekst: dato,
 * resultat, tilskuertall og hvem som scoret er fakta. Prosaavsnittene i
 * artikkelen røres ikke.
 */

export interface WikipediaSeasonMatch {
  /** ISO-dato. */
  date: string;
  round?: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  venue?: string;
  attendance?: number;
  referee?: string;
  goals: TimedMatchEvent[];
  issues: string[];
  /** Målscorere kilden bare oppgir med etternavn. */
  shortNames: string[];
}

const MONTHS: Record<string, number> = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
  luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12,
};

/** Malene på toppnivå med navnet `name`, med klammene balansert. */
function templates(wikitext: string, name: string): string[] {
  const out: string[] = [];
  const opener = new RegExp(`\\{\\{\\s*${name}\\b`, "gi");
  let found: RegExpExecArray | null;
  while ((found = opener.exec(wikitext)) !== null) {
    let depth = 0;
    let end = -1;
    for (let i = found.index; i < wikitext.length - 1; i++) {
      const pair = wikitext.slice(i, i + 2);
      if (pair === "{{") { depth += 1; i += 1; }
      else if (pair === "}}") { depth -= 1; i += 1; if (depth === 0) { end = i + 1; break; } }
    }
    if (end === -1) break;
    out.push(wikitext.slice(found.index + 2, end - 2));
    opener.lastIndex = end;
  }
  return out;
}

/** Deler på `|` på toppnivå, uten å kløyve lenker og nestede maler. */
function splitTopLevel(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < body.length; i++) {
    const pair = body.slice(i, i + 2);
    if (pair === "{{" || pair === "[[") { depth += 1; current += pair; i += 1; continue; }
    if (pair === "}}" || pair === "]]") { depth -= 1; current += pair; i += 1; continue; }
    if (body[i] === "|" && depth === 0) { parts.push(current); current = ""; continue; }
    current += body[i];
  }
  parts.push(current);
  return parts;
}

function parameters(body: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of splitTopLevel(body).slice(1)) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    map.set(part.slice(0, eq).trim().toLowerCase(), part.slice(eq + 1).trim());
  }
  return map;
}

/** `[[Mål|Tekst]]` → mål, uten parentesen Wikipedia bruker for å skille artikler. */
function linkTarget(value: string): { name: string; linked: boolean } {
  const link = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(value);
  const raw = link ? link[1]! : value.replace(/'''?/g, "");
  return { name: raw.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim(), linked: link !== null };
}

function plain(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const text = linkTarget(value.replace(/<ref[^>]*>.*?<\/ref>|<ref[^>]*\/>/gs, "")).name;
  return text === "" ? undefined : text;
}

function readDate(dayMonth: string | undefined, year: string | undefined): string | undefined {
  const found = /^(\d{1,2})\s*[º°]?\s+([a-zà]+)$/i.exec((dayMonth ?? "").trim());
  const month = found ? MONTHS[found[2]!.toLowerCase()] : undefined;
  if (!found || !month || !/^\d{4}$/.test((year ?? "").trim())) return undefined;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year!.trim()}-${pad(month)}-${pad(Number(found[1]))}`;
}

/**
 * Målene i ett `Marcatori`-felt.
 *
 * Hver målscorer står på sin linje (`<br />`), med navnet og én eller flere
 * `{{Goal|…}}`. Malen tar par av minutt og merke: `{{Goal|27||53}}` er to mål,
 * `{{Goal|60|rig.}}` en straffe og `{{Goal|80|aut.}}` et selvmål. Selvmål står
 * hos laget som fikk målet, og føres der.
 */
function readGoals(field: string, team: "home" | "away", match: WikipediaSeasonMatch): void {
  for (const segment of field.split(/<br\s*\/?>/i)) {
    if (segment.trim() === "") continue;
    const goalTemplates = templates(segment, "Goal");
    const nameText = segment.replace(/\{\{[^}]*\}\}/g, "").replace(/[,;]/g, " ").trim();
    if (goalTemplates.length === 0) {
      match.issues.push(`målscorerlinje uten Goal-mal: «${segment.trim()}»`);
      continue;
    }
    const { name, linked } = linkTarget(nameText);
    if (name === "") { match.issues.push(`mål uten navn: «${segment.trim()}»`); continue; }
    if (!linked && !name.includes(" ")) match.shortNames.push(name);

    for (const template of goalTemplates) {
      const args = template.split("|").slice(1).map((arg) => arg.trim());
      for (let i = 0; i < args.length; i += 2) {
        const minute = /^(\d{1,3})'?(?:\s*\+\s*(\d{1,2}))?$/.exec(args[i] ?? "");
        if (!minute) { match.issues.push(`uleselig minutt i «{{${template}}}»`); continue; }
        const marker = (args[i + 1] ?? "").toLowerCase();
        const type: MatchEvent["type"] = marker.startsWith("rig") ? "penalty_goal" : marker.startsWith("aut") ? "own_goal" : "goal";
        if (marker !== "" && type === "goal") { match.issues.push(`ukjent merke «${marker}» i «{{${template}}}»`); continue; }
        const event: TimedMatchEvent = { minute: Number(minute[1]), type, team, player: name };
        if (minute[2] !== undefined) event.stoppage = Number(minute[2]);
        match.goals.push(event);
      }
    }
  }
}

/** Alle kampene i artikkelen, i den rekkefølgen de står. */
export function parseSeasonMatches(wikitext: string): WikipediaSeasonMatch[] {
  const matches: WikipediaSeasonMatch[] = [];
  for (const body of templates(wikitext, "Incontro di club")) {
    const p = parameters(body);
    const date = readDate(p.get("giornomese"), p.get("anno"));
    const home = plain(p.get("squadra 1"));
    const away = plain(p.get("squadra 2"));
    const homeScore = p.get("punteggio 1");
    const awayScore = p.get("punteggio 2");
    // En mal uten dato, lag eller resultat er en kamp som ikke er spilt, eller
    // en rad noen har begynt på. Den er ikke en kamp vi kan si noe om.
    if (!date || !home || !away || !/^\d+$/.test(homeScore ?? "") || !/^\d+$/.test(awayScore ?? "")) continue;

    const match: WikipediaSeasonMatch = {
      date, home, away,
      homeScore: Number(homeScore), awayScore: Number(awayScore),
      goals: [], issues: [], shortNames: [],
    };
    const round = plain(p.get("turno"));
    if (round) match.round = round;
    const venue = plain(p.get("stadio"));
    if (venue) match.venue = venue;
    const referee = plain(p.get("arbitro"));
    if (referee) match.referee = referee;
    const attendance = (p.get("spettatori") ?? "").replace(/<ref[^>]*>.*?<\/ref>|<ref[^>]*\/>/gs, "").replace(/[.\s]/g, "");
    if (/^\d+$/.test(attendance) && Number(attendance) > 0) match.attendance = Number(attendance);

    readGoals(p.get("marcatori 1") ?? "", "home", match);
    readGoals(p.get("marcatori 2") ?? "", "away", match);
    match.goals.sort((a, b) => a.minute - b.minute || (a.stoppage ?? 0) - (b.stoppage ?? 0));

    // Målene skal gi resultatet. Kamper avgjort etter ekstraomganger og
    // straffer har flere felt i malen enn vi leser, og da er et avvik ventet;
    // det meldes, og hendelsene brukes ikke.
    const homeGoals = match.goals.filter((goal) => goal.team === "home").length;
    const awayGoals = match.goals.filter((goal) => goal.team === "away").length;
    if (homeGoals !== match.homeScore || awayGoals !== match.awayScore) {
      match.issues.push(`målene gir ${homeGoals}-${awayGoals}, resultatet er ${match.homeScore}-${match.awayScore}`);
    }
    matches.push(match);
  }
  return matches;
}

/**
 * Navnene i stallmalen (`{{Calciatore in rosa}}`), fulle.
 *
 * Brukes til én ting: å sette fullt navn på en målscorer artikkelen bare
 * nevner med etternavn. Stallen er artikkelens egen fasit for hvem «Olsen»
 * er det året.
 */
export function parseSquadNames(wikitext: string): string[] {
  const names: string[] = [];
  for (const body of templates(wikitext, "Calciatore in rosa")) {
    const raw = parameters(body).get("nome");
    const name = plain(raw);
    if (name) names.push(name);
  }
  return [...new Set(names)];
}

/**
 * Fullt navn for en kortform, når stallen har nøyaktig én som passer.
 *
 * Kortformen må være en hel hale av navnet: «Olsen» treffer «Lasse Olsen»,
 * ikke «Olsenius». To treff er ikke vårt å velge mellom.
 */
export function expandFromSquad(short: string, squad: string[]): string | undefined {
  const hits = squad.filter((full) => full === short || full.endsWith(` ${short}`));
  return hits.length === 1 ? hits[0] : undefined;
}
