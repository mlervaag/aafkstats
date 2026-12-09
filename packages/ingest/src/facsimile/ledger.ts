import { isMap, isSeq, parseDocument } from "yaml";
import type { FacsimileLedgerReading, MatchEvent, TimedMatchEvent } from "@aafkstats/schema";
import type { MatchFacts } from "../enrich.js";

/**
 * Fra en lesing i faksimilen til det kampfila og gjennomgangsloggen kan ta imot.
 *
 * Lesingen er gjort i faksimilen, av en assistent eller et menneske. Det koden
 * gjør her er å holde den opp mot seg selv: går målrekka opp i resultatet, og
 * går målene før pause opp i pauseresultatet? En lesing som ikke gjør det, er
 * lest feil et sted og føres ikke. Det fanger ikke et feillest navn.
 */

const GOALS = new Set(["goal", "own_goal", "penalty_goal"]);

/** Lenken til siden i NBs viser. Viseren teller fra 0, utgaven fra 1. */
export function readingUrl(reading: Pick<FacsimileLedgerReading, "issueId" | "page">): string {
  return `https://www.nb.no/items/${reading.issueId}?page=${reading.page - 1}`;
}

/** Første omgang: til og med 45, og tilleggstiden etter 45. */
const firstHalf = (event: FacsimileLedgerReading["events"][number]) => event.minute !== undefined && event.minute <= 45;

const goalsOf = (reading: FacsimileLedgerReading) => reading.events.filter((event) => GOALS.has(event.type));

type ScoredMatch = {
  home: { score: number | null };
  away: { score: number | null };
  extraTime?: { home: number | null; away: number | null };
};

/**
 * Avviket mellom resultatet avisa trykker og resultatet arkivet har, eller null når de stemmer.
 *
 * Avisa trykker sluttresultatet. Arkivet fører stillingen etter ordinær tid i `score` og målene
 * i ekstraomgangene i `extraTime`, så det er summen som skal sammenlignes. Ellers ville en
 * cupkamp som er ført riktig, med 3–3 og 2–0 i ekstraomgangene, se ut som et avvik mot 5–3.
 */
export function printedScoreMismatch(reading: Pick<FacsimileLedgerReading, "printed">, match: ScoredMatch): string | null {
  const home = match.home.score === null ? null : match.home.score + (match.extraTime?.home ?? 0);
  const away = match.away.score === null ? null : match.away.score + (match.extraTime?.away ?? 0);
  if (home === reading.printed.home && away === reading.printed.away) return null;
  const after = match.extraTime ? " etter ekstraomganger" : "";
  return `arkivet har ${home}-${away}${after}, avisa ${reading.printed.home}-${reading.printed.away}`;
}

/** Har hvert mål et minutt? Uten det står målene i lesingens rekkefølge, ikke sortert på minutt. */
export function goalsHaveMinutes(reading: FacsimileLedgerReading): boolean {
  return goalsOf(reading).every((event) => event.minute !== undefined);
}

