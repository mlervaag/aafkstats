/**
 * Utvalg og oppsummeringer for kamplista på spillersidene.
 *
 * Ren logikk uten React og uten database, slik at både serveren (første
 * visning) og nettleseren (filtrene) regner likt, og slik at reglene kan testes
 * uten å bygge en side. Kampene kommer fra `getPlayerMatches()`.
 *
 * ## «Ingen» og «ukjent» er ikke det samme
 *
 * Kort er registrert fra 2010 og målgivende fra 2013. En spiller fra 1990-tallet
 * med null kort har ikke null kort; arkivet vet det ikke. Tallene her sier derfor
 * alltid hvor mange kamper de bygger på (`cardMatches`, `assistMatches`), og
 * sida viser bare tall den har grunnlag for.
 */
import type { PlayerMatch, PlayerMatchMoment, PlayerMatchRole } from "@aafkstats/query/services/player-matches";

export type { PlayerMatch, PlayerMatchMoment, PlayerMatchRole };

/** Første sesong lagoppstillingene er tilnærmet komplette (om lag 90 % av kampene). */
export const LINEUPS_FROM_SEASON = 1982;
/** Første sesong kort er registrert i arkivet. */
export const CARDS_FROM_SEASON = 2010;
/** Første sesong målgivende er registrert i arkivet. */
export const ASSISTS_FROM_SEASON = 2013;

export type CompetitionGroup = "serie" | "cup" | "europa" | "trening" | "annet";

export const COMPETITION_GROUPS: { value: CompetitionGroup; label: string }[] = [
  { value: "serie", label: "Serie" },
  { value: "cup", label: "Cupen" },
  { value: "europa", label: "Europa" },
  { value: "trening", label: "Treningskamper" },
  { value: "annet", label: "Annet" },
];

export function competitionGroup(match: Pick<PlayerMatch, "competitionType">): CompetitionGroup {
  switch (match.competitionType) {
    case "league": return "serie";
    case "national_cup": return "cup";
    case "european": return "europa";
    case "friendly": return "trening";
    default: return "annet";
  }
}

export type RoleFilter = "spilte" | "start" | "innbytter" | "benk";
export type EventFilter = "mal" | "malgivende" | "kort";
export type VenueFilter = "hjemme" | "borte";

/** Filtrene, med de samme navnene som i adressen. Utelatt betyr «alle». */
export interface CareerFilters {
  sesong?: number;
  turnering?: CompetitionGroup;
  rolle?: RoleFilter;
  hendelse?: EventFilter;
  bane?: VenueFilter;
  motstander?: string;
}

export const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: "spilte", label: "Spilte" },
  { value: "start", label: "Startet" },
  { value: "innbytter", label: "Byttet inn" },
  { value: "benk", label: "Bare benk" },
];

export const EVENT_FILTERS: { value: EventFilter; label: string }[] = [
  { value: "mal", label: "Scoret" },
  { value: "malgivende", label: "Målgivende" },
  { value: "kort", label: "Kort" },
];

export const VENUE_FILTERS: { value: VenueFilter; label: string }[] = [
  { value: "hjemme", label: "Hjemme" },
  { value: "borte", label: "Borte" },
];

export function played(match: Pick<PlayerMatch, "role">): boolean {
  return match.role === "start" || match.role === "sub" || match.role === "unlisted";
}

/** Nøkkelen en motstander filtreres på: klubb-ID-en, ellers navnet. */
export function opponentKey(match: Pick<PlayerMatch, "opponentClubId" | "opponent">): string {
  return match.opponentClubId ?? match.opponent;
}

export function matchesFilters(match: PlayerMatch, filters: CareerFilters): boolean {
  if (filters.sesong !== undefined && match.season !== filters.sesong) return false;
  if (filters.turnering && competitionGroup(match) !== filters.turnering) return false;
  switch (filters.rolle) {
    case "spilte": if (!played(match)) return false; break;
    case "start": if (match.role !== "start") return false; break;
    case "innbytter": if (match.role !== "sub") return false; break;
    case "benk": if (match.role !== "bench" && match.role !== "bench_unknown") return false; break;
  }
  switch (filters.hendelse) {
    case "mal": if (match.goals.length === 0) return false; break;
    case "malgivende": if (match.assists.length === 0) return false; break;
    case "kort": if (match.yellowCards.length + match.redCards.length === 0) return false; break;
  }
  if (filters.bane === "hjemme" && !match.isHome) return false;
  if (filters.bane === "borte" && match.isHome) return false;
  if (filters.motstander && opponentKey(match) !== filters.motstander) return false;
  return true;
}

