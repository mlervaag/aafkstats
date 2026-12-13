import { PLAYED_SQL, all, open, type Db } from "@aafkstats/db";
import { RECORD_COMPETITION_TYPES, type RecordMatch } from "./records.js";
import { shootoutOf } from "./shootout.js";

/**
 * Hvordan kampene har utviklet seg: hvem scoret først, hvem snudde dem, og når
 * målene kom.
 *
 * ## Hvilke kamper som kan brukes
 *
 * Bare kamper der hele målrekkefølgen er kjent: hvert mål har minutt, og
 * antallet mål i hendelsene er det samme som sluttresultatet. Mål uten minutt
 * står i kildens rekkefølge, og eldre referater lister ofte målscorerne lag for
 * lag («Mål: Hansen 2, Olsen»). Å lese en kampgang ut av den rekkefølgen ville
 * vært å gjette. Hvor mange kamper som oppfyller kravet, står alltid ved
 * tallene.
 *
 * Et selvmål står på laget som fikk målet, så hver hendelse teller for laget
 * som står på den.
 */

export interface FlowGoal {
  minute: number;
  stoppage: number;
  /** +1 for AaFK, -1 for motstanderen. */
  side: 1 | -1;
}

export interface FlowMatchInput {
  match: RecordMatch & { result: "S" | "U" | "T" };
  goals: FlowGoal[];
}

