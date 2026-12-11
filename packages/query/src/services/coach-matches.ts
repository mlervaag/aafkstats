import { all, open } from "@aafkstats/db";
import { slugify } from "@aafkstats/schema";
import type { CoachBasis } from "@aafkstats/schema";

/**
 * Kampene til en hovedtrener, og oversikten over alle hovedtrenerne.
 *
 * Alt her leser `match_coaches`, der byggesteget har avgjort treneren i hver
 * kamp og lagret hvordan (se `attributeCoaches()` i schema-pakka). Ingenting
 * her fordeler kamper på nytt: en side som regnet selv, ville før eller siden
 * svart annerledes enn API-et og spørreverktøyet.
 */

export interface CoachMatch {
  matchId: string;
  url: string;
  date: string;
  season: number;
  competition: string;
  competitionId: string;
  competitionType: string | null;
  competitionTier: number | null;
  stage: string | null;
  isHome: boolean;
  opponent: string;
  opponentClubId: string | null;
  aafkScore: number | null;
  opponentScore: number | null;
  result: "S" | "U" | "T" | null;
  decidedOnPenalties: boolean;
  wonOnPenalties: boolean;
  basis: Exclude<CoachBasis, "unresolved" | "unknown">;
  /** Arkivet har laguttaket. Uten det står ingen spillere på kampen. */
  hasLineup: boolean;
}

/** Kamper som teller i en treners tall: alt unntatt treningskamper. */
export function countsForCoach(match: Pick<CoachMatch, "competitionType">): boolean {
  return match.competitionType !== "friendly";
}

interface CoachMatchRow {
  match_id: string;
  url: string;
  date: string;
  season: number;
  competition: string;
  competition_id: string;
  competition_type: string | null;
  competition_tier: number | null;
  stage: string | null;
  is_home: number;
  opponent: string;
  opponent_club_id: string | null;
  aafk_score: number | null;
  opponent_score: number | null;
  result: "S" | "U" | "T" | null;
  decided_on_penalties: number | null;
  won_on_penalties: number | null;
  basis: CoachMatch["basis"];
  has_lineup: number;
}

const MATCH_COLUMNS = `
  m.match_id, m.url, m.date, mc.coach_season AS season, m.competition, m.competition_id, m.competition_type,
  m.competition_tier, m.stage, m.is_home, m.opponent, m.opponent_club_id, m.aafk_score,
  m.opponent_score, m.result, m.decided_on_penalties, m.won_on_penalties, mc.basis,
  EXISTS (SELECT 1 FROM core_appearances a WHERE a.match_id = m.match_id) AS has_lineup`;

const toMatch = (row: CoachMatchRow): CoachMatch => ({
  matchId: row.match_id,
  url: row.url,
  date: row.date,
  season: row.season,
  competition: row.competition,
  competitionId: row.competition_id,
  competitionType: row.competition_type,
  competitionTier: row.competition_tier,
  stage: row.stage,
  isHome: row.is_home === 1,
  opponent: row.opponent,
  opponentClubId: row.opponent_club_id,
  aafkScore: row.aafk_score,
  opponentScore: row.opponent_score,
  result: row.result,
  decidedOnPenalties: row.decided_on_penalties === 1,
  wonOnPenalties: row.won_on_penalties === 1,
  basis: row.basis,
  hasLineup: row.has_lineup === 1,
});

/** Alle kampene treneren har fått, eldste først. Treningskamper er med. */
export function getCoachMatches(personId: string): CoachMatch[] {
  const db = open();
  try {
    return all<CoachMatchRow>(
      db,
      `SELECT ${MATCH_COLUMNS}
         FROM match_coaches mc
         JOIN matches m ON m.match_id = mc.match_id
        WHERE mc.person_id = ?
        ORDER BY m.date, m.match_id`,
      personId,
    ).map(toMatch);
  } finally {
    db.close();
  }
}