export function filterMatches(matches: PlayerMatch[], filters: CareerFilters): PlayerMatch[] {
  return matches.filter((match) => matchesFilters(match, filters));
}

export interface CareerTotals {
  matches: number;
  played: number;
  starts: number;
  subs: number;
  /** Spilte (har en hendelse), men står ikke i oppstillingen, så rollen er ukjent. */
  unlisted: number;
  /** Sto på benken og kom ikke inn, så langt kilden viser. */
  bench: number;
  /** Sto på benken, men kilden sier ikke om spilleren kom inn. */
  benchUnknown: number;
  friendliesPlayed: number;
  goals: number;
  penalties: number;
  ownGoals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  /** Kampene der kort kan være registrert (fra 2010). */
  cardMatches: number;
  /** Kampene der målgivende kan være registrert (fra 2013). */
  assistMatches: number;
  seasons: number;
}

export function totals(matches: PlayerMatch[]): CareerTotals {
  const result: CareerTotals = {
    matches: matches.length, played: 0, starts: 0, subs: 0, unlisted: 0, bench: 0, benchUnknown: 0, friendliesPlayed: 0,
    goals: 0, penalties: 0, ownGoals: 0, assists: 0, yellowCards: 0, redCards: 0, cardMatches: 0, assistMatches: 0, seasons: 0,
  };
  const seasons = new Set<number>();
  for (const match of matches) {
    if (played(match)) {
      result.played++;
      seasons.add(match.season);
      if (competitionGroup(match) === "trening") result.friendliesPlayed++;
      if (match.season >= CARDS_FROM_SEASON) result.cardMatches++;
      if (match.season >= ASSISTS_FROM_SEASON) result.assistMatches++;
    }
    if (match.role === "start") result.starts++;
    if (match.role === "sub") result.subs++;
    if (match.role === "unlisted") result.unlisted++;
    if (match.role === "bench") result.bench++;
    if (match.role === "bench_unknown") result.benchUnknown++;
    result.goals += match.goals.length;
    result.penalties += match.goals.filter((goal) => goal.penalty).length;
    result.ownGoals += match.ownGoals.length;
    result.assists += match.assists.length;
    result.yellowCards += match.yellowCards.length;
    result.redCards += match.redCards.length;
  }
  result.seasons = seasons.size;
  return result;
}

/** Første og siste sesong spilleren var på banen, eller null uten kamper. */
export function playedSeasonSpan(matches: PlayerMatch[]): { first: number; last: number } | null {
  const seasons = matches.filter(played).map((match) => match.season);
  if (seasons.length === 0) return null;
  return { first: Math.min(...seasons), last: Math.max(...seasons) };
}

export interface SeasonBar {
  season: number;
  /** Sesongen har ingen kamper for spilleren i arkivet i det hele tatt. */
  empty: boolean;
  starts: number;
  subs: number;
  unlisted: number;
  bench: number;
  goals: number;
}

/**
 * Én søyle per sesong fra første til siste, også sesongene uten kamper.
 *
 * Hullene skal synes: en spiller som var borte i to år, eller en sesong arkivet
 * mangler oppstillinger for, er en del av historien. `all` avgjør hvilke
 * sesonger som er tomme; `shown` er kampene etter filtrene.
 */
export function seasonBars(all: PlayerMatch[], shown: PlayerMatch[]): SeasonBar[] {
  if (all.length === 0) return [];
  const first = Math.min(...all.map((match) => match.season));
  const last = Math.max(...all.map((match) => match.season));
  const present = new Set(all.map((match) => match.season));
  const bars = new Map<number, SeasonBar>();
  for (let season = first; season <= last; season++) {
    bars.set(season, { season, empty: !present.has(season), starts: 0, subs: 0, unlisted: 0, bench: 0, goals: 0 });
  }
  for (const match of shown) {
    const bar = bars.get(match.season)!;
    if (match.role === "start") bar.starts++;
    else if (match.role === "sub") bar.subs++;
    else if (match.role === "unlisted") bar.unlisted++;
    else bar.bench++;
    bar.goals += match.goals.length;
  }
  return [...bars.values()];
}