export interface Record3 {
  played: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface Comeback {
  match: RecordMatch;
  /** Største underskudd AaFK hentet inn. */
  deficit: number;
}

export interface PeriodGoals {
  label: string;
  for: number;
  against: number;
}

export interface MatchFlow {
  /** Spilte, tellende kamper i utvalget. */
  played: number;
  /** Av dem: kamper med hele målrekkefølgen kjent. Alle tallene under gjelder disse. */
  analysed: number;
  scoredFirst: Record3;
  concededFirst: Record3;
  goalless: number;
  /** Seire etter å ha ligget under. */
  wonFromBehind: number;
  /** Uavgjort etter å ha ligget under. */
  drewFromBehind: number;
  /** Tap etter å ha ledet. */
  lostFromAhead: number;
  /** Uavgjort etter å ha ledet. */
  drewFromAhead: number;
  /** Kamper AaFK snudde til et bedre resultat med et mål fra 85. minutt. */
  lateGainers: number;
  /** Kamper motstanderen snudde mot AaFK med et mål fra 85. minutt. */
  lateLosers: number;
  /** Seire etter å ha ligget minst to mål under, størst underskudd og nyest først. */
  comebacks: Comeback[];
  periods: PeriodGoals[];
}

const PERIODS = ["1–15", "16–30", "31–45", "46–60", "61–75", "76–90", "Ekstraomganger"] as const;

/** Hvilket kvarter et mål hører til. Tilleggstid hører til omgangen den ble spilt i. */
export function periodOf(minute: number): (typeof PERIODS)[number] {
  if (minute > 90) return "Ekstraomganger";
  if (minute <= 15) return "1–15";
  if (minute <= 30) return "16–30";
  if (minute <= 45) return "31–45";
  if (minute <= 60) return "46–60";
  if (minute <= 75) return "61–75";
  return "76–90";
}

const LATE = 85;
const rank = { T: 0, U: 1, S: 2 } as const;
const resultOf = (score: number): "S" | "U" | "T" => (score > 0 ? "S" : score < 0 ? "T" : "U");

function tally(): Record3 {
  return { played: 0, wins: 0, draws: 0, losses: 0 };
}

function count(record: Record3, result: "S" | "U" | "T"): void {
  record.played += 1;
  if (result === "S") record.wins += 1;
  else if (result === "U") record.draws += 1;
  else record.losses += 1;
}

/** Selve utregningen, uten database, så den kan testes på konstruerte kamper. */
export function summarizeFlow(inputs: FlowMatchInput[], played: number): MatchFlow {
  const flow: MatchFlow = {
    played,
    analysed: inputs.length,
    scoredFirst: tally(),
    concededFirst: tally(),
    goalless: 0,
    wonFromBehind: 0,
    drewFromBehind: 0,
    lostFromAhead: 0,
    drewFromAhead: 0,
    lateGainers: 0,
    lateLosers: 0,
    comebacks: [],
    periods: PERIODS.map((label) => ({ label, for: 0, against: 0 })),
  };
  const periodIndex = new Map(PERIODS.map((label, index) => [label, index]));

  for (const { match, goals } of inputs) {
    const ordered = [...goals].sort((a, b) => a.minute - b.minute || a.stoppage - b.stoppage);
    if (ordered.length === 0) {
      flow.goalless += 1;
      continue;
    }
    count(ordered[0]!.side === 1 ? flow.scoredFirst : flow.concededFirst, match.result);

    let score = 0;
    let worst = 0;
    let best = 0;
    for (const goal of ordered) {
      const before = resultOf(score);
      score += goal.side;
      worst = Math.min(worst, score);
      best = Math.max(best, score);
      const period = flow.periods[periodIndex.get(periodOf(goal.minute))!]!;
      if (goal.side === 1) period.for += 1;
      else period.against += 1;
      if (goal.minute >= LATE && goal.minute <= 90) {
        const after = resultOf(score);
        // Bare mål som endret utfallet og ble stående: en utligning i 87. som
        // motstanderen svarte på i 90. snudde ingenting.
        const final = match.result;
        if (rank[after] > rank[before] && after === final && goal.side === 1) flow.lateGainers += 1;
        if (rank[after] < rank[before] && after === final && goal.side === -1) flow.lateLosers += 1;
      }
    }
    if (worst < 0 && match.result === "S") {
      flow.wonFromBehind += 1;
      if (worst <= -2) flow.comebacks.push({ match, deficit: -worst });
    }
    if (worst < 0 && match.result === "U") flow.drewFromBehind += 1;
    if (best > 0 && match.result === "T") flow.lostFromAhead += 1;
    if (best > 0 && match.result === "U") flow.drewFromAhead += 1;
  }

  flow.comebacks.sort((a, b) => b.deficit - a.deficit || b.match.date.localeCompare(a.match.date));
  if (flow.periods.at(-1)!.for + flow.periods.at(-1)!.against === 0) flow.periods.pop();
  return flow;
}

interface FlowRow {
  match_id: string;
  date: string;
  season: number;
  opponent: string;
  is_home: number;
  aafk_score: number;
  opponent_score: number;
  result: "S" | "U" | "T";
  decided_on_penalties: number | null;
  won_on_penalties: number | null;
  competition: string;
  url: string;
  goals: string;
}

/**
 * Kampforløpet for et utvalg tellende kamper. `where` er en SQL-betingelse på
 * `matches`, med parametre, skrevet av oss selv.
 */
export function computeMatchFlow(db: Db, where = "1 = 1", ...params: (string | number)[]): MatchFlow {
  const counting = `competition_type IN (${RECORD_COMPETITION_TYPES.map((t) => `'${t}'`).join(", ")})`;
  const rows = all<FlowRow>(
    db,
    `SELECT m.match_id, m.date, m.season, m.opponent, m.is_home, m.aafk_score, m.opponent_score,
            m.result, m.competition, m.url, m.decided_on_penalties, m.won_on_penalties,
            (SELECT json_group_array(json_object(
                      'minute', e.minute, 'stoppage', coalesce(e.stoppage, 0),
                      'side', CASE WHEN e.team = 'aafk' THEN 1 ELSE -1 END))
               FROM match_events e
              WHERE e.match_id = m.match_id AND e.event_type IN ('goal', 'penalty_goal', 'own_goal')) AS goals
       FROM matches m
      WHERE ${PLAYED_SQL.replace("status", "m.status")} AND m.${counting} AND m.result IS NOT NULL
        AND (${where})
      ORDER BY m.date`,
    ...params,
  );

  const inputs: FlowMatchInput[] = [];
  for (const row of rows) {
    const goals = JSON.parse(row.goals) as { minute: number | null; stoppage: number; side: 1 | -1 }[];
    const complete =
      goals.every((g) => g.minute !== null)
      && goals.filter((g) => g.side === 1).length === row.aafk_score
      && goals.filter((g) => g.side === -1).length === row.opponent_score;
    if (!complete) continue;
    inputs.push({
      match: {
        matchId: row.match_id,
        date: row.date,
        season: row.season,
        opponent: row.opponent,
        isHome: row.is_home === 1,
        aafkScore: row.aafk_score,
        opponentScore: row.opponent_score,
        competition: row.competition,
        url: row.url,
        shootout: shootoutOf(row.decided_on_penalties, row.won_on_penalties),
        result: row.result,
      },
      goals: goals.map((g) => ({ minute: g.minute!, stoppage: g.stoppage, side: g.side })),
    });
  }
  return summarizeFlow(inputs, rows.length);
}

/** Kampforløpet i hele arkivet. */
export function getMatchFlow(): MatchFlow {
  const db = open();
  try {
    return computeMatchFlow(db);
  } finally {
    db.close();
  }
}

/** Kampforløpet i én sesong. */
export function getSeasonMatchFlow(season: number): MatchFlow {
  const db = open();
  try {
    return computeMatchFlow(db, "m.season = ?", season);
  } finally {
    db.close();
  }
}
