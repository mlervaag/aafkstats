import { all, open } from "@aafkstats/db";
import { getPlayerIndex, rankOf, type PlayerIndexEntry } from "@aafkstats/query/services/player-index";
import { playerIntro } from "./player-intro";

export { getPlayerIndex, rankOf, type PlayerIndexEntry, type PlayerRank } from "@aafkstats/query/services/player-index";

/**
 * Hvor godt arkivet kjenner laget en sesong.
 *
 * Spillere før 1982 er stort sett bare kjent som målscorere, fordi
 * lagoppstillingene mangler. Et tiår med 15 spillere er derfor ikke et tiår med
 * få spillere, men et tiår med få kjente oppstillinger. Grafikken på /spillere
 * må vise forskjellen, ellers forteller den en historie som ikke er sann.
 */
export interface SeasonCoverage {
  season: number;
  /** Spilte kamper i sesongen. */
  matches: number;
  /** Av dem: kamper med AaFK-oppstilling. */
  withLineup: number;
}

export function getSeasonCoverage(): SeasonCoverage[] {
  const db = open();
  try {
    return all<SeasonCoverage>(
      db,
      `SELECT m.season AS season,
              count(*) AS matches,
              sum(CASE WHEN EXISTS (SELECT 1 FROM core_appearances a WHERE a.match_id = m.match_id) THEN 1 ELSE 0 END) AS withLineup
         FROM matches m
         JOIN core_played p ON p.id = m.match_id
        GROUP BY m.season
        ORDER BY m.season`,
    );
  } finally {
    db.close();
  }
}

/**
 * En sesong regnes som «laget er kjent» når de fleste kampene har oppstilling.
 *
 * Over 60 % og ikke 50 %: 1922 har oppstilling i én av to kamper, og sto da som
 * like godt kjent som 1985.
 */
export function lineupsKnown(coverage: Pick<SeasonCoverage, "matches" | "withLineup">): boolean {
  return coverage.matches > 0 && coverage.withLineup / coverage.matches >= 0.6;
}

/**
 * Den kompakte formen /spillere sender til nettleseren.
 *
 * Over 600 spillere med sesongene sine blir fort tunge som objekter. Sesongene
 * pakkes derfor som tall-tripler: [sesong, kamper spilt, mål].
 */
export interface PlayerRow {
  id: string;
  name: string;
  played: number;
  goals: number;
  first: number | null;
  last: number | null;
  seasons: [season: number, played: number, goals: number][];
}

export function toPlayerRow(entry: PlayerIndexEntry): PlayerRow {
  return {
    id: entry.id,
    name: entry.name,
    played: entry.played,
    goals: entry.goals,
    first: entry.firstSeason,
    last: entry.lastSeason,
    seasons: entry.perSeason.map((season) => [season.season, season.played, season.goals]),
  };
}

/** Spilleren i indeksen med denne adressen, eller undefined. */
export function getPlayerIndexEntry(id: string): PlayerIndexEntry | undefined {
  return getPlayerIndex().find((entry) => entry.id === id);
}

let rankValues: { played: number[]; goals: number[]; current: number } | null = null;

/**
 * Innledningen til spillersiden, med plassering blant alle spillerne.
 * Verdiene rangeringen regnes mot, lages én gang for hele bygget.
 */
export function getPlayerIntro(id: string, position: string | null = null): string[] {
  const entry = getPlayerIndexEntry(id);
  if (!entry) return [];
  if (!rankValues) {
    const index = getPlayerIndex();
    rankValues = {
      played: index.map((e) => e.playedCounting),
      goals: index.map((e) => e.goalsCounting),
      current: Math.max(...index.map((e) => e.lastSeason ?? 0)),
    };
  }
  return playerIntro({
    name: entry.name,
    entry,
    playedRank: rankOf(rankValues.played, entry.playedCounting),
    goalsRank: rankOf(rankValues.goals, entry.goalsCounting),
    currentSeason: rankValues.current,
    position,
  });
}

/** Én sesong i tidslinjen på /spillere og forsida. */
export interface TimelineSeason {
  season: number;
  /** Spillere brukt i sesongen. */
  players: number;
  /** De fleste kampene har lagoppstilling (se lineupsKnown). */
  known: boolean;
}

/**
 * Spillere brukt per sesong, fra første tiår med kjente spillere til i dag.
 * Tomme sesonger er med, så krigsårene og hullene i kildene synes.
 */
export function getPlayerTimeline(): TimelineSeason[] {
  const playing = getPlayerIndex().filter((entry) => entry.played > 0);
  const coverage = new Map(getSeasonCoverage().map((season) => [season.season, season]));
  const perSeason = new Map<number, number>();
  for (const entry of playing) {
    for (const season of entry.perSeason) perSeason.set(season.season, (perSeason.get(season.season) ?? 0) + 1);
  }
  const first = Math.min(...playing.map((entry) => entry.firstSeason!));
  const last = Math.max(...coverage.keys(), ...perSeason.keys());
  const seasons: TimelineSeason[] = [];
  for (let season = Math.floor(first / 10) * 10; season <= last; season++) {
    const known = coverage.get(season);
    seasons.push({ season, players: perSeason.get(season) ?? 0, known: known ? lineupsKnown(known) : false });
  }
  return seasons;
}