/**
 * Faktaene i «Verdt å vite». Id-ene står i delte lenker
 * (`/personer/<id>/fakta/<fakta>`), så de må ikke endres.
 */
export const HIGHLIGHT_IDS = [
  "forste-kamp",
  "forste-mal",
  "flest-mal-i-en-kamp",
  "flest-mal-mot",
  "resultater",
  "siste-kamp",
] as const;
export type HighlightId = (typeof HIGHLIGHT_IDS)[number];

export interface Highlight {
  id: HighlightId;
  label: string;
  value: string;
  detail: string;
  href?: string;
}

export interface HighlightInput {
  formatDate: (iso: string) => string;
}

function vs(match: PlayerMatch): string {
  return `mot ${match.opponent}, ${match.competition}`;
}

/**
 * Det som er verdt å vite om utvalget: første og siste kamp, første mål, beste
 * kamp, motstanderen det ble flest mål mot og resultatene. Bare det utvalget
 * faktisk har grunnlag for kommer med.
 */
export function highlights(matches: PlayerMatch[], { formatDate }: HighlightInput): Highlight[] {
  const out: Highlight[] = [];
  const playedMatches = matches.filter(played);
  const first = playedMatches[0];
  const last = playedMatches.at(-1);
  const firstGoal = matches.find((match) => match.goals.length > 0);

  if (first) out.push({ id: "forste-kamp", label: "Første kamp", value: formatDate(first.date), detail: vs(first), href: first.url });
  if (firstGoal) out.push({ id: "forste-mal", label: "Første mål", value: formatDate(firstGoal.date), detail: vs(firstGoal), href: firstGoal.url });

  const most = Math.max(0, ...matches.map((match) => match.goals.length));
  if (most >= 2) {
    const best = matches.filter((match) => match.goals.length === most);
    const firstBest = best[0]!;
    out.push({
      id: "flest-mal-i-en-kamp",
      label: "Flest mål i én kamp",
      value: `${most} mål`,
      detail: best.length > 1
        ? `${best.length} ganger, første ${formatDate(firstBest.date)} mot ${firstBest.opponent}`
        : `${formatDate(firstBest.date)} mot ${firstBest.opponent}`,
      href: firstBest.url,
    });
  }

  const byOpponent = new Map<string, { name: string; goals: number }>();
  for (const match of matches) {
    if (match.goals.length === 0) continue;
    const key = opponentKey(match);
    const entry = byOpponent.get(key) ?? { name: match.opponent, goals: 0 };
    entry.goals += match.goals.length;
    byOpponent.set(key, entry);
  }
  const ranked = [...byOpponent.values()].sort((a, b) => b.goals - a.goals);
  if (ranked.length > 1 && ranked[0]!.goals >= 2) {
    const top = ranked[0]!;
    const tied = ranked.filter((entry) => entry.goals === top.goals);
    out.push({
      id: "flest-mal-mot",
      label: "Flest mål mot",
      value: tied.length > 1 ? tied.slice(0, 3).map((entry) => entry.name).join(", ") : top.name,
      detail: `${top.goals} mål${tied.length > 1 ? " hver" : ""}`,
    });
  }

  // Uten oppstilling er spilleren bare kjent fra kamper med mål, og de vinnes
  // oftere enn andre. Resultatene regnes derfor bare på kampene med oppstilling.
  const decided = playedMatches.filter((match) => match.result !== null && match.lineupKnown);
  const skipped = playedMatches.filter((match) => match.result !== null).length - decided.length;
  if (decided.length > 0) {
    const wins = decided.filter((match) => match.result === "S").length;
    const draws = decided.filter((match) => match.result === "U").length;
    const losses = decided.length - wins - draws;
    out.push({
      id: "resultater",
      label: "Resultater med spilleren på banen",
      value: `${wins} ${wins === 1 ? "seier" : "seire"}, ${draws} uavgjort, ${losses} tap`,
      detail: `${Math.round((100 * wins) / decided.length)} % seire`
        + (skipped > 0 ? `, i de ${decided.length} kampene med kjent oppstilling` : ""),
    });
  }

  if (last && last !== first) out.push({ id: "siste-kamp", label: "Siste kamp", value: formatDate(last.date), detail: vs(last), href: last.url });
  return out;
}

export const GOAL_PERIODS = ["1–15", "16–30", "31–45", "46–60", "61–75", "76–90"] as const;

