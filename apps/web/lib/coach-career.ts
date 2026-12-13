import type { CoachMatch } from "@aafkstats/query/services/coach-matches";

export type { CoachMatch } from "@aafkstats/query/services/coach-matches";

/**
 * Utregningene bak trenerdelen av personsiden.
 *
 * Rene funksjoner, slik at tallene på siden og testene bruker samme regel.
 * Hvilken trener kampen hører til, er avgjort i byggesteget; her telles bare.
 */

/** Treningskamper står i kamploggen, men ikke i en treners tall. */
export const counts = (match: Pick<CoachMatch, "competitionType">): boolean => match.competitionType !== "friendly";

export interface CoachTotals {
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Seriekamper i ordinær serie, uten kvalifisering. */
  leagueMatches: number;
  /** Poeng med tre for seier, i de samme seriekampene. */
  leaguePoints: number;
}

export function coachTotals(matches: CoachMatch[]): CoachTotals {
  const sum: CoachTotals = { matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, leagueMatches: 0, leaguePoints: 0 };
  for (const match of matches) {
    sum.matches++;
    if (match.result === "S") sum.wins++;
    else if (match.result === "U") sum.draws++;
    else if (match.result === "T") sum.losses++;
    sum.goalsFor += match.aafkScore ?? 0;
    sum.goalsAgainst += match.opponentScore ?? 0;
    if (match.competitionType === "league" && match.stage === "regular_season") {
      sum.leagueMatches++;
      sum.leaguePoints += match.result === "S" ? 3 : match.result === "U" ? 1 : 0;
    }
  }
  return sum;
}

export const percent = (part: number, whole: number): number => (whole === 0 ? 0 : Math.round((100 * part) / whole));

export const decimal = (value: number, digits = 2): string => value.toFixed(digits).replace(".", ",");

/** Resultatet slik det står på kampsiden: hjemmelaget først. */
export function scoreText(match: Pick<CoachMatch, "isHome" | "aafkScore" | "opponentScore">): string {
  if (match.aafkScore === null || match.opponentScore === null) return "–";
  return match.isHome ? `${match.aafkScore}–${match.opponentScore}` : `${match.opponentScore}–${match.aafkScore}`;
}

export const fixtureText = (match: Pick<CoachMatch, "isHome" | "opponent">): string =>
  match.isHome ? `AaFK – ${match.opponent}` : `${match.opponent} – AaFK`;

/** En vunnet cupfinale, også på straffer. */
export function wonFinal(match: CoachMatch): boolean {
  return match.competitionType === "national_cup" && match.stage === "final" &&
    (match.result === "S" || (match.decidedOnPenalties && match.wonOnPenalties));
}

export interface UnbeatenRun {
  length: number;
  from: string;
  to: string;
}

/** Den lengste rekka av tellende kamper uten tap, den første ved likt. */
export function longestUnbeaten(matches: CoachMatch[]): UnbeatenRun | null {
  let best: UnbeatenRun | null = null;
  let current = null as UnbeatenRun | null;
  for (const match of matches) {
    // Samme regel som rekkene på motstandersidene: en straffekamp står som
    // uavgjort i tellingen, men et straffetap avbryter en rekke uten tap. AaFK
    // røk ut av cupen, og «ubeseiret» ville sagt noe annet.
    if (match.result === "T" || (match.decidedOnPenalties && !match.wonOnPenalties)) {
      current = null;
      continue;
    }
    if (match.result === null) continue;
    current = current === null
      ? { length: 1, from: match.date, to: match.date }
      : { length: current.length + 1, from: current.from, to: match.date };
    if (!best || current.length > best.length) best = current;
  }
  return best;
}

/** Største seier og største tap etter målforskjell, med flest mål som skille. */
export function extremes(matches: CoachMatch[]): { win: CoachMatch | null; loss: CoachMatch | null } {
  let win: CoachMatch | null = null;
  let loss: CoachMatch | null = null;
  for (const match of matches) {
    if (match.aafkScore === null || match.opponentScore === null) continue;
    const diff = match.aafkScore - match.opponentScore;
    if (diff > 0 && (!win || diff > win.aafkScore! - win.opponentScore! || (diff === win.aafkScore! - win.opponentScore! && match.aafkScore > win.aafkScore!))) win = match;
    if (diff < 0 && (!loss || diff < loss.aafkScore! - loss.opponentScore! || (diff === loss.aafkScore! - loss.opponentScore! && match.opponentScore > loss.opponentScore!))) loss = match;
  }
  return { win, loss };
}

// ── Filtre ────────────────────────────────────────────────────────────────

export type CompetitionGroup = "serie" | "kvalik" | "cup" | "europa" | "trening";

export function competitionGroup(match: Pick<CoachMatch, "competitionType" | "stage">): CompetitionGroup {
  if (match.competitionType === "friendly") return "trening";
  if (match.competitionType === "national_cup") return "cup";
  if (match.competitionType === "european") return "europa";
  if (match.stage === "regular_season") return "serie";
  return "kvalik";
}