/** Personene som har minst én kamp som hovedtrener. */
export function getCoachIds(): string[] {
  const db = open();
  try {
    return all<{ person_id: string }>(
      db,
      `SELECT DISTINCT person_id FROM match_coaches WHERE person_id IS NOT NULL ORDER BY person_id`,
    ).map((row) => row.person_id);
  } finally {
    db.close();
  }
}

export interface LeagueSeason {
  season: number;
  competition: string;
  tier: number | null;
  position: number | null;
  teams: number | null;
  promoted: boolean;
  relegated: boolean;
  /** Seriekampene laget spilte den sesongen, for å se om treneren hadde hele. */
  played: number;
}

/** Serieplasseringen de sesongene treneren hadde laget, slik sesongsiden viser den. */
export function getLeagueSeasons(seasons: number[]): LeagueSeason[] {
  if (seasons.length === 0) return [];
  const db = open();
  try {
    return all<{
      season: number; competition: string; competition_tier: number | null; final_position: number | null;
      teams_in_league: number | null; promoted: number; relegated: number; played: number;
    }>(
      db,
      `SELECT season, competition, competition_tier, final_position, teams_in_league, promoted, relegated, played
         FROM seasons
        WHERE competition_type = 'league'
          AND season IN (${seasons.map(() => "?").join(",")})
        ORDER BY season`,
      ...seasons,
    ).map((row) => ({
      season: row.season,
      competition: row.competition,
      tier: row.competition_tier,
      position: row.final_position,
      teams: row.teams_in_league || null,
      promoted: row.promoted === 1,
      relegated: row.relegated === 1,
      played: row.played,
    }));
  } finally {
    db.close();
  }
}

export interface CoachPlayer {
  /** Adressen til spillersiden: personfila der den finnes, ellers den utledede. */
  id: string;
  /** Har en side å lenke til. En målscorer uten personfil og uten laguttak har ingen. */
  linked: boolean;
  name: string;
  starts: number;
  bench: number;
  goals: number;
  /** Første kamp for AaFK var under denne treneren. */
  debut: string | null;
}

/**
 * Spillerne som sto i troppen i trenerens tellende kamper.
 *
 * Bygger på laguttakene, som finnes fra omtrent 1982. Mål knyttes til spilleren
 * med navnenøkkelen innenfor de samme kampene, slik spillersidene gjør.
 * `bench` er oppført på benken, ikke nødvendigvis innbyttet.
 */
