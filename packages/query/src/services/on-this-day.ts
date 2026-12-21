import { PLAYED_SQL, all, open, type Db } from "@aafkstats/db";
import { RECORD_COMPETITION_TYPES, playerUrls, sustainedFrom, type RecordMatch } from "./records.js";
import { shootoutOf } from "./shootout.js";

/**
 * «På denne dagen»: kamper, debuter og hattrick fra samme dato i tidligere år.
 *
 * ## Dag eller uke
 *
 * Datoen alene brukes når AaFK har spilt minst én kamp den dagen. Ellers, og det
 * gjelder stort sett vinteren, brukes uka rundt (tre dager før og etter), og
 * overskriften sier det. Er også uka tom, er det ingenting å vise.
 *
 * ## Hva som løftes fram
 *
 * Konkurransekamper før treningskamper, finaler og europacup før serie, og store
 * sifre før små. Alle kampene fra datoen telles i oppsummeringen; bare noen få
 * vises.
 *
 * ## Debuter
 *
 * En debut er første tellende kamp i arkivet, og den regnes bare fra sesongen
 * der oppstillingene holder seg (se `sustainedFrom`). Før det er første kamp vi
 * kjenner sjelden den første kampen spilleren spilte. Bare spillere med minst
 * {@link DEBUT_MIN_APPEARANCES} tellende kamper tas med, så lista blir navn folk
 * kjenner.
 */

export const DEBUT_MIN_APPEARANCES = 50;
const HIGHLIGHTS = 5;
const COUNTING_SQL = `competition_type IN (${RECORD_COMPETITION_TYPES.map((t) => `'${t}'`).join(", ")})`;

export interface DayMatch extends RecordMatch {
  result: "S" | "U" | "T" | null;
  /** Ekstra omtale når kampen var en finale, semifinale eller i europacup. */
  stage: string | null;
  friendly: boolean;
}

export interface DayFeat {
  name: string;
  url: string | null;
  match: RecordMatch;
}

export interface Debut extends DayFeat {
  appearances: number;
}

export interface Hattrick extends DayFeat {
  goals: number;
}

export interface OnThisDay {
  /** «day»: bare datoen. «week»: tre dager før og etter. */
  scope: "day" | "week";
  /** Datoene som er med, som «MM-DD». */
  monthDays: string[];
  /** Alle spilte kamper i perioden, treningskamper med. */
  total: number;
  /** Tellende kamper i perioden. */
  counting: { played: number; wins: number; draws: number; losses: number };
  /** Utvalget som vises, nyest først. */
  highlights: DayMatch[];
  debuts: Debut[];
  hattricks: Hattrick[];
  /** Første sesong debutene regnes fra. */
  debutsFrom: number | null;
}

/** «MM-DD» for datoen og, med `spread`, dagene rundt den. Skuddår håndteres av kalenderen. */
export function monthDaysAround(isoDate: string, spread = 0): string[] {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const days: string[] = [];
  for (let offset = -spread; offset <= spread; offset += 1) {
    const date = new Date(Date.UTC(y, m - 1, d + offset));
    days.push(date.toISOString().slice(5, 10));
  }
  return days;
}

interface DayRow {
  match_id: string;
  date: string;
  season: number;
  opponent: string;
  is_home: number;
  aafk_score: number;
  opponent_score: number;
  result: "S" | "U" | "T" | null;
  competition: string;
  competition_type: string;
  stage: string | null;
  url: string;
  decided_on_penalties: number | null;
  won_on_penalties: number | null;
}

const STAGE_WORDS: Record<string, string> = {
  final: "Finale",
  semi_final: "Semifinale",
  quarter_final: "Kvartfinale",
  // Kvalifiseringen føres på serien den gjelder plass i. Uten ordet sto
  // Bryne–AaFK i desember 2025 som en vanlig eliteseriekamp.
  qualifying: "Kvalifisering",
  playoff: "Kvalifisering",
  promotion_playoff: "Kvalifisering",
  relegation_playoff: "Kvalifisering",
};

/** Hvor mye en kamp fortjener plass. Høyere er mer minneverdig. */
export function notability(row: Pick<DayRow, "competition_type" | "stage" | "aafk_score" | "opponent_score">): number {
  // Treningskamper ligger så lavt at de bare vises når det ikke er nok annet.
  const type = { european: 4, national_cup: 2, playoff: 3, league: 2, friendly: -5 }[row.competition_type] ?? 1;
  // En finale i en treningsturnering er fortsatt en treningskamp.
  const stage = row.competition_type === "friendly" ? 0 : ({ final: 4, semi_final: 2, quarter_final: 1 }[row.stage ?? ""] ?? 0);
  const margin = Math.min(Math.abs(row.aafk_score - row.opponent_score), 5) * 0.5;
  const goals = Math.min(row.aafk_score + row.opponent_score, 8) * 0.1;
  return type + stage + margin + goals;
}

function toMatch(row: DayRow): DayMatch {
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
    result: row.result,
    stage: row.competition_type === "european" && !row.stage?.endsWith("final")
      ? null
      : STAGE_WORDS[row.stage ?? ""] ?? null,
    friendly: row.competition_type === "friendly",
  };
}

const matchSql = (placeholders: string) =>
  `SELECT match_id, date, season, opponent, is_home, aafk_score, opponent_score, result,
          competition, competition_type, stage, url, decided_on_penalties, won_on_penalties
     FROM matches
    WHERE ${PLAYED_SQL} AND aafk_score IS NOT NULL AND substr(date, 6, 5) IN (${placeholders})`;

