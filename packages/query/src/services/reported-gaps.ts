import { all, open, type Db } from "@aafkstats/db";

/**
 * Hvor stor del av avviket mellom en kildes sum og arkivets egen telling som
 * hullene i arkivets kamper kan forklare.
 *
 * Jubileumsboka sier at Erling Ytterland scoret 170 mål for AaFK. Arkivet teller
 * 134. Forskjellen kan ha tre slags årsaker, og bare én av dem kan arkivet måle
 * selv:
 *
 * 1. Kampene arkivet har, men uten alt: mål uten kjent målscorer, kamper uten
 *    AaFK-oppstilling, og innbyttere på benken i kamper der byttene ikke er
 *    registrert. Dette telles her, sesong for sesong, i sesongene spilleren
 *    står i arkivet. Tallet er et tak: et mål uten målscorer kan ha vært hans,
 *    men det kan like gjerne ha vært en lagkamerats.
 * 2. Kamper arkivet ikke har i det hele tatt, typisk treningskamper og
 *    turneringer, og sesonger arkivet ikke knytter spilleren til.
 * 3. Ulik telling eller feil i kilden.
 *
 * Det som er igjen når taket fra (1) er trukket fra, `unexplained`, må altså
 * ligge i (2) eller (3). Det er det tallet som sier om avviket kan lukkes ved å
 * lese flere referater fra kampene arkivet allerede har, eller om det trengs en
 * annen kilde. Funksjonen velger aldri ett av tallene: den beskriver avstanden.
 */

export interface ReportedTotalInput {
  personId: string;
  metric: "goals" | "appearances";
  scope: "all_matches" | "eliteserien";
  yearFrom: number | null;
  yearTo: number | null;
  value: number;
  archiveValue: number;
}

export interface ReportedGapSeason {
  season: number;
  /** Arkivets telling for spilleren denne sesongen, med samme omfang som kilden. */
  archive: number;
  /** AaFK-mål uten kjent målscorer i kampene innenfor omfanget. Bare for mål. */
  anonymousGoals: number;
  /** Spilte kamper innenfor omfanget uten kjent AaFK-oppstilling. Bare for kamper. */
  matchesWithoutLineup: number;
  /** Kamper der spilleren sto på benken og AaFKs bytter ikke er registrert. Bare for kamper. */
  benchUnknown: number;
  /** Treningskamper og turneringskamper arkivet har denne sesongen. */
  friendlies: number;
}

export interface ReportedGap {
  /** Kildens tall minus arkivets. Negativt når arkivet har flere. */
  gap: number;
  /** Hvor mye hullene i kampene arkivet har, kan forklare, høyst. */
  explainable: number;
  /** Det som ikke kan ligge i kampene arkivet har: gap minus explainable, minst 0. */
  unexplained: number;
  /** Sesongene arkivet knytter spilleren til innenfor perioden. */
  seasons: ReportedGapSeason[];
  /** Sesonger i perioden der arkivet har spilleren, men ingen trenings- eller turneringskamper. */
  seasonsWithoutFriendlies: number[];
}

const COUNTED = ["played", "awarded"];
const COMPETITIVE_EXCLUDED_FOR_FRIENDLIES = `('eliteserien','forstedivisjon','andredivisjon','nm','superfinalen','europa-liga','tippecupen')`;

interface MatchRow {
  id: string;
  season: number;
  is_home: number;
  aafk_score: number | null;
  events: string | null;
  competition_id: string;
}

function inPeriod(season: number, input: ReportedTotalInput): boolean {
  return (input.yearFrom === null || season >= input.yearFrom) && (input.yearTo === null || season <= input.yearTo);
}