export function getCoachPlayers(personId: string): CoachPlayer[] {
  const db = open();
  try {
    const rows = all<{ person_key: string; person_id: string | null; name: string; starts: number; bench: number }>(
      db,
      `SELECT a.person_key, a.person_id, min(a.name) AS name,
              sum(a.role = 'start') AS starts, sum(a.role = 'bench') AS bench
         FROM core_appearances a
         JOIN match_coaches mc ON mc.match_id = a.match_id
        WHERE mc.person_id = ? AND mc.competition_type <> 'friendly'
        GROUP BY coalesce(a.person_id, a.person_key)`,
      personId,
    );
    // Målene telles fra koblingen mellom hendelse og person, som også dekker
    // årene før laguttakene. En målscorer uten laguttak blir egen rad.
    const scorers = all<{ who: string; person_key: string; person_id: string | null; name: string; goals: number }>(
      db,
      `SELECT coalesce(ep.person_id, ep.person_key) AS who, min(ep.person_key) AS person_key,
              ep.person_id, min(ep.name) AS name, count(*) AS goals
         FROM core_event_people ep
         JOIN match_coaches mc ON mc.match_id = ep.match_id
         JOIN core_played m ON m.id = ep.match_id
         JOIN json_each(m.events) e ON CAST(e.key AS INTEGER) = ep.event_index
        WHERE mc.person_id = ? AND mc.competition_type <> 'friendly' AND ep.field = 'player'
          AND json_extract(e.value, '$.type') IN ('goal', 'penalty_goal')
        GROUP BY coalesce(ep.person_id, ep.person_key)`,
      personId,
    );
    const goals = new Map(scorers.map((row) => [row.who, row.goals]));
    // Første kamp for klubben, uansett trener. Talt over alle laguttak, slik at
    // en spiller som debuterte under en annen trener ikke regnes med.
    const debuts = new Map<string, { match_id: string; date: string; season: number }>();
    for (const row of all<{ who: string; match_id: string; date: string; season: number }>(
      db,
      `SELECT coalesce(a.person_id, a.person_key) AS who, a.match_id, m.match_date AS date, m.season
         FROM core_appearances a
         JOIN core_played m ON m.id = a.match_id
        ORDER BY m.match_date, m.id`,
    )) {
      if (!debuts.has(row.who)) debuts.set(row.who, row);
    }
    // En debut kan bare påstås der arkivet har laguttakene fra sesongen før.
    // Ellers er «første kamp i arkivet» bare første kamp med laguttak.
    const covered = new Set(all<{ season: number }>(
      db,
      `SELECT m.season
         FROM core_played m
        GROUP BY m.season
       HAVING avg(EXISTS (SELECT 1 FROM core_appearances a WHERE a.match_id = m.id)) >= 0.8`,
    ).map((row) => row.season));
    const ours = new Set(all<{ match_id: string }>(
      db,
      `SELECT match_id FROM match_coaches WHERE person_id = ?`,
      personId,
    ).map((row) => row.match_id));

    const inSquad = new Set(rows.map((row) => row.person_id ?? row.person_key));
    return [
      ...rows.map((row): CoachPlayer => {
        const first = debuts.get(row.person_id ?? row.person_key);
        return {
          id: row.person_id ?? slugify(row.person_key),
          linked: true,
          name: row.name,
          starts: row.starts,
          bench: row.bench,
          goals: goals.get(row.person_id ?? row.person_key) ?? 0,
          debut: first && ours.has(first.match_id) && covered.has(first.season - 1) ? first.date : null,
        };
      }),
      ...scorers
        .filter((row) => !inSquad.has(row.who))
        .map((row): CoachPlayer => ({
          id: row.person_id ?? slugify(row.person_key),
          linked: row.person_id !== null,
          name: row.name,
          starts: 0,
          bench: 0,
          goals: row.goals,
          debut: null,
        })),
    ]
      .sort((a, b) => b.starts - a.starts || b.goals - a.goals || a.name.localeCompare(b.name, "nb"));
  } finally {
    db.close();
  }
}

export type BasisCounts = Record<CoachBasis, number>;

export interface CoachSpell {
  /** Null for en uavklart periode. */
  personId: string | null;
  name: string;
  /** Personene det kan ha vært, for en uavklart periode. */
  candidates: { id: string; name: string }[];
  fromDate: string;
  toDate: string;
  fromSeason: number;
  toSeason: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  tiers: number[];
  basis: BasisCounts;
}

export interface CoachOverview {
  spells: CoachSpell[];
  basis: BasisCounts;
  /** Første sesong med en kjent trener. */
  fromSeason: number;
}

const emptyBasis = (): BasisCounts => ({ registered: 0, adjacent: 0, period: 0, unresolved: 0, unknown: 0 });

/**
 * Alle hovedtrenerne, én rad per sammenhengende periode, og dekningen totalt.
 *
 * Bare tellende kamper. En periode brytes når en annen trener, en uavklart kamp
 * eller en kamp uten trener kommer imellom; uavklarte kamper på rad blir en egen
 * rad, så sesongene arkivet ikke kan fordele står synlig i lista. Kamper uten
 * kjent trener før første kjente trener er bare med i dekningstallet.
 */
