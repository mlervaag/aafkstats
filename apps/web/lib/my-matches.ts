import { resolveRetiredMatchId, type MatchIdEntry } from "./retired-match";
import type { Result } from "./score";

/**
 * «Mine kamper»: kampene leseren selv har krysset av.
 *
 * Fila her er ren regning og kjenner verken databasen eller nettleseren. Lista
 * leses og skrives i `my-matches-store.ts`, og kampdataene lages i
 * `my-matches-data.ts` ved bygging.
 *
 * Nettstedet får aldri vite hvilke kamper noen har krysset av. Derfor henter
 * siden hele kampregisteret og regner ut tallene hos leseren, i stedet for å
 * spørre en tjener om «tallene for disse kampene».
 */

/** Bitene i `flags`. Pakket, fordi fila har én rad for hver kamp i arkivet. */
export const FLAG = { home: 1, extraTime: 2, penalties: 4, wonPenalties: 8, neutral: 16, league: 32 } as const;

/**
 * Én kamp, pakket som en rad med tall.
 *
 * Datoen står ikke for seg: den er de ti første tegnene i kamp-ID-en.
 */
export type PackedMatch = [
  id: string,
  season: number,
  club: number,
  flags: number,
  aafkScore: number | null,
  opponentScore: number | null,
  /** Plassen i `venues`, eller -1 når arkivet ikke vet hvor kampen gikk. */
  venue: number,
  competition: number,
  /** Plassene i `people` til AaFK-spillerne som var på banen. */
  players: number[],
  /** Par av plass i `people` og antall mål. */
  goals: number[],
];

export interface MyMatchesData {
  clubs: [id: string, name: string][];
  venues: [id: string, name: string, isHome: 0 | 1][];
  competitions: string[];
  /** Uten person-ID når arkivet bare har navnet slik kilden skrev det. */
  people: [name: string, id: string | null][];
  /** Spilte kamper, nyeste først. */
  matches: PackedMatch[];
}

export interface MyMatch {
  id: string;
  date: string;
  season: number;
  clubId: string;
  opponent: string;
  isHome: boolean;
  neutral: boolean;
  league: boolean;
  competition: string;
  aafkScore: number | null;
  opponentScore: number | null;
  afterExtraTime: boolean;
  decidedOnPenalties: boolean;
  wonOnPenalties: boolean | null;
  result: Result | null;
  venue: { id: string; name: string; isHome: boolean } | null;
  players: number[];
  goals: [person: number, count: number][];
}

export function unpackMatches(data: MyMatchesData): MyMatch[] {
  return data.matches.map(([id, season, club, flags, aafkScore, opponentScore, venue, competition, players, goals]) => {
    const penalties = (flags & FLAG.penalties) !== 0;
    const place = venue < 0 ? undefined : data.venues[venue];
    const pairs: [number, number][] = [];
    for (let i = 0; i < goals.length; i += 2) pairs.push([goals[i]!, goals[i + 1]!]);
    return {
      id,
      date: id.slice(0, 10),
      season,
      clubId: data.clubs[club]![0],
      opponent: data.clubs[club]![1],
      isHome: (flags & FLAG.home) !== 0,
      neutral: (flags & FLAG.neutral) !== 0,
      league: (flags & FLAG.league) !== 0,
      competition: data.competitions[competition]!,
      aafkScore,
      opponentScore,
      afterExtraTime: (flags & FLAG.extraTime) !== 0,
      decidedOnPenalties: penalties,
      wonOnPenalties: penalties ? (flags & FLAG.wonPenalties) !== 0 : null,
      result: aafkScore === null || opponentScore === null
        ? null
        : aafkScore > opponentScore ? "S" : aafkScore < opponentScore ? "T" : "U",
      venue: place ? { id: place[0], name: place[1], isHome: place[2] === 1 } : null,
      players,
      goals: pairs,
    };
  });
}

export interface Tally {
  id: string | null;
  name: string;
  count: number;
}

export interface MyMatchesSummary {
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  /** Av de uavgjorte: hvor mange AaFK vant og tapte på straffer. */
  penaltyWins: number;
  penaltyLosses: number;
  goalsFor: number;
  goalsAgainst: number;
  first: MyMatch | null;
  last: MyMatch | null;
  opponents: Tally[];
  venues: (Tally & { isHome: boolean })[];
  players: Tally[];
  scorers: Tally[];
  /** Kamper der arkivet kjenner minst elleve AaFK-spillere. */
  withLineup: number;
  withoutVenue: number;
}

/** Så mange må være kjent for at laget regnes som kjent, ikke bare målscorerne. */
const FULL_TEAM = 11;

function ranked<T extends Tally>(tallies: Iterable<T>): T[] {
  return [...tallies].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "nb"));
}

