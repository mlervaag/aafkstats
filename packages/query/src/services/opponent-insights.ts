import { PLAYED_SQL, all, open, type Db } from "@aafkstats/db";
import { RECORD_COMPETITION_TYPES, longestRun, playerUrls, type RecordMatch } from "./records.js";
import { shootoutOf, type Shootout } from "./shootout.js";

/**
 * Historien mot én motstander, utover totalen.
 *
 * Totalen mot Molde er 28 seire, 24 uavgjort og 57 tap. Den skjuler at AaFK
 * vant 12 av 20 kamper på 1960-tallet og 4 av 26 på 2010-tallet. Denne
 * tjenesten deler opp oppgjørene i tiår, hjemme og borte, rekker og
 * målscorere, slik at motstandersiden kan fortelle historien og ikke bare
 * summen.
 *
 * Bare tellende kamper (serie, NM, europacup og kvalifisering) er med.
 * Treningskamper står fortsatt i kamplista og i totalen på siden, men en
 * oppkjøringskamp sier lite om et rivaleri.
 */

const COUNTING_SQL = `m.competition_type IN (${RECORD_COMPETITION_TYPES.map((t) => `'${t}'`).join(", ")})`;
const PLAYED_M = PLAYED_SQL.replace("status", "m.status");

export interface Tally {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface DecadeTally extends Tally {
  /** Første år i tiåret, f.eks. 1960. */
  decade: number;
}

export interface OpponentStreak {
  kind: "unbeaten" | "winless" | "wins" | "losses";
  length: number;
  from: RecordMatch;
  to: RecordMatch;
}

export interface OpponentScorer {
  name: string;
  url: string | null;
  goals: number;
}

export interface OpponentInsights {
  /** Antall tellende kamper innsikten bygger på. */
  counted: number;
  firstMeeting: RecordMatch | null;
  lastMeeting: RecordMatch | null;
  byDecade: DecadeTally[];
  home: Tally;
  away: Tally;
  neutral: Tally;
  biggestWin: RecordMatch | null;
  biggestDefeat: RecordMatch | null;
  /** Lengste rekke uten tap og uten seier, når den er minst tre kamper. */
  longestUnbeaten: OpponentStreak | null;
  longestWinless: OpponentStreak | null;
  /** Rekka som pågår nå, når den er minst tre kamper. */
  currentRun: OpponentStreak | null;
  topScorers: OpponentScorer[];
  /** Mål AaFK har scoret i de tellende kampene, og hvor mange av dem som har navngitt målscorer. */
  goalsScored: number;
  goalsWithScorer: number;
  /** Første sesong i de tellende kampene; før 1950 er arkivet ikke komplett. */
  firstSeason: number | null;
}

interface Row {
  match_id: string;
  date: string;
  season: number;
  opponent: string;
  is_home: number;
  neutral_venue: number;
  aafk_score: number;
  opponent_score: number;
  result: "S" | "U" | "T";
  competition: string;
  url: string;
  decided_on_penalties: number | null;
  won_on_penalties: number | null;
}

const MIN_STREAK = 3;

function toMatch(row: Row): RecordMatch {
  return {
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
  };
}

export function emptyTally(): Tally {
  return { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
}

function add(tally: Tally, row: Pick<Row, "result" | "aafk_score" | "opponent_score">): void {
  tally.played += 1;
  if (row.result === "S") tally.wins += 1;
  else if (row.result === "U") tally.draws += 1;
  else tally.losses += 1;
  tally.goalsFor += row.aafk_score;
  tally.goalsAgainst += row.opponent_score;
}

/**
 * Kampens resultat slik rekkene leser det. «SP» og «TP» er uavgjort avgjort på
 * straffer, vunnet og tapt.
 *
 * I tellingen (seire, uavgjort, tap) står en straffekamp som uavgjort. I en
 * rekke kan den ikke det: AaFK slo Brann ut av NM på straffer i 2002, og da er
 * «17 kamper på rad uten seier» fra 1917 til 2007 feil i alt annet enn
 * teknisk forstand. Regelen er derfor at en straffeseier avbryter en rekke uten
 * seier og en straffetap en rekke uten tap. Den forlenger ingen rekke med
 * seire eller tap på rad, for den var ikke en seier eller et tap på banen.
 */
export type StreakResult = "S" | "U" | "T" | "SP" | "TP";

export const STREAK_HOLDS: Record<OpponentStreak["kind"], (r: string) => boolean> = {
  wins: (r) => r === "S",
  losses: (r) => r === "T",
  unbeaten: (r) => r !== "T" && r !== "TP",
  winless: (r) => r !== "S" && r !== "SP",
};

export function streakResult(result: "S" | "U" | "T", shootout: Shootout): StreakResult {
  if (result === "U" && shootout === "won") return "SP";
  if (result === "U" && shootout === "lost") return "TP";
  return result;
}

/** Rekka som pågår ved slutten av lista: lengste av «uten tap», «uten seier» som holder på siste kamp. */
export function currentRunOf(results: string[]): { kind: OpponentStreak["kind"]; length: number } | null {
  if (results.length === 0) return null;
  // Det mest presise vilkåret som gir en rekke på minst tre vinner: tre strake
  // seire sier mer enn tre kamper uten tap.
  const kinds: OpponentStreak["kind"][] = ["wins", "losses", "unbeaten", "winless"];
  for (const kind of kinds) {
    const holds = STREAK_HOLDS[kind];
    let length = 0;
    for (let i = results.length - 1; i >= 0 && holds(results[i]!); i--) length += 1;
    if (length >= MIN_STREAK) return { kind, length };
  }
  return null;
}

export function computeOpponentInsights(db: Db, clubId: string): OpponentInsights {
  const rows = all<Row>(
    db,
    `SELECT m.match_id, m.date, m.season, m.opponent, m.is_home, m.neutral_venue,
            m.aafk_score, m.opponent_score, m.result, m.competition, m.url,
            m.decided_on_penalties, m.won_on_penalties
       FROM matches m
      WHERE m.opponent_club_id = ? AND ${PLAYED_M} AND ${COUNTING_SQL} AND m.result IS NOT NULL
      ORDER BY m.date, m.match_id`,
    clubId,
  );

  const decades = new Map<number, DecadeTally>();
  const home = emptyTally();
  const away = emptyTally();
  const neutral = emptyTally();
  for (const row of rows) {
    const decade = Math.floor(row.season / 10) * 10;
    const tally = decades.get(decade) ?? { decade, ...emptyTally() };
    add(tally, row);
    decades.set(decade, tally);
    add(row.neutral_venue === 1 ? neutral : row.is_home === 1 ? home : away, row);
  }

  const margin = (r: Row) => r.aafk_score - r.opponent_score;
  const pick = (better: (a: Row, b: Row) => boolean, filter: (r: Row) => boolean) =>
    rows.filter(filter).reduce<Row | null>((best, row) => (best === null || better(row, best) ? row : best), null);
  // Ved lik margin vinner flest mål, og deretter den eldste: den kom først.
  const biggestWin = pick((a, b) => margin(a) > margin(b) || (margin(a) === margin(b) && a.aafk_score > b.aafk_score), (r) => margin(r) > 0);
  const biggestDefeat = pick((a, b) => margin(a) < margin(b) || (margin(a) === margin(b) && a.opponent_score > b.opponent_score), (r) => margin(r) < 0);

  const results = rows.map((r) => streakResult(r.result, shootoutOf(r.decided_on_penalties, r.won_on_penalties)));
  const streak = (kind: OpponentStreak["kind"], holds: (r: string) => boolean): OpponentStreak | null => {
    const found = longestRun(results, holds);
    if (found === null || found.to - found.from + 1 < MIN_STREAK) return null;
    return { kind, length: found.to - found.from + 1, from: toMatch(rows[found.from]!), to: toMatch(rows[found.to]!) };
  };
  const current = currentRunOf(results);
  const currentRun = current
    ? {
        kind: current.kind,
        length: current.length,
        from: toMatch(rows[rows.length - current.length]!),
        to: toMatch(rows[rows.length - 1]!),
      }
    : null;

  const toUrl = playerUrls(db);
  const scorers = all<{ person_id: string | null; person_key: string; name: string; goals: number }>(
    db,
    `SELECT ep.person_id, ep.person_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = ep.person_id), min(ep.name)) AS name,
            count(*) AS goals
       FROM core_event_people ep
       JOIN matches m ON m.match_id = ep.match_id
       JOIN match_events e ON e.match_id = ep.match_id AND e.event_index = ep.event_index
      WHERE m.opponent_club_id = ? AND ${PLAYED_M} AND ${COUNTING_SQL}
        AND ep.field = 'player' AND e.event_type IN ('goal', 'penalty_goal')
        AND (ep.person_id IS NOT NULL OR instr(ep.person_key, ' ') > 0)
      GROUP BY coalesce(ep.person_id, ep.person_key)
      ORDER BY goals DESC, name
      LIMIT 5`,
    clubId,
  );
  const named = all<{ n: number }>(
    db,
    `SELECT count(*) AS n FROM match_events e JOIN matches m ON m.match_id = e.match_id
      WHERE m.opponent_club_id = ? AND ${PLAYED_M} AND ${COUNTING_SQL}
        AND e.team = 'aafk' AND e.event_type IN ('goal', 'penalty_goal') AND e.player IS NOT NULL`,
    clubId,
  )[0]?.n ?? 0;

  return {
    counted: rows.length,
    firstMeeting: rows[0] ? toMatch(rows[0]) : null,
    lastMeeting: rows.at(-1) ? toMatch(rows.at(-1)!) : null,
    byDecade: [...decades.values()].sort((a, b) => a.decade - b.decade),
    home,
    away,
    neutral,
    biggestWin: biggestWin ? toMatch(biggestWin) : null,
    biggestDefeat: biggestDefeat ? toMatch(biggestDefeat) : null,
    longestUnbeaten: streak("unbeaten", STREAK_HOLDS.unbeaten),
    longestWinless: streak("winless", STREAK_HOLDS.winless),
    currentRun,
    topScorers: scorers
      // Én scoring er ingen toppliste.
      .filter((s) => s.goals >= 2)
      .map((s) => ({
        name: s.name,
        goals: s.goals,
        url: toUrl(s.person_id, s.person_key),
      })),
    goalsScored: home.goalsFor + away.goalsFor + neutral.goalsFor,
    goalsWithScorer: named,
    firstSeason: rows[0]?.season ?? null,
  };
}

/** Innsikten fra den publiserte arkivfila. */
export function getOpponentInsights(clubId: string): OpponentInsights {
  const db = open();
  try {
    return computeOpponentInsights(db, clubId);
  } finally {
    db.close();
  }
}