export function getCoachOverview(): CoachOverview {
  const db = open();
  try {
    const names = new Map(all<{ id: string; name: string }>(db, `SELECT id, name FROM people`).map((r) => [r.id, r.name]));
    const rows = all<{
      date: string; season: number; basis: CoachBasis; person_id: string | null; name: string | null;
      candidates: string; result: "S" | "U" | "T" | null; competition_tier: number | null;
    }>(
      db,
      `SELECT mc.date, mc.coach_season AS season, mc.basis, mc.person_id, mc.name, mc.candidates, m.result, m.competition_tier
         FROM match_coaches mc
         JOIN matches m ON m.match_id = mc.match_id
        WHERE mc.competition_type <> 'friendly'
        ORDER BY mc.date, mc.match_id`,
    );
    const firstKnown = rows.find((row) => row.basis !== "unknown");
    const relevant = firstKnown ? rows.filter((row) => row.date >= firstKnown.date) : [];
    const basis = emptyBasis();
    for (const row of relevant) basis[row.basis]++;

    const spells: (CoachSpell & { key: string })[] = [];
    let current: (CoachSpell & { key: string }) | null = null;
    for (const row of relevant) {
      if (row.basis === "unknown") {
        current = null;
        continue;
      }
      const key = row.basis === "unresolved" ? `?${row.candidates}` : (row.person_id ?? `navn:${row.name}`);
      if (!current || current.key !== key) {
        const candidates = row.basis === "unresolved"
          ? (JSON.parse(row.candidates) as string[]).map((id) => ({ id, name: names.get(id) ?? id }))
          : [];
        current = {
          key,
          personId: row.basis === "unresolved" ? null : row.person_id,
          name: row.basis === "unresolved" ? candidates.map((c) => c.name).join(" / ") : (row.name ?? ""),
          candidates,
          fromDate: row.date,
          toDate: row.date,
          fromSeason: row.season,
          toSeason: row.season,
          matches: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          tiers: [],
          basis: emptyBasis(),
        };
        spells.push(current);
      }
      current.toDate = row.date;
      current.toSeason = row.season;
      current.matches++;
      if (row.result === "S") current.wins++;
      else if (row.result === "U") current.draws++;
      else if (row.result === "T") current.losses++;
      if (row.competition_tier !== null && !current.tiers.includes(row.competition_tier)) {
        current.tiers.push(row.competition_tier);
        current.tiers.sort();
      }
      current.basis[row.basis]++;
    }
    return {
      spells: spells.map(({ key: _key, ...spell }) => spell),
      basis,
      fromSeason: firstKnown?.season ?? 0,
    };
  } finally {
    db.close();
  }
}

export interface SharedSeason {
  season: number;
  matches: number;
  /** De andre trenerne som kan ha hatt laget. */
  others: { id: string; name: string }[];
}

/**
 * Sesongene der treneren delte året med en annen uten at arkivet vet når de
 * byttet. Kampene der telles ikke på noen, og siden må si det.
 */
export function getSharedSeasons(personId: string): SharedSeason[] {
  const db = open();
  try {
    const names = new Map(all<{ id: string; name: string }>(db, `SELECT id, name FROM people`).map((r) => [r.id, r.name]));
    const bySeason = new Map<number, { matches: number; others: Set<string> }>();
    for (const row of all<{ season: number; candidates: string }>(
      db,
      `SELECT mc.coach_season AS season, mc.candidates
         FROM match_coaches mc, json_each(mc.candidates) c
        WHERE mc.basis = 'unresolved' AND mc.competition_type <> 'friendly' AND c.value = ?`,
      personId,
    )) {
      const entry = bySeason.get(row.season) ?? { matches: 0, others: new Set<string>() };
      entry.matches++;
      for (const id of JSON.parse(row.candidates) as string[]) if (id !== personId) entry.others.add(id);
      bySeason.set(row.season, entry);
    }
    return [...bySeason.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([season, entry]) => ({
        season,
        matches: entry.matches,
        others: [...entry.others].sort().map((id) => ({ id, name: names.get(id) ?? id })),
      }));
  } finally {
    db.close();
  }
}

/**
 * Treneren har jobben nå: kilden har en periode uten slutt. Uten den sier
 * siden «siste kamp», som er feil om en trener som fortsatt er ansatt.
 */
export function isCurrentCoach(personId: string): boolean {
  const db = open();
  try {
    return all(db, `SELECT 1 FROM declared_coach_spells WHERE person_id = ? AND to_season IS NULL`, personId).length > 0;
  } finally {
    db.close();
  }
}
