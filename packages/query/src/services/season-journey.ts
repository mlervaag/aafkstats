import { PLAYED_SQL, all, open, type Db } from "@aafkstats/db";

/**
 * Klubbens vei gjennom seriesystemet: nivå og plassering sesong for sesong, og
 * periodene AaFK ble værende på ett nivå.
 *
 * ## Hvilke sesonger
 *
 * Sammenhengende fra den første seriesesongen der hver sesong etter er
 * fullstendig (eller pågår), og som har både nivå og sluttplassering. Spredte
 * eldre sesonger ville gitt en linje med hull som ser ut som opphold i
 * seriespillet.
 *
 * ## Nivå
 *
 * Nivået kommer fra sesongens seriekonkurranse (`competition_tier`), ikke fra
 * kampene: kvalifiseringskamper står under konkurransen på nivået over, selv om
 * AaFK spilte dem fra nivået under. Fasiten per nivå teller derfor bare
 * kampene i selve serien (`stage = 'regular_season'`).
 */

export interface JourneySeason {
  season: number;
  tier: number;
  competition: string;
  position: number;
  teams: number;
  promoted: boolean;
  relegated: boolean;
  inProgress: boolean;
  url: string;
}

export interface Spell {
  tier: number;
  /** Seriens navn i perioden, i rekkefølge, uten gjentakelser. */
  competitions: string[];
  from: number;
  to: number;
  seasons: number;
  bestPosition: number;
  /** Hvordan perioden sluttet. «ongoing» for den som pågår. */
  ended: "promoted" | "relegated" | "ongoing";
}

export interface TierSummary {
  tier: number;
  seasons: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  titles: number;
  /** Snitt for hjemmekamper i serien der tilskuertallet er kjent. */
  averageAttendance: number | null;
  attendanceMatches: number;
  homeMatches: number;
}

export interface SeasonJourney {
  seasons: JourneySeason[];
  spells: Spell[];
  tiers: TierSummary[];
  topTierSeasons: number;
  maxTier: number;
}

interface SeasonRow {
  season: number;
  competition_tier: number | null;
  competition: string;
  final_position: number | null;
  teams_in_league: number | null;
  promoted: number;
  relegated: number;
  coverage: string;
  url: string;
}

/** Sesongene som henger sammen bakover fra den nyeste. */
export function continuousRun<T extends { season: number }>(rows: T[], usable: (row: T) => boolean): T[] {
  const sorted = [...rows].sort((a, b) => a.season - b.season);
  const run: T[] = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const row = sorted[i]!;
    if (!usable(row)) break;
    if (run.length > 0 && run[0]!.season !== row.season + 1) break;
    run.unshift(row);
  }
  return run;
}

/** Periodene på samme nivå, med hvordan hver av dem sluttet. */
export function spellsOf(seasons: JourneySeason[]): Spell[] {
  const spells: Spell[] = [];
  for (const s of seasons) {
    const current = spells.at(-1);
    if (current && current.tier === s.tier && current.to === s.season - 1) {
      current.to = s.season;
      current.seasons += 1;
      current.bestPosition = Math.min(current.bestPosition, s.position);
      if (current.competitions.at(-1) !== s.competition) current.competitions.push(s.competition);
    } else {
      if (current) current.ended = s.tier < current.tier ? "promoted" : "relegated";
      spells.push({
        tier: s.tier,
        competitions: [s.competition],
        from: s.season,
        to: s.season,
        seasons: 1,
        bestPosition: s.position,
        ended: "ongoing",
      });
    }
  }
  // Den siste perioden har ingen etterfølger å lese utfallet av. Står opp- eller
  // nedrykket på sesongfila, er perioden likevel slutt: 2026 sto som «pågår»
  // etter at nedrykket var matematisk avgjort, og ville stått slik helt til
  // det fantes kamper fra 2027.
  const last = spells.at(-1);
  const lastSeason = seasons.at(-1);
  if (last && lastSeason) {
    if (lastSeason.relegated) last.ended = "relegated";
    else if (lastSeason.promoted) last.ended = "promoted";
  }
  return spells;
}