export const COMPETITION_GROUPS: { value: CompetitionGroup; label: string }[] = [
  { value: "serie", label: "Serie" },
  { value: "kvalik", label: "Kvalifisering" },
  { value: "cup", label: "Cup" },
  { value: "europa", label: "Europa" },
  { value: "trening", label: "Treningskamper" },
];

export type BasisFilter = "kamp" | "rundt" | "periode";

export const BASIS_FILTERS: { value: BasisFilter; label: string; basis: CoachMatch["basis"] }[] = [
  { value: "kamp", label: "Registrert på kampen", basis: "registered" },
  { value: "rundt", label: "Fra kampene rundt", basis: "adjacent" },
  { value: "periode", label: "Fra perioden", basis: "period" },
];

export const BASIS_LABELS: Record<CoachMatch["basis"], string> = {
  registered: "Registrert",
  adjacent: "Fra kampene rundt",
  period: "Fra perioden",
};

export type ResultFilter = "S" | "U" | "T";

export interface CoachFilters {
  sesong?: number;
  turnering?: CompetitionGroup;
  grunnlag?: BasisFilter;
  bane?: "hjemme" | "borte";
  resultat?: ResultFilter;
}

/**
 * Uten turneringsfilter vises de tellende kampene. Treningskampene står bak sitt
 * eget valg, så tallene over lista og lista selv alltid er de samme kampene.
 */
export function filterMatches(matches: CoachMatch[], filters: CoachFilters): CoachMatch[] {
  const basis = BASIS_FILTERS.find((option) => option.value === filters.grunnlag)?.basis;
  return matches.filter((match) => {
    const group = competitionGroup(match);
    if (filters.turnering ? group !== filters.turnering : group === "trening") return false;
    if (filters.sesong !== undefined && match.season !== filters.sesong) return false;
    if (basis && match.basis !== basis) return false;
    if (filters.bane === "hjemme" && !match.isHome) return false;
    if (filters.bane === "borte" && match.isHome) return false;
    if (filters.resultat && match.result !== filters.resultat) return false;
    return true;
  });
}

const ORDER: (keyof CoachFilters)[] = ["sesong", "turnering", "grunnlag", "bane", "resultat"];

/**
 * prefix skiller trenerfiltrene fra spillerfiltrene når samme person har begge
 * deler på siden, slik at «sesong» i adressen ikke betyr to ting. Andre
 * parametre i base blir stående.
 */
export function filtersToSearch(filters: CoachFilters, prefix = "", base = ""): string {
  const params = new URLSearchParams(base);
  for (const key of ORDER) {
    const value = filters[key];
    if (value !== undefined) params.set(prefix + key, String(value));
    else params.delete(prefix + key);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** Leser bare verdier siden kjenner; en ukjent verdi i en delt lenke ignoreres. */
export function filtersFromSearch(search: string, prefix = ""): CoachFilters {
  const all = new URLSearchParams(search);
  const params = { get: (key: string) => all.get(prefix + key) };
  const filters: CoachFilters = {};
  const season = Number(params.get("sesong"));
  if (Number.isInteger(season) && season > 1900) filters.sesong = season;
  const group = params.get("turnering");
  if (COMPETITION_GROUPS.some((option) => option.value === group)) filters.turnering = group as CompetitionGroup;
  const basis = params.get("grunnlag");
  if (BASIS_FILTERS.some((option) => option.value === basis)) filters.grunnlag = basis as BasisFilter;
  const venue = params.get("bane");
  if (venue === "hjemme" || venue === "borte") filters.bane = venue;
  const result = params.get("resultat");
  if (result === "S" || result === "U" || result === "T") filters.resultat = result;
  return filters;
}

export interface SeasonBar {
  season: number;
  wins: number;
  draws: number;
  losses: number;
  /** Treneren hadde ikke laget denne sesongen, men gjorde det før og etter. */
  away: boolean;
  /** Alle kampene i sesongen er regnet ut fra perioden. */
  period: boolean;
}

/** Én søyle per sesong fra første til siste, også årene med en annen trener imellom. */
export function seasonBars(matches: CoachMatch[]): SeasonBar[] {
  const counted = matches.filter(counts);
  if (counted.length === 0) return [];
  const first = counted[0]!.season;
  const last = counted.at(-1)!.season;
  const bars: SeasonBar[] = [];
  for (let season = first; season <= last; season++) {
    const list = counted.filter((match) => match.season === season);
    bars.push({
      season,
      wins: list.filter((m) => m.result === "S").length,
      draws: list.filter((m) => m.result === "U").length,
      losses: list.filter((m) => m.result === "T").length,
      away: list.length === 0,
      period: list.length > 0 && list.every((m) => m.basis === "period"),
    });
  }
  return bars;
}