/**
 * Målene fordelt på kvarter. Mål i ekstraomganger (over 90 minutter) og mål
 * uten minutt telles ikke; de siste står i `withoutMinute`.
 */
export function goalPeriods(matches: PlayerMatch[]): { counts: number[]; withoutMinute: number; extraTime: number } {
  const counts = [0, 0, 0, 0, 0, 0];
  let withoutMinute = 0;
  let extraTime = 0;
  for (const match of matches) {
    for (const goal of match.goals) {
      if (goal.minute === null) withoutMinute++;
      else if (goal.minute > 90) extraTime++;
      else counts[Math.min(5, Math.max(0, Math.floor((goal.minute - 1) / 15)))]!++;
    }
  }
  return { counts, withoutMinute, extraTime };
}

/** «45+2'» eller «67'». Uten minutt: tom streng. */
export function formatMinute(moment: PlayerMatchMoment): string {
  if (moment.minute === null) return "";
  return moment.stoppage ? `${moment.minute}+${moment.stoppage}'` : `${moment.minute}'`;
}

export function roleText(match: PlayerMatch): string {
  switch (match.role) {
    case "start":
      return match.subOff !== null ? `Startet, ut ${match.subOff}'` : "Startet";
    case "sub":
      if (match.subOn === null) return "Byttet inn";
      return match.subOff !== null ? `Inn ${match.subOn}', ut ${match.subOff}'` : `Byttet inn ${match.subOn}'`;
    case "unlisted":
      return match.lineupKnown ? "Spilte, ikke i oppstillingen" : "Spilte, oppstilling ukjent";
    case "bench":
      return "På benken";
    case "bench_unknown":
      return "På benken, bytte ukjent";
  }
}

/**
 * Tiden på banen som andel av 90 minutter, til den lille tidslinja i hver rad.
 * Null når arkivet ikke vet når spilleren var på banen.
 */
export function pitchSpan(match: PlayerMatch): { from: number; to: number } | null {
  const pct = (minute: number) => Math.max(0, Math.min(100, (minute / 90) * 100));
  if (match.role === "start") return { from: 0, to: match.subOff !== null ? pct(match.subOff) : 100 };
  if (match.role === "sub" && match.subOn !== null) {
    return { from: pct(match.subOn), to: match.subOff !== null ? pct(match.subOff) : 100 };
  }
  return null;
}

const ROLE_VALUES = new Set(ROLE_FILTERS.map((option) => option.value));
const EVENT_VALUES = new Set(EVENT_FILTERS.map((option) => option.value));
const VENUE_VALUES = new Set(VENUE_FILTERS.map((option) => option.value));
const GROUP_VALUES = new Set(COMPETITION_GROUPS.map((option) => option.value));

/** Leser filtrene fra adressen. Ukjente verdier ignoreres i stedet for å gi en tom liste. */
export function filtersFromSearch(search: string): CareerFilters {
  const params = new URLSearchParams(search);
  const filters: CareerFilters = {};
  const season = Number(params.get("sesong"));
  if (Number.isInteger(season) && season > 1900) filters.sesong = season;
  const group = params.get("turnering");
  if (group && GROUP_VALUES.has(group as CompetitionGroup)) filters.turnering = group as CompetitionGroup;
  const role = params.get("rolle");
  if (role && ROLE_VALUES.has(role as RoleFilter)) filters.rolle = role as RoleFilter;
  const event = params.get("hendelse");
  if (event && EVENT_VALUES.has(event as EventFilter)) filters.hendelse = event as EventFilter;
  const venue = params.get("bane");
  if (venue && VENUE_VALUES.has(venue as VenueFilter)) filters.bane = venue as VenueFilter;
  const opponent = params.get("motstander");
  if (opponent) filters.motstander = opponent;
  return filters;
}

/** Skriver filtrene til en spørrestreng, med samme rekkefølge hver gang. */
export function filtersToSearch(filters: CareerFilters): string {
  const params = new URLSearchParams();
  if (filters.sesong !== undefined) params.set("sesong", String(filters.sesong));
  if (filters.turnering) params.set("turnering", filters.turnering);
  if (filters.rolle) params.set("rolle", filters.rolle);
  if (filters.hendelse) params.set("hendelse", filters.hendelse);
  if (filters.bane) params.set("bane", filters.bane);
  if (filters.motstander) params.set("motstander", filters.motstander);
  const text = params.toString();
  return text ? `?${text}` : "";
}