/** Det som ikke stemmer i lesingen. Tom liste betyr at den kan føres. */
export function readingProblems(reading: FacsimileLedgerReading): string[] {
  const problems: string[] = [];
  const goals = goalsOf(reading);
  if (reading.events.some((event) => event.stoppage !== undefined && event.minute !== 45 && event.minute !== 90 && event.minute !== 105 && event.minute !== 120)) {
    problems.push("tilleggstid etter et minutt som ikke avslutter en omgang");
  }
  // Et mål uten navn stanser lesingen bare når målene skal føres. Holdes de tilbake,
  // kan pause, dommer og tilskuere fra samme boks fortsatt føres.
  if (!reading.eventsWithheld && goals.some((event) => event.type !== "own_goal" && !event.player)) {
    problems.push("mål uten målscorer");
  }
  const count = (team: "home" | "away", only = (_: (typeof goals)[number]) => true) =>
    goals.filter((event) => event.team === team && only(event)).length;
  const home = count("home");
  const away = count("away");
  if (home !== reading.printed.home || away !== reading.printed.away) {
    problems.push(`målrekka gir ${home}-${away}, resultatet er ${reading.printed.home}-${reading.printed.away}`);
  }
  if (reading.halfTime) {
    // Et mål uten minutt kan ha falt i begge omganger, så pausen må ligge mellom
    // målene som sikkert falt før pause og dem pluss de uten minutt.
    const unplaced = (event: (typeof goals)[number]) => event.minute === undefined;
    const fits = (team: "home" | "away", printed: number) =>
      count(team, firstHalf) <= printed && printed <= count(team, firstHalf) + count(team, unplaced);
    if (!fits("home", reading.halfTime.home) || !fits("away", reading.halfTime.away)) {
      problems.push(`målene før pause gir ${count("home", firstHalf)}-${count("away", firstHalf)}, pausen er ${reading.halfTime.home}-${reading.halfTime.away}`);
    }
  }
  if (reading.attendance !== undefined && reading.attendanceApprox !== undefined) {
    problems.push("både tilskuertall og omtrentlig tilskuertall");
  }
  for (const lineup of reading.lineups) {
    if (lineup.starters.length !== 11) problems.push(`${lineup.starters.length} spillere fra start for ${lineup.team}`);
    const all = [...lineup.starters, ...lineup.substitutes.map((entry) => entry.player)];
    if (new Set(all).size !== all.length) problems.push(`samme navn to ganger i laguttaket for ${lineup.team}`);
    for (const entry of lineup.substitutes) {
      if (entry.replaced && !all.includes(entry.replaced)) problems.push(`${entry.player} erstattet ${entry.replaced}, som ikke står i laguttaket`);
    }
  }
  return problems;
}

/**
 * Det i lesingen som ser rart ut, men ikke er en feil: en målscorer som ikke står
 * i laguttaket til laget sitt. Det kan være avisa, og det kan være lesingen.
 */
export function readingRemarks(reading: FacsimileLedgerReading, names: Record<string, string>): string[] {
  const remarks: string[] = [];
  for (const lineup of reading.lineups) {
    const all = new Set([...lineup.starters, ...lineup.substitutes.map((entry) => entry.player)].map((name) => names[name] ?? name));
    for (const event of reading.events) {
      if (event.team !== lineup.team || event.type === "own_goal" || !event.player) continue;
      const surname = (name: string) => name.split(" ").at(-1);
      const player = names[event.player] ?? event.player;
      if (!all.has(player) && ![...all].some((name) => surname(name) === surname(player))) {
        remarks.push(`${player} (${event.type}) står ikke i laguttaket`);
      }
    }
  }
  return remarks;
}

/**
 * Hendelsene kampfila kan ta imot: målene, kortene med minutt og byttene
 * laguttaket gir minutt og utgående spiller for.
 *
 * Har hvert mål et minutt, sorteres alt på minutt. Mangler et mål minuttet, står
 * målene og kortene i den rekkefølgen lesingen har dem, og byttene etter dem. Da er
 * lesingens rekkefølge den eneste kampfila har, og leseren fører målene i den
 * rekkefølgen de falt.
 *
 * Kort uten minutt står i lesingen, men ikke i kampfila, der bare mål kan mangle
 * minuttet. Et selvmål har ingen spiller når avisa bare skriver «selvmål».
 */