/** Tallene over kampene i lista. `seen` er kampene, i samme rekkefølge som registeret. */
export function summarise(data: MyMatchesData, seen: readonly MyMatch[]): MyMatchesSummary {
  const opponents = new Map<string, Tally>();
  const venues = new Map<string, Tally & { isHome: boolean }>();
  const players = new Map<number, Tally>();
  const scorers = new Map<number, Tally>();
  const addPerson = (into: Map<number, Tally>, person: number, count: number) => {
    const known = into.get(person);
    if (known) known.count += count;
    else into.set(person, { id: data.people[person]![1], name: data.people[person]![0], count });
  };

  const summary = {
    matches: seen.length, wins: 0, draws: 0, losses: 0, penaltyWins: 0, penaltyLosses: 0,
    goalsFor: 0, goalsAgainst: 0, withLineup: 0, withoutVenue: 0,
  };
  for (const match of seen) {
    if (match.result === "S") summary.wins += 1;
    if (match.result === "U") summary.draws += 1;
    if (match.result === "T") summary.losses += 1;
    if (match.wonOnPenalties === true) summary.penaltyWins += 1;
    if (match.wonOnPenalties === false) summary.penaltyLosses += 1;
    summary.goalsFor += match.aafkScore ?? 0;
    summary.goalsAgainst += match.opponentScore ?? 0;
    if (match.players.length >= FULL_TEAM) summary.withLineup += 1;

    const opponent = opponents.get(match.clubId);
    if (opponent) opponent.count += 1;
    else opponents.set(match.clubId, { id: match.clubId, name: match.opponent, count: 1 });

    if (!match.venue) summary.withoutVenue += 1;
    else {
      const venue = venues.get(match.venue.id);
      if (venue) venue.count += 1;
      else venues.set(match.venue.id, { ...match.venue, count: 1 });
    }
    for (const person of match.players) addPerson(players, person, 1);
    for (const [person, count] of match.goals) addPerson(scorers, person, count);
  }

  const byDate = [...seen].sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...summary,
    first: byDate[0] ?? null,
    last: byDate.at(-1) ?? null,
    opponents: ranked(opponents.values()),
    venues: ranked(venues.values()),
    players: ranked(players.values()),
    scorers: ranked(scorers.values()),
  };
}

/** En ID slik arkivet skriver dem. Alt annet i en lagret eller lastet fil hoppes over. */
const MATCH_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]{1,120}$/;

/** Langt over antallet kamper AaFK har spilt. Stopper bare en fil som er noe helt annet. */
const MAX_MATCHES = 10_000;

/**
 * Kamp-ID-ene i en lagret liste eller en nedlastet fil, eller `null` når
 * teksten ikke er en slik liste.
 *
 * Innholdet er noe leseren kan ha redigert selv, så hver oppføring prøves for
 * seg. En fil med én ødelagt linje skal ikke koste resten av lista.
 */
export function parseMyMatches(text: string): string[] | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const list = typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as { matches?: unknown }).matches
    : undefined;
  if (!Array.isArray(list) || list.length > MAX_MATCHES) return null;
  const ids = new Set<string>();
  for (const entry of list as unknown[]) {
    const id = typeof entry === "object" && entry !== null ? (entry as { id?: unknown }).id : entry;
    if (typeof id === "string" && MATCH_ID.test(id)) ids.add(id);
  }
  return [...ids].sort();
}

export function serialiseMyMatches(ids: Iterable<string>): string {
  return JSON.stringify({ version: 1, matches: [...new Set(ids)].sort() });
}

/** Fila leseren laster ned. Kampen står med ord også, så den kan leses uten nettstedet. */
export function exportMyMatches(seen: readonly MyMatch[], unknown: readonly string[], describe: (match: MyMatch) => string): string {
  return `${JSON.stringify({
    from: "aafkarkivet.no/mine-kamper",
    version: 1,
    matches: [
      ...[...seen].sort((a, b) => a.date.localeCompare(b.date)).map((match) => ({ id: match.id, match: describe(match) })),
      ...unknown.map((id) => ({ id })),
    ],
  }, null, 2)}\n`;
}

/**
 * Lista holdt mot arkivet slik det er nå.
 *
 * En kamp-ID er dato pluss lag, og begge deler rettes når bedre kilder dukker
 * opp. Den som krysset av kampen før rettelsen, skal ikke miste den, så gamle
 * ID-er følges med samme regel som gamle lenker. Den som ikke lar seg følge,
 * blir stående i lista og sies fra om, i stedet for å forsvinne i det stille.
 */
export function matchUp(ids: readonly string[], matches: readonly MyMatch[]): { seen: MyMatch[]; unknown: string[]; moved: boolean } {
  const known = new Set(matches.map((match) => match.id));
  const wanted = new Set<string>();
  const unknown: string[] = [];
  let index: MatchIdEntry[] | null = null;
  let moved = false;
  for (const id of ids) {
    if (known.has(id)) {
      wanted.add(id);
      continue;
    }
    index ??= matches.map((match) => ({ matchId: match.id, date: match.date }));
    const current = resolveRetiredMatchId(id, index);
    if (current) {
      wanted.add(current);
      moved = true;
    } else {
      unknown.push(id);
    }
  }
  return { seen: matches.filter((match) => wanted.has(match.id)), unknown, moved };
}