/** «På denne dagen» for en dato, som «2026-12-11». Bare kamper før datoen tas med. */
export function computeOnThisDay(db: Db, isoDate: string): OnThisDay | null {
  let scope: "day" | "week" = "day";
  let monthDays = monthDaysAround(isoDate);
  const fetch = (days: string[]) =>
    all<DayRow>(db, `${matchSql(days.map(() => "?").join(", "))} AND date < ?`, ...days, isoDate);
  let rows = fetch(monthDays);
  if (rows.length === 0) {
    scope = "week";
    monthDays = monthDaysAround(isoDate, 3);
    rows = fetch(monthDays);
  }
  if (rows.length === 0) return null;

  const counting = { played: 0, wins: 0, draws: 0, losses: 0 };
  for (const row of rows) {
    if (row.competition_type === "friendly" || row.result === null) continue;
    counting.played += 1;
    if (row.result === "S") counting.wins += 1;
    else if (row.result === "U") counting.draws += 1;
    else counting.losses += 1;
  }

  const highlights = [...rows]
    .sort((a, b) => notability(b) - notability(a) || b.date.localeCompare(a.date))
    .slice(0, HIGHLIGHTS)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(toMatch);

  const placeholders = monthDays.map(() => "?").join(", ");
  const toUrl = playerUrls(db);

  // Debuter: første tellende kamp, bare fra sesongen oppstillingene holder seg.
  const lineupShares = all<{ season: number; share: number }>(
    db,
    `SELECT m.season, count(DISTINCT a.match_id) * 1.0 / count(DISTINCT m.match_id) AS share
       FROM matches m LEFT JOIN core_appearances a ON a.match_id = m.match_id
      WHERE ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}
      GROUP BY m.season ORDER BY m.season`,
  );
  const debutsFrom = sustainedFrom(lineupShares);
  const debuts: Debut[] = [];
  if (debutsFrom !== null) {
    const debutRows = all<DayRow & { person_id: string | null; person_key: string; name: string; apps: number }>(
      db,
      // Rangeringen går over alle lagoppstillinger i arkivet. Den tar bare med
      // nøklene og kobler på kampen etterpå: med hele `matches`-raden i vinduet
      // brukte spørringen fem ganger så lang tid.
      `WITH counted AS (
         SELECT a.person_id, a.person_key, a.name, a.match_id,
                row_number() OVER (PARTITION BY coalesce(a.person_id, a.person_key) ORDER BY cm.match_date, cm.id) AS n,
                count(*) OVER (PARTITION BY coalesce(a.person_id, a.person_key)) AS apps
           FROM core_appearances a
           JOIN core_matches cm ON cm.id = a.match_id
           JOIN core_competitions c ON c.id = cm.competition_id
          WHERE ${PLAYED_SQL.replace("status", "cm.status")} AND ${COUNTING_SQL.replace("competition_type", "c.type")}
       )
       SELECT counted.person_id, counted.person_key,
              coalesce((SELECT p.name FROM people p WHERE p.id = counted.person_id), counted.name) AS name, counted.apps,
              m.match_id, m.date, m.season, m.opponent, m.is_home, m.aafk_score, m.opponent_score, m.result,
              m.competition, m.competition_type, m.stage, m.url, m.decided_on_penalties, m.won_on_penalties
         FROM counted JOIN matches m ON m.match_id = counted.match_id
        WHERE counted.n = 1 AND counted.apps >= ? AND m.season > ?
          AND substr(m.date, 6, 5) IN (${placeholders}) AND m.date < ?
        ORDER BY counted.apps DESC, m.date`,
      DEBUT_MIN_APPEARANCES, debutsFrom, ...monthDays, isoDate,
    );
    // `season > debutsFrom`: i den første dekkede sesongen er alle i stallen
    // «nye» for arkivet, også de som hadde spilt i årevis.
    for (const r of debutRows) {
      debuts.push({ name: r.name, url: toUrl(r.person_id, r.person_key), appearances: r.apps, match: toMatch(r) });
    }
  }

  const hattrickRows = all<DayRow & { person_id: string | null; person_key: string; name: string; goals: number }>(
    db,
    `SELECT ep.person_id, ep.person_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = ep.person_id), min(ep.name)) AS name,
            count(*) AS goals,
            m.match_id, m.date, m.season, m.opponent, m.is_home, m.aafk_score, m.opponent_score, m.result,
            m.competition, m.competition_type, m.stage, m.url, m.decided_on_penalties, m.won_on_penalties
       FROM core_event_people ep
       JOIN match_events e ON e.match_id = ep.match_id AND e.event_index = ep.event_index
       JOIN matches m ON m.match_id = ep.match_id
      WHERE ep.field = 'player' AND e.event_type IN ('goal', 'penalty_goal')
        AND ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}
        AND substr(m.date, 6, 5) IN (${placeholders}) AND m.date < ?
      GROUP BY ep.match_id, coalesce(ep.person_id, ep.person_key)
     HAVING count(*) >= 3
      ORDER BY goals DESC, m.date DESC`,
    ...monthDays, isoDate,
  );
  const hattricks = hattrickRows.map((r) => ({
    name: r.name,
    url: toUrl(r.person_id, r.person_key),
    goals: r.goals,
    match: toMatch(r),
  }));

  return { scope, monthDays, total: rows.length, counting, highlights, debuts, hattricks, debutsFrom };
}

export function getOnThisDay(isoDate: string): OnThisDay | null {
  const db = open();
  try {
    return computeOnThisDay(db, isoDate);
  } finally {
    db.close();
  }
}