export function readingEvents(reading: FacsimileLedgerReading, names: Record<string, string>): MatchEvent[] {
  const name = (value: string) => names[value] ?? value;
  // Holdes hendelsene tilbake, gjelder det mål og kort. Byttene kommer fra
  // laguttaket og føres som før.
  const events = (reading.eventsWithheld ? [] : reading.events)
    .filter((event) => event.minute !== undefined || GOALS.has(event.type))
    .map((event): MatchEvent => ({
      ...(event.minute !== undefined ? { minute: event.minute } : {}),
      ...(event.minute !== undefined && event.stoppage !== undefined ? { stoppage: event.stoppage } : {}),
      type: event.type,
      team: event.team,
      ...(event.player ? { player: name(event.player) } : {}),
    }));
  const substitutions = reading.lineups.flatMap((lineup) => lineup.substitutes
    .filter((entry) => entry.minute !== undefined && entry.replaced)
    .map((entry): TimedMatchEvent => ({
      minute: entry.minute!,
      type: "substitution",
      team: lineup.team,
      player: name(entry.player),
      playerOff: name(entry.replaced!),
    })));
  const byMinute = (left: TimedMatchEvent, right: TimedMatchEvent) =>
    left.minute - right.minute || (left.stoppage ?? 0) - (right.stoppage ?? 0);
  const timed = (event: MatchEvent): event is TimedMatchEvent => event.minute !== undefined;
  if (events.every(timed)) return [...events, ...substitutions].sort(byMinute);
  return [...events, ...substitutions.sort(byMinute)];
}

export function readingFacts(reading: FacsimileLedgerReading, names: Record<string, string>): MatchFacts {
  const events = readingEvents(reading, names);
  return {
    homeHalfTime: reading.halfTime?.home,
    awayHalfTime: reading.halfTime?.away,
    venue: reading.venue,
    attendance: reading.attendance,
    referee: reading.referee,
    events: events.length > 0 ? events : undefined,
  };
}

/** Laguttakene i kampfilas form, med navnene arkivet bruker. */
export function readingLineups(
  reading: FacsimileLedgerReading,
  names: Record<string, string>,
): Array<{ team: "home" | "away"; formation?: string; starters: string[]; subs: string[] }> {
  const name = (value: string) => names[value] ?? value;
  return reading.lineups.map((lineup) => ({
    team: lineup.team,
    ...(lineup.formation ? { formation: lineup.formation } : {}),
    starters: lineup.starters.map(name),
    subs: lineup.substitutes.map((entry) => name(entry.player)),
  }));
}

/** Navnene i lesingen som føres med en annen form, og hvor mange ganger. */
export function renamedPlayers(readings: FacsimileLedgerReading[], names: Record<string, string>): Map<string, number> {
  const used = new Map<string, number>();
  const note = (value: string | undefined) => {
    if (value && names[value]) used.set(value, (used.get(value) ?? 0) + 1);
  };
  for (const reading of readings) {
    for (const event of reading.events) note(event.player);
    for (const lineup of reading.lineups) {
      for (const starter of lineup.starters) note(starter);
      for (const entry of lineup.substitutes) note(entry.player);
    }
  }
  return used;
}

/** Hvordan siden ble lest: åpent for alle, eller med innlogget tilgang. */
export function accessPhrase(openAccess: boolean): string {
  return openAccess
    ? "hos Nasjonalbiblioteket, der avisa er åpen for alle"
    : "med innlogget tilgang hos Nasjonalbiblioteket";
}

/** Hvem som leste, slik lesefila sier det. */
export interface ReadingTrust {
  reader: "assistant" | "human";
  checkedByHuman: boolean;
}

export interface FacsimileReviewEntry {
  matchId: string;
  status: "ocr_correlated";
  reviewMethod: "facsimile";
  facsimileReviewed: true;
  confidence: "high" | "medium";
  canonicalLinked: true;
  evidenceIssues: Array<{
    issueId: string;
    urn: string;
    url: string;
    issued: string;
    page: string;
    reviewMethod: "facsimile";
    facsimileReviewed: true;
    canonicalLinked: true;
    confidence: "high" | "medium";
    genres: string[];
  }>;
  issueId: string;
  urn: string;
  url: string;
  issued: string;
  page: string;
  searchedIssues: number;
  ocrCandidates: number;
  visuallyReviewedPages: number;
  genres: string[];
  fieldsAdded: string[];
  newPlayers: number;
  newEvents: number;
  newHistoricalObservations: number;
  falsePositive: false;
  differentMatch: false;
  note: string;
}

/**
 * Gjennomgangen av én kamp, i formen `newspaper-enrichment-reviews@2` bruker.
 *
 * `ocr_correlated` er statusen de andre faksimilelesingene i loggen også har:
 * det er den som sier at kampen og utgaven hører sammen.
 */
