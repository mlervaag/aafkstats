import { PLAYED_SQL, all, one, open } from "@aafkstats/db";
import { cache } from "react";
import { cupEdition } from "@/lib/club-history";

/*
 * Det kampsiden leser fra arkivet. Siden selv tegner bare: spørringene ligger her
 * så de kan leses og prøves uten å lete i tusen linjer JSX.
 */

export interface EventRow {
  /** Mangler når kilden bare gir målscorerne. Da står målene i kildens rekkefølge. */
  minute?: number;
  stoppage?: number;
  type: string;
  team: "home" | "away";
  player?: string;
  assist?: string;
  playerOff?: string;
  /** Satt når kortet gikk til treneren eller andre på benken, ikke en spiller. */
  staff?: "coach" | "assistant_coach" | "team_official";
}

export interface Lineup {
  formation?: string;
  starters: string[];
  subs: string[];
  coach?: string;
}

export interface TeamStats {
  possession?: number;
  shots?: number;
  shotsOnTarget?: number;
  corners?: number;
  fouls?: number;
  offsides?: number;
  xg?: number;
}

export interface ProviderRef {
  providerId: string;
  url?: string;
  retrievedAt?: string;
  fields: string[];
  /** Navnet til den som meldte inn opplysningen, for bidrag fra skjemaet. */
  contributor?: string;
}

export interface SourceRef {
  sourceId: string;
  page?: string;
  note?: string;
}

export interface ConflictValue {
  value: string | number | null;
  providerId: string;
  note?: string;
}

export interface ConflictRow {
  field: string;
  values: ConflictValue[];
  resolved: boolean;
  chosen?: string | number | null;
  chosenProviderId?: string;
  decision: string;
  decidedAt?: string;
  reason?: string;
  locked: boolean;
  note?: string;
}

export interface MatchDetail {
  id: string;
  season: number;
  opponent_club_id: string;
  opponent_name: string;
  is_home: number;
  neutral_venue: number;
  match_date: string;
  kickoff: string | null;
  status: string;
  competition_name: string;
  round: number | null;
  round_derived: number;
  home_name: string;
  away_name: string;
  home_score: number | null;
  away_score: number | null;
  home_ht_score: number | null;
  away_ht_score: number | null;
  venue_id: string | null;
  venue_name: string | null;
  attendance: number | null;
  referee: string | null;
  events: string;
  lineups: string | null;
  stats: string | null;
  providers: string;
  external_reports: string;
  conflicts: string;
  sources: string;
  confidence: string;
  stage: string | null;
  home_et_score: number | null;
  away_et_score: number | null;
  home_pens: number | null;
  away_pens: number | null;
  note: string | null;
}

function loadMatch(id: string): MatchDetail | undefined {
  const db = open();
  try {
    return one<MatchDetail>(
      db,
      `SELECT m.id, m.season, m.opponent_club_id, m.opponent_name, m.is_home, m.neutral_venue,
              m.match_date, m.kickoff, m.status, m.competition_name, m.round, m.round_derived, m.stage,
              h.name AS home_name, a.name AS away_name, m.home_score, m.away_score,
              m.home_ht_score, m.away_ht_score, m.home_et_score, m.away_et_score,
              m.home_pens, m.away_pens,
              m.venue_id, m.venue_name, m.attendance, m.referee, m.note,
              m.events, m.lineups, m.stats, m.external_reports, m.providers, m.sources, m.conflicts, m.confidence
       FROM core_matches m
       JOIN core_clubs h ON h.id = m.home_club_id
       JOIN core_clubs a ON a.id = m.away_club_id
       WHERE m.id = ?`,
      id,
    );
  } finally {
    db.close();
  }
}

/** Slår opp kampen én gang per forespørsel, også når både siden og metadataene spør. */
export const getMatch = cache(loadMatch);

export interface Neighbour {
  id: string;
  match_date: string;
  opponent_name: string;
}

/**
 * Kampen før og etter, i samme sesong og samme konkurranse.
 *
 * Kampsiden var en blindvei: eneste vei videre var tilbakeknappen. Serien leses
 * som en rekkefølge, og det er den rekkefølgen som skal kunne følges.
 *
 * Er kampen den første eller siste i konkurransen den sesongen, er neste steg
 * AaFKs kamp før eller etter, uansett konkurranse. Ellers sluttet veien på
 * cupfinalen 2009 og på siste serierunde hvert år.
 */
export function loadNeighbours(match: MatchDetail): { previous?: Neighbour; next?: Neighbour } {
  const db = open();
  try {
    const sameCompetition = (direction: "<" | ">") =>
      `SELECT id, match_date, opponent_name FROM core_matches
        WHERE season = ? AND competition_id = (SELECT competition_id FROM core_matches WHERE id = ?)
          AND match_date ${direction} ?
        ORDER BY match_date ${direction === "<" ? "DESC" : "ASC"} LIMIT 1`;
    const anyMatch = (direction: "<" | ">") =>
      `SELECT id, match_date, opponent_name FROM core_matches
        WHERE match_date ${direction} ? AND id <> ?
        ORDER BY match_date ${direction === "<" ? "DESC" : "ASC"}, id LIMIT 1`;
    const find = (direction: "<" | ">") =>
      one<Neighbour>(db, sameCompetition(direction), match.season, match.id, match.match_date) ??
      one<Neighbour>(db, anyMatch(direction), match.match_date, match.id);
    return { previous: find("<"), next: find(">") };
  } finally {
    db.close();
  }
}

export interface Meetings {
  previous?: Neighbour;
  next?: Neighbour;
  total: number;
}