export function computeSeasonJourney(db: Db): SeasonJourney {
  const rows = all<SeasonRow>(
    db,
    `SELECT season, competition_tier, competition, final_position, teams_in_league,
            coalesce(promoted, 0) AS promoted, coalesce(relegated, 0) AS relegated, coverage, url
       FROM seasons WHERE competition_type = 'league' AND coverage <> 'not_started' ORDER BY season`,
  );
  // Rekka leses bakover fra den nyeste sesongen. En sesong som bare har
  // terminliste mangler plassering, og ville kuttet rekka før den begynte.
  // Én seriekonkurranse per sesong. Finnes det flere (1948), er sesongen uansett
  // utenfor den sammenhengende perioden.
  const perSeason = new Map<number, SeasonRow[]>();
  for (const row of rows) perSeason.set(row.season, [...(perSeason.get(row.season) ?? []), row]);
  const single = [...perSeason.values()].filter((r) => r.length === 1).map((r) => r[0]!);
  const run = continuousRun(
    single,
    (r) =>
      (r.coverage === "complete" || r.coverage === "in_progress")
      && r.competition_tier !== null && r.final_position !== null && r.teams_in_league !== null,
  );
  const seasons: JourneySeason[] = run.map((r) => ({
    season: r.season,
    tier: r.competition_tier!,
    competition: r.competition,
    position: r.final_position!,
    teams: r.teams_in_league!,
    promoted: r.promoted === 1,
    relegated: r.relegated === 1,
    inProgress: r.coverage === "in_progress",
    url: r.url,
  }));

  const spells = spellsOf(seasons);
  const first = seasons[0]?.season ?? 0;

  const tierRows = all<{
    tier: number; played: number; wins: number; draws: number; losses: number; gf: number; ga: number;
    home: number; att_n: number; att: number | null;
  }>(
    db,
    `SELECT m.competition_tier AS tier, count(*) AS played,
            sum(m.result = 'S') AS wins, sum(m.result = 'U') AS draws, sum(m.result = 'T') AS losses,
            sum(m.aafk_score) AS gf, sum(m.opponent_score) AS ga,
            sum(m.is_home = 1 AND m.neutral_venue = 0) AS home,
            sum(m.is_home = 1 AND m.neutral_venue = 0 AND m.attendance IS NOT NULL) AS att_n,
            avg(CASE WHEN m.is_home = 1 AND m.neutral_venue = 0 THEN m.attendance END) AS att
       FROM matches m
      WHERE ${PLAYED_SQL.replace("status", "m.status")} AND m.competition_type = 'league'
        AND m.stage = 'regular_season' AND m.result IS NOT NULL
        AND m.season >= ? AND m.competition_tier IS NOT NULL
      GROUP BY m.competition_tier ORDER BY m.competition_tier`,
    first,
  );
  const tiers: TierSummary[] = tierRows.map((r) => {
    const atTier = seasons.filter((s) => s.tier === r.tier);
    return {
      tier: r.tier,
      seasons: atTier.length,
      played: r.played,
      wins: r.wins,
      draws: r.draws,
      losses: r.losses,
      goalsFor: r.gf,
      goalsAgainst: r.ga,
      titles: atTier.filter((s) => s.position === 1 && !s.inProgress).length,
      averageAttendance: r.att_n > 0 && r.att !== null ? Math.round(r.att) : null,
      attendanceMatches: r.att_n,
      homeMatches: r.home,
    };
  });

  return {
    seasons,
    spells,
    tiers,
    topTierSeasons: seasons.filter((s) => s.tier === 1).length,
    maxTier: Math.max(1, ...seasons.map((s) => s.tier)),
  };
}

export function getSeasonJourney(): SeasonJourney {
  const db = open();
  try {
    return computeSeasonJourney(db);
  } finally {
    db.close();
  }
}