export function reviewEntry(
  reading: FacsimileLedgerReading,
  newspaper: string,
  label: string,
  fieldsAdded: string[],
  newEvents: number,
  newPlayers = 0,
  openAccess = false,
  trust: ReadingTrust = { reader: "assistant", checkedByHuman: false },
): FacsimileReviewEntry {
  const url = readingUrl(reading);
  const page = String(reading.page);
  const score = `${reading.printed.home}–${reading.printed.away}`;
  // «high» er forbeholdt det et menneske har lest eller kontrollert. Én lesing
  // av en assistent er god, men umålt, og skal ikke stå som det sikreste.
  const confidence = trust.reader === "human" || trust.checkedByHuman ? "high" : "medium";
  const readBy = trust.reader === "human"
    ? "Lest av et menneske."
    : trust.checkedByHuman
      ? "Lest av en assistent og kontrollert av et menneske."
      : "Lest én gang av en assistent, ikke kontrollert av et menneske.";
  return {
    matchId: reading.matchId,
    status: "ocr_correlated",
    reviewMethod: "facsimile",
    facsimileReviewed: true,
    confidence,
    canonicalLinked: true,
    evidenceIssues: [{
      issueId: reading.issueId,
      urn: reading.urn,
      url,
      issued: reading.issued,
      page,
      reviewMethod: "facsimile",
      facsimileReviewed: true,
      canonicalLinked: true,
      confidence,
      genres: [reading.genre],
    }],
    issueId: reading.issueId,
    urn: reading.urn,
    url,
    issued: reading.issued,
    page,
    searchedIssues: 1,
    ocrCandidates: 1,
    visuallyReviewedPages: 1,
    genres: [reading.genre],
    fieldsAdded,
    newPlayers,
    newEvents,
    newHistoricalObservations: 0,
    falsePositive: false,
    differentMatch: false,
    note: `Faktaboksen i ${newspaper} ${reading.issued}, side ${page}, bekrefter ${label} ${score}. Lest i faksimile ${accessPhrase(openAccess)}. ${readBy}`,
  };
}

/**
 * Legger gjennomgangene inn i loggen, sortert på kamp, og bytter ut en eldre
 * gjennomgang av samme kamp.
 *
 * Loggen redigeres som dokument og skrives ikke om fra bunnen: den har ankere
 * og en form som andre kommandoer har laget, og en berikelse av 23 kamper skal
 * ikke gi en diff på 700.
 */
export function upsertReviews(text: string, entries: FacsimileReviewEntry[]): string {
  const doc = parseDocument(text);
  const seq = doc.get("entries");
  if (!isSeq(seq)) throw new Error("gjennomgangsloggen mangler entries");
  const idOf = (item: unknown): string => (isMap(item) ? String(item.get("matchId")) : "");
  for (const entry of entries) {
    const existing = seq.items.findIndex((item) => idOf(item) === entry.matchId);
    if (existing >= 0) {
      // Samme utgave lest inn en gang til fyller ingenting nytt. Da skal
      // loggen fortsatt si hva første kjøring fylte, ikke at ingenting ble fylt.
      const before = seq.items[existing];
      const prior = isMap(before) && before.get("issueId") === entry.issueId
        ? (before.toJSON() as Partial<FacsimileReviewEntry>)
        : undefined;
      seq.items[existing] = doc.createNode(prior ? {
        ...entry,
        fieldsAdded: [...new Set([...(prior.fieldsAdded ?? []), ...entry.fieldsAdded])],
        newPlayers: Math.max(prior.newPlayers ?? 0, entry.newPlayers),
        newEvents: Math.max(prior.newEvents ?? 0, entry.newEvents),
      } : entry);
      continue;
    }
    const node = doc.createNode(entry);
    const after = seq.items.findIndex((item) => idOf(item).localeCompare(entry.matchId) > 0);
    seq.items.splice(after < 0 ? seq.items.length : after, 0, node);
  }
  return doc.toString({ lineWidth: 0 });
}