/**
 * Møtet før og etter med samme motstander.
 *
 * Det er det folk slår opp etter en kamp mot Molde: hvordan gikk det sist?
 * Motstandersiden har hele lista, men å finne nabokampen der krever at man vet
 * hvor i lista man er.
 */
export function loadMeetings(match: MatchDetail): Meetings {
  const db = open();
  try {
    const sql = (direction: "<" | ">") =>
      `SELECT id, match_date, opponent_name FROM core_matches
        WHERE opponent_club_id = ? AND id <> ? AND match_date ${direction} ?
          AND (${PLAYED_SQL} OR status = 'scheduled')
        ORDER BY match_date ${direction === "<" ? "DESC" : "ASC"} LIMIT 1`;
    const total = one<{ n: number }>(db, `SELECT count(*) AS n FROM core_matches WHERE opponent_club_id = ? AND ${PLAYED_SQL}`, match.opponent_club_id)?.n ?? 0;
    return {
      previous: one<Neighbour>(db, sql("<"), match.opponent_club_id, match.id, match.match_date),
      next: one<Neighbour>(db, sql(">"), match.opponent_club_id, match.id, match.match_date),
      total,
    };
  } finally {
    db.close();
  }
}

/**
 * Hvor mange andre kamper som er spilt samme dag og måned i et annet år.
 *
 * Lenken til «På denne dagen» vises bare når det finnes noe der. Ellers viser
 * den siden uka rundt datoen, og lenken ville lovet mer enn den holder.
 */
export function loadSameDayCount(match: MatchDetail): number {
  const db = open();
  try {
    return one<{ n: number }>(
      db,
      `SELECT count(*) AS n FROM core_matches
        WHERE ${PLAYED_SQL} AND aafk_score IS NOT NULL
          AND substr(match_date, 6, 5) = substr(?, 6, 5) AND substr(match_date, 1, 4) <> substr(?, 1, 4)`,
      match.match_date, match.match_date,
    )?.n ?? 0;
  } finally {
    db.close();
  }
}

export interface CupStep {
  id: string;
  match_date: string;
  opponent_name: string;
  stage: string | null;
  round: number | null;
}

/**
 * AaFKs vei gjennom cupen det året kampen ble spilt, runde for runde.
 *
 * En cupkamp leses som ett steg i en rekke: hvem slo de ut for å komme hit,
 * og hvor endte det? Sesongsiden har kampene, men blandet med serien. Høstcupen
 * fra 2025 er sin egen utgave, samme regel som sesongsidene.
 */
export function loadCupRun(match: MatchDetail): CupStep[] {
  const db = open();
  try {
    const competition = one<{ competition_id: string }>(db, "SELECT competition_id FROM core_matches WHERE id = ?", match.id)?.competition_id;
    if (competition !== "nm") return [];
    const edition = cupEdition(match.season, match.match_date);
    return all<CupStep>(
      db,
      `SELECT id, match_date, opponent_name, stage, round FROM core_matches
        WHERE competition_id = 'nm' AND season = ? AND ${PLAYED_SQL}
        ORDER BY match_date, id`,
      match.season,
    ).filter((step) => cupEdition(match.season, step.match_date) === edition);
  } finally {
    db.close();
  }
}

export interface ShootoutKickRow {
  kick_number: number;
  team: "aafk" | "opponent";
  player: string | null;
  person_id: string | null;
  outcome: "scored" | "saved" | "missed";
  note: string | null;
}

/** Sparkene i straffesparkkonkurransen, i den rekkefølgen de ble tatt. */
export function loadShootoutKicks(matchId: string): ShootoutKickRow[] {
  const db = open();
  try {
    return all<ShootoutKickRow>(
      db,
      `SELECT kick_number, team, player, person_id, outcome, note
         FROM shootout_kicks WHERE match_id = ? ORDER BY kick_number`,
      matchId,
    );
  } finally {
    db.close();
  }
}

export interface MatchCoach {
  person_id: string;
  name: string;
  basis: "registered" | "adjacent" | "period";
}

/**
 * AaFKs trener i kampen, slik trenersidene fordeler kampene.
 *
 * Bare der personen er kjent. Grunnlaget vises, fordi «etter perioden» er en
 * slutning fra når treneren hadde jobben, ikke noe kampkilden sier.
 */
export function loadCoach(matchId: string): MatchCoach | undefined {
  const db = open();
  try {
    return one<MatchCoach>(
      db,
      `SELECT mc.person_id, p.name, mc.basis FROM core_match_coaches mc
         JOIN core_people p ON p.id = mc.person_id
        WHERE mc.match_id = ? AND mc.basis IN ('registered', 'adjacent', 'period')`,
      matchId,
    );
  } finally {
    db.close();
  }
}

const NAME_COLUMN = { core_sources: "title", core_providers: "name", core_clubs: "name" } as const;

/** Navnet på hver kilde, leverandør eller klubb kampen viser til, slått opp i ett kall. */
export function loadNames(table: keyof typeof NAME_COLUMN, ids: string[]): Map<string, string> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const db = open();
  try {
    const rows = all<{ id: string; name: string }>(
      db,
      `SELECT id, ${NAME_COLUMN[table]} AS name FROM ${table} WHERE id IN (${unique.map(() => "?").join(",")})`,
      ...unique,
    );
    return new Map(rows.map((row) => [row.id, row.name]));
  } finally {
    db.close();
  }
}

/** JSON-kolonnene i arkivet. Et ødelagt felt skal ikke ta ned siden. */
export function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}