export function computeReportedGap(db: Db, input: ReportedTotalInput): ReportedGap {
  const gap = input.value - input.archiveValue;
  const scopeSql = input.scope === "eliteserien" ? "AND m.competition_id = 'eliteserien'" : "";
  const statusSql = `m.status IN (${COUNTED.map((s) => `'${s}'`).join(",")})`;

  // Sesongene spilleren står i arkivet med kamp eller mål, uansett omfang: en
  // spiller med bare NM-kamper ett år har likevel vært i stallen det året.
  const seasonRows = all<{ season: number }>(
    db,
    `SELECT DISTINCT m.season AS season FROM core_matches m
       WHERE ${statusSql} AND m.id IN (
         SELECT match_id FROM core_appearances WHERE person_id = ? AND role = 'start'
         UNION SELECT match_id FROM core_event_people WHERE person_id = ? AND field = 'player')
       ORDER BY m.season`,
    input.personId,
    input.personId,
  ).filter((row) => inPeriod(row.season, input));
  const seasons = seasonRows.map((row) => row.season);
  if (seasons.length === 0) {
    return { gap, explainable: 0, unexplained: Math.max(gap, 0), seasons: [], seasonsWithoutFriendlies: [] };
  }
  const seasonJson = JSON.stringify(seasons);

  const matches = all<MatchRow>(
    db,
    `SELECT m.id, m.season, m.is_home, m.aafk_score, m.events, m.competition_id
       FROM core_matches m
      WHERE ${statusSql} ${scopeSql} AND m.season IN (SELECT value FROM json_each(?))`,
    seasonJson,
  );
  const withLineup = new Set(
    all<{ match_id: string }>(
      db,
      `SELECT DISTINCT match_id FROM core_appearances WHERE match_id IN (
         SELECT m.id FROM core_matches m WHERE m.season IN (SELECT value FROM json_each(?)))`,
      seasonJson,
    ).map((row) => row.match_id),
  );
  const benchRows = all<{ match_id: string; season: number }>(
    db,
    `SELECT a.match_id, m.season FROM core_appearances a JOIN core_matches m ON m.id = a.match_id
      WHERE a.person_id = ? AND a.role = 'bench' AND ${statusSql} ${scopeSql}
        AND m.season IN (SELECT value FROM json_each(?))
        AND NOT EXISTS (SELECT 1 FROM core_event_people e WHERE e.match_id = a.match_id AND e.person_id = ? AND e.field = 'player')`,
    input.personId,
    seasonJson,
    input.personId,
  );
  const friendlyRows = all<{ season: number; n: number }>(
    db,
    `SELECT m.season, count(*) AS n FROM core_matches m
      WHERE ${statusSql} AND m.competition_id NOT IN ${COMPETITIVE_EXCLUDED_FOR_FRIENDLIES}
        AND m.season IN (SELECT value FROM json_each(?)) GROUP BY m.season`,
    seasonJson,
  );
  const friendlies = new Map(friendlyRows.map((row) => [row.season, row.n]));
  const archiveRows = input.metric === "goals"
    ? all<{ season: number; n: number }>(
        db,
        `SELECT m.season, count(*) AS n FROM core_event_people e JOIN core_matches m ON m.id = e.match_id
          WHERE e.person_id = ? AND e.field = 'player' AND ${statusSql} ${scopeSql}
            AND json_extract(m.events, '$[' || e.event_index || '].type') IN ('goal','penalty_goal')
          GROUP BY m.season`,
        input.personId,
      )
    : all<{ season: number; n: number }>(
        db,
        `SELECT season, count(*) AS n FROM (
           SELECT m.season, a.match_id FROM core_appearances a JOIN core_matches m ON m.id = a.match_id
            WHERE a.person_id = ? AND a.role = 'start' AND ${statusSql} ${scopeSql}
           UNION ALL
           SELECT m.season, e.match_id FROM core_event_people e JOIN core_matches m ON m.id = e.match_id
            WHERE e.person_id = ? AND e.field = 'player' AND ${statusSql} ${scopeSql}
              AND json_extract(m.events, '$[' || e.event_index || '].type') = 'substitution')
         GROUP BY season`,
        input.personId,
        input.personId,
      );
  const archiveBySeason = new Map(archiveRows.map((row) => [row.season, row.n]));

  const perSeason = new Map<number, ReportedGapSeason>(
    seasons.map((season) => [
      season,
      {
        season,
        archive: archiveBySeason.get(season) ?? 0,
        anonymousGoals: 0,
        matchesWithoutLineup: 0,
        benchUnknown: 0,
        friendlies: friendlies.get(season) ?? 0,
      },
    ]),
  );

  for (const match of matches) {
    const entry = perSeason.get(match.season)!;
    const side = match.is_home ? "home" : "away";
    if (input.metric === "goals") {
      const events = JSON.parse(match.events ?? "[]") as Array<{ type?: string; team?: string; player?: string }>;
      const named = events.filter(
        (e) => (e.type === "goal" || e.type === "penalty_goal") && e.team === side && e.player,
      ).length;
      entry.anonymousGoals += Math.max((match.aafk_score ?? 0) - named, 0);
    } else if (!withLineup.has(match.id)) {
      entry.matchesWithoutLineup += 1;
    }
  }

  if (input.metric === "appearances") {
    // En benkeplass teller bare når kampen ikke har noen registrerte AaFK-bytter;
    // har den det, vet vi at spilleren ikke kom inn.
    const subsKnown = new Set(
      all<{ id: string }>(
        db,
        `SELECT m.id FROM core_matches m, json_each(m.events) ev
          WHERE m.id IN (SELECT value FROM json_each(?))
            AND json_extract(ev.value, '$.type') = 'substitution'
            AND json_extract(ev.value, '$.team') = CASE WHEN m.is_home THEN 'home' ELSE 'away' END`,
        JSON.stringify(benchRows.map((row) => row.match_id)),
      ).map((row) => row.id),
    );
    for (const row of benchRows) {
      if (!subsKnown.has(row.match_id)) perSeason.get(row.season)!.benchUnknown += 1;
    }
  }

  const list = [...perSeason.values()];
  const explainable = list.reduce(
    (sum, s) => sum + s.anonymousGoals + s.matchesWithoutLineup + s.benchUnknown,
    0,
  );
  return {
    gap,
    explainable,
    unexplained: Math.max(gap - explainable, 0),
    seasons: list,
    seasonsWithoutFriendlies: list.filter((s) => s.friendlies === 0).map((s) => s.season),
  };
}

export function getReportedGap(input: ReportedTotalInput): ReportedGap {
  const db = open();
  try {
    return computeReportedGap(db, input);
  } finally {
    db.close();
  }
}
