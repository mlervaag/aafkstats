import { PLAYED_SQL, all, one, open, type Db } from "@aafkstats/db";
import { RECORD_COMPETITION_TYPES } from "@aafkstats/query";
import { slugify } from "@aafkstats/schema";
import { NEWSPAPER_FACSIMILE } from "./newspaper-articles";
import { getPlayerIndex } from "@aafkstats/query/services/player-index";

export interface ArchiveMatch {
  matchId: string;
  date: string;
  /** Klokkeslett når kilden oppgir det. Bare interessant for kamper som ikke er spilt. */
  kickoff: string | null;
  competition: string;
  /**
   * Kampens tilstand.
   *
   * Terminlista ligger i arkivet på lik linje med resten, så uten dette feltet
   * rendres en kamp som ikke er spilt som et tomt resultat, og leseren har ingen
   * måte å se forskjell på «vi vet ikke» og «den er ikke spilt ennå».
   */
  status: string;
  isHome: boolean;
  opponent: string;
  opponentId: string;
  aafkScore: number | null;
  opponentScore: number | null;
  result: "S" | "U" | "T" | null;
  afterExtraTime: boolean;
  decidedOnPenalties: boolean;
  wonOnPenalties: boolean | null;
  /** Avisfaksimiler som er redaksjonelt knyttet til kampen. */
  newspaperArticleCount: number;
  url: string;
}

interface MatchRow {
  match_id: string;
  date: string;
  kickoff: string | null;
  competition: string;
  status: string;
  is_home: number;
  opponent: string;
  opponent_club_id: string;
  aafk_score: number | null;
  opponent_score: number | null;
  result: "S" | "U" | "T" | null;
  after_extra_time: number;
  decided_on_penalties: number;
  won_on_penalties: number | null;
  newspaper_article_count: number;
  url: string;
}

export interface SourceResult {
  id: string;
  sourceId: string;
  season: number;
  page: number;
  date: string | null;
  opponent: string | null;
  opponentClubId: string | null;
  aafkScore: number | null;
  opponentScore: number | null;
  result: "S" | "U" | "T" | null;
  competitionId: string | null;
  status: "played" | "walkover";
  replay: boolean;
  afterExtraTime: boolean;
  round: number | null;
  resultGroupId: string | null;
  matchId: string | null;
  note: string | null;
}

interface SourceResultRow {
  id: string; source_id: string; season: number; page: number;
  date: string | null;
  opponent: string | null; opponent_club_id: string | null; aafk_score: number | null; opponent_score: number | null;
  result: SourceResult["result"]; competition_id: string | null;
  status: SourceResult["status"]; replay: number; after_extra_time: number;
  round: number | null; result_group_id: string | null; match_id: string | null; note: string | null;
}

function mapSourceResult(row: SourceResultRow): SourceResult {
  return {
    id: row.id, sourceId: row.source_id, season: row.season, page: row.page,
    date: row.date,
    opponent: row.opponent, opponentClubId: row.opponent_club_id,
    aafkScore: row.aafk_score, opponentScore: row.opponent_score,
    result: row.result, competitionId: row.competition_id, status: row.status,
    replay: row.replay === 1, afterExtraTime: row.after_extra_time === 1,
    round: row.round, resultGroupId: row.result_group_id, matchId: row.match_id, note: row.note,
  };
}

export interface SeasonSummary {
  season: number;
  competitionId: string;
  competitionType: string;
  competition: string;
  competitionTier: number | null;
  /** Sluttplass i tabellen. Kun for serien, og bare der arkivet vet det. */
  finalPosition: number | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  /** Forbehold om sesongen, f.eks. at den er ufullstendig i arkivet. */
  note: string | null;
  /**
   * Hvor godt sesongen er dekket, regnet ut i byggesteget.
   *
   * «87 sesonger» betyr 87 år med minst én registrert kamp. Uten dette feltet er
   * det umulig for en leser å se forskjell på en komplett serie og tre løsrevne
   * kamper fra 1951.
   *
   * 'unverified' er sesonger med sammenhengende runder der ingen vet hvor mange
   * det skulle vært. De så komplette ut før, og var det ikke nødvendigvis.
   */
  /** `not_started`: serien har terminliste, men ingen spilte kamper. Tallene er 0. */
  coverage: "complete" | "in_progress" | "not_started" | "partial" | "unverified" | "isolated" | "not_applicable";
  /**
   * Hva merket hviler på.
   *
   * 'rounds_and_standings' er sterkest: sluttabellen sier hvor mange kamper AaFK
   * spilte, og arkivet har like mange. De to tallene er hentet fra hver sin
   * parsing av kilden, så de bekrefter hverandre.
   */
  coverageEvidence:
    | "rounds_and_standings"
    | "derived_rounds_and_standings"
    | "rounds_and_declared_count"
    | "rounds_only"
    | "isolated_matches_only"
    | "season_in_progress"
    | "season_not_started"
    | "not_applicable";
  /** Hvor mange kamper sesongen skulle hatt, når noen vet det. */
  expectedMatches: number | null;
  /** Høyeste serierunde. For en komplett sesong: antall runder. */
  lastRound: number | null;
  /**
   * Kamper igjen på terminlista.
   *
   * Skiller en sesong som pågår fra en som mangler noe. Uten det står
   * inneværende år som «delvis» fra januar til desember, som om arkivet hadde
   * hull der det bare er kamper som ikke er spilt ennå.
   */
  scheduled: number;
  url: string;
}

interface SeasonRow {
  season: number;
  competition_id: string;
  competition_type: string;
  competition: string;
  competition_tier: number | null;
  final_position: number | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  note: string | null;
  coverage: SeasonSummary["coverage"];
  coverage_evidence: SeasonSummary["coverageEvidence"];
  expected_matches: number | null;
  last_round: number | null;
  scheduled: number;
  url: string;
}

export interface OpponentSummary {
  id: string;
  opponent: string;
  city: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  firstMeeting: string;
  lastMeeting: string | null;
  url: string;
}

interface OpponentRow {
  opponent_club_id: string;
  opponent: string;
  city: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  first_meeting: string;
  last_meeting: string | null;
  url: string;
}

/**
 * Hva arkivet faktisk inneholder akkurat nå.
 *
 * Finnes fordi tallene ellers står som tekst i seks forskjellige sider, og hver
 * innhøsting gjør dem gale igjen. Et arkiv som lyver om sitt eget omfang er verre
 * enn et som ikke sier noe — særlig når hele poenget er etterprøvbarhet.
 */
export interface ArchiveCoverage {
  /** Kamper med kjent resultat. Se `SPILT`. */
  matches: number;
  /** Kamper på terminlista som ikke er spilt ennå. Telles aldri med i `matches`. */
  upcoming: number;
  seasons: number;
  firstSeason: number | null;
  lastSeason: number | null;
  /** Kamper per konkurranse, flest først. */
  byCompetition: { competition: string; type: string; matches: number }[];
  /** Kamper med minst én registrert hendelse — mål, kort eller bytte. */
  withEvents: number;
  withAttendance: number;
  withReport: number;
}

export interface ArchiveTotals {
  /** Alle registrerte kamper, også kamper på terminlista. */
  matches: number;
  /** Kamper som følger arkivets felles definisjon av «spilt». */
  played: number;
  /** AaFKs mål i spilte kamper (samme utvalg som `played`). */
  goalsFor: number;
  /** Kamper på terminlista som ikke er spilt ennå. */
  upcoming: number;
  /** Avlyste, utsatte og andre registrerte oppføringer som verken er spilt eller planlagt. */
  otherStatus: number;
  seasons: number;
  opponents: number;
  first: string | null;
  /** Siste kamp med resultat, ikke siste dato i arkivet. */
  last: string | null;
}

/**
 * Kampene som faktisk har funnet sted.
 *
 * Terminlista for inneværende sesong ligger i arkivet på lik linje med resten, og
 * uten dette skillet teller forsiden også framtidige AaFK-kamper, mens
 * «fra 1917 til 2026» kan hente siste årstall fra en kamp i desember. Ingen av
 * delene er galt regnet, men ingen leser overskriften slik.
 *
 * Regelen er den samme som `core_played` i SQL-skjemaet, hentet fra ett sted
 * slik at nettstedet og aggregatene ikke kan telle forskjellig.
 */
const SPILT = PLAYED_SQL;

const matchColumns = `match_id, date, kickoff, competition, status, is_home, opponent,
  opponent_club_id, aafk_score, opponent_score, result, after_extra_time,
  decided_on_penalties, won_on_penalties,
  (SELECT count(*)
     FROM core_matches article_match
     JOIN json_each(article_match.external_reports) report
    WHERE article_match.id = matches.match_id
      AND ${NEWSPAPER_FACSIMILE}) AS newspaper_article_count,
  url`;

function mapMatch(row: MatchRow): ArchiveMatch {
  return {
    matchId: row.match_id,
    date: row.date,
    kickoff: row.kickoff,
    competition: row.competition,
    status: row.status,
    isHome: row.is_home === 1,
    opponent: row.opponent,
    opponentId: row.opponent_club_id,
    aafkScore: row.aafk_score,
    opponentScore: row.opponent_score,
    result: row.result,
    afterExtraTime: row.after_extra_time === 1,
    decidedOnPenalties: row.decided_on_penalties === 1,
    wonOnPenalties: row.won_on_penalties === null ? null : row.won_on_penalties === 1,
    newspaperArticleCount: row.newspaper_article_count,
    url: row.url,
  };
}

function mapSeason(row: SeasonRow): SeasonSummary {
  return {
    season: row.season,
    competitionId: row.competition_id,
    competitionType: row.competition_type,
    competition: row.competition,
    competitionTier: row.competition_tier,
    finalPosition: row.final_position,
    played: row.played,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    goalDifference: row.goal_difference,
    note: row.note,
    coverage: row.coverage,
    coverageEvidence: row.coverage_evidence,
    expectedMatches: row.expected_matches,
    lastRound: row.last_round,
    scheduled: row.scheduled,
    url: row.url,
  };
}

function mapOpponent(row: OpponentRow): OpponentSummary {
  return {
    id: row.opponent_club_id,
    opponent: row.opponent,
    city: row.city,
    played: row.played,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    firstMeeting: row.first_meeting,
    lastMeeting: row.last_meeting,
    url: row.url,
  };
}

/**
 * Neste kamp på terminlista.
 *
 * Terminlista har ligget i arkivet hele tiden uten å bli vist noe sted. For et
 * klubbarkiv er dette den ene opplysningen folk kommer tilbake for mellom
 * kampene, og den koster ingen nye data å vise.
 *
 * Datoen sammenlignes som tekst mot dagens dato, ikke mot et tidspunkt. En kamp
 * som spilles i kveld skal stå som neste kamp helt til dagen er omme.
 *
 * `today` finnes for testene. Et arkiv der svaret avhenger av når spørsmålet
 * stilles kan ellers ikke testes uten å fryse klokka.
 */
export function loadNextMatch(today = new Date().toISOString().slice(0, 10)): ArchiveMatch | undefined {
  const db = open();
  try {
    const row = one<MatchRow>(
      db,
      `SELECT ${matchColumns} FROM matches
        WHERE status = 'scheduled' AND date >= ? ORDER BY date LIMIT 1`,
      today,
    );
    return row ? mapMatch(row) : undefined;
  } finally {
    db.close();
  }
}

/**
 * De siste tellende møtene med en motstander, nyeste først.
 *
 * Samme utvalg som `getOpponentInsights`, så lista under «Før kampen» består av
 * kamper som er med i tallene over den.
 */
export function loadLatestMeetings(opponentClubId: string, limit: number): ArchiveMatch[] {
  const db = open();
  try {
    return all<MatchRow>(
      db,
      `SELECT ${matchColumns} FROM matches
        WHERE opponent_club_id = ? AND ${SPILT}
          AND competition_type IN (${RECORD_COMPETITION_TYPES.map((type) => `'${type}'`).join(", ")})
        ORDER BY date DESC LIMIT ?`,
      opponentClubId, limit,
    ).map(mapMatch);
  } finally {
    db.close();
  }
}

export function loadOverview(): { recent: ArchiveMatch[]; totals: ArchiveTotals } {
  const db = open();
  try {
    const recent = all<MatchRow>(db, `SELECT ${matchColumns} FROM matches WHERE ${SPILT} ORDER BY date DESC LIMIT 5`);
    const totals = one<ArchiveTotals>(
      db,
      `SELECT count(*) AS matches,
              -- År med en spilt kamp. Terminlista for neste år gjør ikke arkivet et år lengre.
              (SELECT count(DISTINCT season) FROM matches WHERE ${SPILT}) AS seasons,
              -- Bare motstandere med spilte kamper, som lista på /motstandere.
              (SELECT count(DISTINCT opponent_club_id) FROM matches WHERE ${SPILT}) AS opponents,
              (SELECT min(date) FROM matches WHERE ${SPILT}) AS first,
              (SELECT max(date) FROM matches WHERE ${SPILT}) AS last,
              (SELECT count(*) FROM matches WHERE ${SPILT}) AS played,
              (SELECT coalesce(sum(aafk_score), 0) FROM matches WHERE ${SPILT}) AS goalsFor,
              (SELECT count(*) FROM matches WHERE status = 'scheduled') AS upcoming
       FROM matches`,
    );
    const fallback = { matches: 0, played: 0, goalsFor: 0, upcoming: 0, otherStatus: 0, seasons: 0, opponents: 0, first: null, last: null };
    if (!totals) return { recent: recent.map(mapMatch), totals: fallback };
    return {
      recent: recent.map(mapMatch),
      totals: {
        ...totals,
        otherStatus: Math.max(0, totals.matches - totals.played - totals.upcoming),
      },
    };
  } finally {
    db.close();
  }
}

/**
 * Konkurranse-ID-ene som faktisk finnes i arkivet.
 *
 * Brukes av bidragspromptene, som tidligere hadde lista skrevet av for hånd og
 * derfor manglet «tredjedivisjon» fra det øyeblikket RSSSF-innhøstingen la den
 * inn. En bidragsyter som fulgte prompten fikk laget en fil valideringen avviste.
 */
export function loadCompetitionIds(): string[] {
  const db = open();
  try {
    return all<{ id: string }>(db, `SELECT id FROM core_competitions ORDER BY id`).map((row) => row.id);
  } finally {
    db.close();
  }
}

export function loadCoverage(): ArchiveCoverage {
  const db = open();
  try {
    const base = one<{ matches: number; seasons: number; first: number | null; last: number | null }>(
      db,
      `SELECT count(*) AS matches, count(DISTINCT season) AS seasons,
              min(season) AS first, max(season) AS last
       FROM matches WHERE ${SPILT}`,
    );
    const upcoming = one<{ n: number }>(db, `SELECT count(*) AS n FROM matches WHERE status = 'scheduled'`);
    const byCompetition = all<{ competition: string; type: string; matches: number }>(
      db,
      `SELECT competition, competition_type AS type, count(*) AS matches
       FROM matches WHERE ${SPILT} GROUP BY competition, competition_type ORDER BY matches DESC`,
    );
    // Hendelser ligger i sitt eget view, én rad per hendelse — derfor DISTINCT.
    const withEvents = one<{ n: number }>(db, `SELECT count(DISTINCT match_id) AS n FROM match_events`);
    const withAttendance = one<{ n: number }>(db, `SELECT count(*) AS n FROM matches WHERE ${SPILT} AND attendance IS NOT NULL`);
    const withReport = one<{ n: number }>(db, `SELECT count(*) AS n FROM matches WHERE ${SPILT} AND report_summary IS NOT NULL`);

    return {
      matches: base?.matches ?? 0,
      upcoming: upcoming?.n ?? 0,
      seasons: base?.seasons ?? 0,
      firstSeason: base?.first ?? null,
      lastSeason: base?.last ?? null,
      byCompetition,
      withEvents: withEvents?.n ?? 0,
      withAttendance: withAttendance?.n ?? 0,
      withReport: withReport?.n ?? 0,
    };
  } finally {
    db.close();
  }
}

/**
 * Ett år, med den konkurransen som bærer sesongen og resten ved siden av.
 *
 * Et år er ikke lenger én konkurranse. Serien er sesongen i vanlig forstand — det
 * er den tabellen og plasseringen hører til — mens cup og treningskamper er noe
 * som skjer i tillegg. Grensesnittet må vise begge uten å blande dem, og uten å
 * la et cupexit på én kamp se ut som en hel sesong.
 */
/**
 * Ett svar for hele sesongåret, fra `season_coverage`.
 *
 * `SeasonSummary.coverage` gjelder én konkurranse. «Komplett» på serieraden
 * betyr at serien er hel, ikke at året er det — 2019 hadde hele serien inne
 * mens cupkvartfinalen mot Viking står som 1–1 uten straffesparkkonkurranse.
 */
export interface SeasonCoverage {
  season: number;
  status: "complete" | "partial" | "in_progress" | "not_started" | "unknown";
  blocker:
    | "none"
    | "season_in_progress"
    | "season_not_started"
    | "no_league_season"
    | "league_incomplete"
    | "cup_unfinished"
    | "european_unfinished";
  leagueCompetitions: number;
  leagueComplete: number;
  cupMatches: number;
  cupClosed: boolean | null;
  europeanMatches: number;
  europeanClosed: boolean | null;
  hasStandings: boolean;
  scheduled: number;
}

interface SeasonCoverageRow {
  season: number;
  status: SeasonCoverage["status"];
  blocker: SeasonCoverage["blocker"];
  league_competitions: number;
  league_complete: number;
  cup_matches: number;
  cup_closed: number | null;
  european_matches: number;
  european_closed: number | null;
  has_standings: number;
  scheduled: number;
}

function mapSeasonCoverage(row: SeasonCoverageRow): SeasonCoverage {
  return {
    season: row.season,
    status: row.status,
    blocker: row.blocker,
    leagueCompetitions: row.league_competitions,
    leagueComplete: row.league_complete,
    cupMatches: row.cup_matches,
    cupClosed: row.cup_closed === null ? null : row.cup_closed === 1,
    europeanMatches: row.european_matches,
    europeanClosed: row.european_closed === null ? null : row.european_closed === 1,
    hasStandings: row.has_standings === 1,
    scheduled: row.scheduled,
  };
}

export function loadSeasonCoverage(year: number): SeasonCoverage | null {
  const db = open();
  try {
    const row = one<SeasonCoverageRow>(db, "SELECT * FROM season_coverage WHERE season = ?", year);
    return row ? mapSeasonCoverage(row) : null;
  } finally {
    db.close();
  }
}

export interface SeasonYear {
  year: number;
  /** Serien når den finnes, ellers den konkurransen med flest kamper. */
  primary: SeasonSummary | null;
  /** Øvrige konkurranser samme år, flest kamper først. */
  others: SeasonSummary[];
  totalMatches: number;
  /** Kildedokumenterte resultater som ennå mangler dato eller hjemme/borte. */
  documentedResults: number;
  /** Året sett under ett: serie, cup og europacup. Null for år uten kamper. */
  coverage: SeasonCoverage | null;
}

// Turneringene er ført som friendly fordi de ikke er nasjonale, men de har egne runder og
// finaler og skal ikke drukne blant de løse privatkampene samme år.
const regionalTournaments = new Set([
  "paivas-pokal",
  "more-distriktslagspokal",
  "sunnmorscupen",
  "sommercupen",
  "langevag-jubileumsturnering",
  "vikingkameratenes-jubileumsturnering",
  "traeff-jubileumsturnering",
  "stranda-jubileumsturnering",
  "sykkylven-jubileumsturnering",
  "volda-jubileumsturnering",
]);

function competitionPriority(s: SeasonSummary): number {
  if (s.competitionType === "league") return 0;
  if (s.competitionType === "national_cup") return 10;
  if (s.competitionType === "european") return 20;
  if (s.competitionType === "playoff") return 30;
  if (regionalTournaments.has(s.competitionId)) return 40;
  if (s.competitionType === "friendly") return 50;
  return 45;
}

/** Serien først, nasjonal cup, regionale turneringer og historiske pokaler før ordinære privatkamper. */
export function seasonRank(a: SeasonSummary, b: SeasonSummary): number {
  return competitionPriority(a) - competitionPriority(b) || b.played - a.played;
}

export function loadSeasons(): SeasonSummary[] {
  const db = open();
  try {
    return all<SeasonRow>(db, "SELECT * FROM seasons ORDER BY season DESC").map(mapSeason);
  } finally {
    db.close();
  }
}

export function loadSeasonYears(): SeasonYear[] {
  const byYear = new Map<number, SeasonSummary[]>();
  for (const row of loadSeasons()) {
    const list = byYear.get(row.season);
    if (list) list.push(row);
    else byYear.set(row.season, [row]);
  }

  const db = open();
  let documented: { season: number; results: number }[];
  try {
    documented = all(
      db,
      `SELECT season, COUNT(DISTINCT COALESCE(result_group_id, source_id || ':' || id)) AS results
         FROM source_results
        WHERE match_id IS NULL
          AND (result_group_id IS NULL OR result_group_id NOT IN (
            SELECT DISTINCT result_group_id
              FROM source_results
             WHERE match_id IS NOT NULL AND result_group_id IS NOT NULL
          ))
        GROUP BY season`,
    );
  } finally {
    db.close();
  }
  for (const row of documented) if (!byYear.has(row.season)) byYear.set(row.season, []);
  const documentedByYear = new Map(documented.map((row) => [row.season, row.results]));

  const coverageDb = open();
  let seasonCoverage: Map<number, SeasonCoverage>;
  try {
    seasonCoverage = new Map(
      all<SeasonCoverageRow>(coverageDb, "SELECT * FROM season_coverage")
        .map((row) => [row.season, mapSeasonCoverage(row)]),
    );
  } finally {
    coverageDb.close();
  }

  return [...byYear.entries()]
    .map(([year, rows]) => {
      const sorted = [...rows].sort(seasonRank);
      return {
        year,
        primary: sorted[0] ?? null,
        others: sorted.slice(1),
        totalMatches: rows.reduce((sum, r) => sum + r.played, 0),
        documentedResults: documentedByYear.get(year) ?? 0,
        coverage: seasonCoverage.get(year) ?? null,
      };
    })
    .sort((a, b) => b.year - a.year);
}

export function loadSeason(
  year: number,
): { summaries: SeasonSummary[]; matches: ArchiveMatch[]; sourceResults: SourceResult[] } | undefined {
  const db = open();
  try {
    const rows = all<SeasonRow>(db, "SELECT * FROM seasons WHERE season = ?", year);
    const matches = all<MatchRow>(db, `SELECT ${matchColumns} FROM matches WHERE season = ? ORDER BY date`, year);
    const sourceResults = all<SourceResultRow>(
      db,
      `SELECT *
         FROM source_results
        WHERE season = ?
          AND match_id IS NULL
          AND (result_group_id IS NULL OR result_group_id NOT IN (
            SELECT DISTINCT result_group_id
              FROM source_results
             WHERE season = ? AND match_id IS NOT NULL AND result_group_id IS NOT NULL
          ))
        ORDER BY source_order`,
      year,
      year,
    );
    if (rows.length === 0 && sourceResults.length === 0) return undefined;
    return { summaries: rows.map(mapSeason).sort(seasonRank), matches: matches.map(mapMatch), sourceResults: sourceResults.map(mapSourceResult) };
  } finally {
    db.close();
  }
}

export function loadCompetitionTitles(): Map<string, string> {
  const db = open();
  try {
    const rows = all<{ id: string; name: string }>(db, "SELECT id, name FROM core_competitions");
    return new Map(rows.map((r) => [r.id, r.name]));
  } finally {
    db.close();
  }
}

/** Ett hull i en sesong: hvilket felt som mangler, og på hvor mange kamper. */
export interface SeasonGap {
  field: string;
  matches: number;
}

export interface SeasonGaps {
  /** Spilte kamper året har. Nevneren i «2 av 26». */
  played: number;
  /** Kamper arkivet mangler helt, når sluttabellen eller sesongfila sier omfanget. */
  missingMatches: number;
  /** Feltene som mangler oftest, flest kamper først. */
  gaps: SeasonGap[];
}

/**
 * Hva som konkret mangler i én sesong.
 *
 * Dekningsmerket sier «delvis» eller «komplett», og det er sant, men det er ikke
 * handlingsrettet: en leser som sitter på et gammelt programblad har ingen måte å
 * se om nettopp det arkivet mangler er noe hen kan fylle. Tallene her kommer fra
 * `missing_fields`, den samme lista `completeness` regner på, så «mangler
 * lagoppstilling for 18 kamper» betyr nøyaktig det samme her som der.
 *
 * Kamper som ikke er spilt holdes utenfor. En kamp på terminlista mangler ikke
 * resultat, den har ikke fått et ennå.
 */
export function loadSeasonGaps(year: number): SeasonGaps {
  const db = open();
  try {
    const played = one<{ n: number }>(
      db,
      `SELECT count(*) AS n FROM matches WHERE season = ? AND ${SPILT}`,
      year,
    )?.n ?? 0;

    const gaps = all<SeasonGap>(
      db,
      `SELECT field.value AS field, count(*) AS matches
         FROM matches m
         JOIN json_each(m.missing_fields) field
        WHERE m.season = ? AND m.${SPILT}
        GROUP BY field.value
        ORDER BY matches DESC, field`,
      year,
    );

    // Hele kamper som mangler, ikke bare felt i dem. Bare der noen kilde faktisk
    // sier hvor mange kamper sesongen hadde — ellers er «mangler 4 kamper» gjetting.
    const missingMatches = all<{ expected: number | null; played: number }>(
      db,
      `SELECT expected_matches AS expected, played
         FROM seasons
        WHERE season = ? AND competition_type = 'league' AND scheduled = 0`,
      year,
    ).reduce((sum, row) => sum + Math.max(0, (row.expected ?? row.played) - row.played), 0);

    return { played, missingMatches, gaps };
  } finally {
    db.close();
  }
}

/** Hvor mye som står på kampene i én konkurranse, ett år. */
export interface SeasonDetailLevel {
  /** Spilte kamper i konkurransen. */
  played: number;
  /** Felt fra `missing_fields` som mangler på hver eneste av dem, flest kamper først. */
  missingOnAll: string[];
}

/**
 * Hva dekningsmerket ikke måler.
 *
 * «Komplett» teller kamper: hver runde fra første til siste, like mange som
 * sluttabellen sier. Alle de 22 kampene i 1982 er likevel uten lagoppstilling,
 * dommer og tilskuertall — sesongen er en komplett resultatliste og et tynt
 * sesongarkiv på samme tid. Merket kan ikke si begge deler, så det andre tallet
 * hentes her og skrives ut ved siden av.
 *
 * Bare felt som mangler på *alle* kampene tas med. Et felt som mangler på noen av
 * dem er et hull `SeasonGaps` allerede lister opp, med veien videre for den som
 * vil fylle det; her er poenget hva merket over ikke har sett på i det hele tatt.
 */
export function loadSeasonDetailLevel(year: number, competitionId: string): SeasonDetailLevel {
  const db = open();
  try {
    const played = one<{ n: number }>(
      db,
      `SELECT count(*) AS n FROM core_matches
        WHERE season = ? AND competition_id = ? AND ${PLAYED_SQL}`,
      year,
      competitionId,
    )?.n ?? 0;
    if (played === 0) return { played, missingOnAll: [] };

    const missingOnAll = all<{ field: string }>(
      db,
      `SELECT field.value AS field, count(*) AS matches
         FROM core_matches m
         JOIN json_each(m.missing_fields) field
        WHERE m.season = ? AND m.competition_id = ? AND m.${PLAYED_SQL}
        GROUP BY field.value
       HAVING matches = ?
        ORDER BY field`,
      year,
      competitionId,
      played,
    ).map((row) => row.field);

    return { played, missingOnAll };
  } finally {
    db.close();
  }
}

/**
 * Året før og året etter, blant de årene arkivet faktisk har.
 *
 * Ikke `year - 1`: arkivet hopper over år, og en lenke til 1953 som ikke finnes
 * er verre enn ingen lenke. Sesongsiden var ellers en blindvei — eneste vei
 * videre var tilbakeknappen.
 */
export function loadNeighbourSeasons(year: number): { previous: number | null; next: number | null } {
  const db = open();
  try {
    const previous = one<{ season: number }>(
      db, "SELECT max(season) AS season FROM seasons WHERE season < ?", year,
    );
    const next = one<{ season: number }>(
      db, "SELECT min(season) AS season FROM seasons WHERE season > ?", year,
    );
    return { previous: previous?.season ?? null, next: next?.season ?? null };
  } finally {
    db.close();
  }
}

/**
 * Alle kamp-URL-er, med datoen for siste kildeinnhenting.
 *
 * Brukes av sitemap og av `generateStaticParams`. Sitemap hadde ingen kampsider
 * i det hele tatt, og det er de eneste sidene som er verdt å finne i et søk:
 * over tusen sider som ingen søkemotor visste fantes.
 */
export interface MatchIndexEntry {
  matchId: string;
  date: string;
  status: string;
  /** Siste gang en kilde ble hentet. NULL for kamper uten kildehenvisning. */
  lastRetrievedAt: string | null;
}

export function loadMatchIndex(): MatchIndexEntry[] {
  const db = open();
  try {
    return all<{ match_id: string; date: string; status: string; last_retrieved_at: string | null }>(
      db,
      `SELECT match_id, date, status, last_retrieved_at FROM matches ORDER BY date DESC`,
    ).map((row) => ({
      matchId: row.match_id,
      date: row.date,
      status: row.status,
      lastRetrievedAt: row.last_retrieved_at,
    }));
  } finally {
    db.close();
  }
}

export function loadOpponents(): OpponentSummary[] {
  const db = open();
  try {
    return all<OpponentRow>(db, "SELECT * FROM opponents ORDER BY opponent COLLATE NOCASE").map(mapOpponent);
  } finally {
    db.close();
  }
}

export function loadOpponentIds(): Set<string> {
  const db = open();
  try {
    const rows = all<{ opponent_club_id: string }>(db, "SELECT opponent_club_id FROM opponents");
    return new Set(rows.map((r) => r.opponent_club_id));
  } finally {
    db.close();
  }
}

export interface OpponentClubMeta {
  shortName: string | null;
  nameVariants: string[];
  city: string | null;
  founded: number | null;
}

/** Innbyrdes regnskap for én konkurransetype. Summen over typene er hele oppgjøret. */
export interface OpponentRecordByType {
  competitionType: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

export function loadOpponent(id: string): {
  summary: OpponentSummary;
  matches: ArchiveMatch[];
  club?: OpponentClubMeta;
  byType: OpponentRecordByType[];
} | undefined {
  const db = open();
  try {
    const summary = one<OpponentRow>(db, "SELECT * FROM opponents WHERE opponent_club_id = ?", id);
    if (!summary) return undefined;
    const matches = all<MatchRow>(db, `SELECT ${matchColumns} FROM matches WHERE opponent_club_id = ? ORDER BY date DESC`, id);
    // Samme utvalg som `opponents`-visningen (spilte og tildelte kamper), bare
    // delt opp. Treningskamper teller med i totalen, og uten denne delingen var
    // det ikke mulig å se hvordan det faktisk har gått når det har gjeldt.
    const byType = all<{
      competition_type: string; played: number; wins: number; draws: number;
      losses: number; goals_for: number; goals_against: number;
    }>(
      db,
      `SELECT competition_type, count(*) AS played,
              sum(CASE WHEN result = 'S' THEN 1 ELSE 0 END) AS wins,
              sum(CASE WHEN result = 'U' THEN 1 ELSE 0 END) AS draws,
              sum(CASE WHEN result = 'T' THEN 1 ELSE 0 END) AS losses,
              coalesce(sum(aafk_score), 0) AS goals_for,
              coalesce(sum(opponent_score), 0) AS goals_against
         FROM matches
        WHERE opponent_club_id = ? AND ${SPILT}
        GROUP BY competition_type`,
      id,
    ).map((row) => ({
      competitionType: row.competition_type,
      played: row.played,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      goalsFor: row.goals_for,
      goalsAgainst: row.goals_against,
    }));
    const clubRow = one<{ short_name: string | null; name_variants: string; city: string | null; founded: number | null }>(
      db,
      "SELECT short_name, name_variants, city, founded FROM core_clubs WHERE id = ?",
      id,
    );
    const club: OpponentClubMeta | undefined = clubRow
      ? {
          shortName: clubRow.short_name,
          nameVariants: JSON.parse(clubRow.name_variants || "[]"),
          city: clubRow.city,
          founded: clubRow.founded,
        }
      : undefined;
    return { summary: mapOpponent(summary), matches: matches.map(mapMatch), club, byType };
  } finally {
    db.close();
  }
}

/** Forkortelser og registernavn, se `StandingsRow.displayName`. */
const ABBREVIATION = /^[A-ZÆØÅ]{2,5}$|^[A-ZÆØÅ]\.\s?\S/;
const REGISTER_NAME = /\s-\s|\(|\bMEN\b|\s\d+$/;

function standingsName(team: string, clubId: string | null, name: string | null, shortName: string | null): string {
  if (clubId === "aalesunds-fk") return "AaFK";
  if (!name) return team;
  if (!ABBREVIATION.test(team.trim()) && !REGISTER_NAME.test(team)) return team;
  // Kortnavnet er bare brukbart når det ikke selv er en forkortelse:
  // «Molde» er et navn, «KFK» er det ikke.
  return shortName && !ABBREVIATION.test(shortName) ? shortName : name;
}

export interface StandingsRow {
  position: number;
  /** Lagnavnet slik kilden skrev det. */
  team: string;
  /**
   * Navnet tabellen viser. Som regel kildens eget, men ikke når kilden skrev
   * et registernavn («Strømmen IF - MEN 1», «Hødd (Gjennopprettet)») eller en
   * forkortelse («CFK», «N.Gossen»). Da står klubbens navn, og kildens form
   * ligger i `team` til tittelattributtet.
   */
  displayName: string;
  clubId: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  outcome: string;
  note: string | null;
  url: string | null;
}

export interface ProgressionPoint {
  round: number;
  position: number;
  points: number;
  played: number;
  goalDifference: number;
}

/**
 * Sluttabellen og plasseringskurven for én sesong.
 *
 * De to har ulik status og holdes derfor fra hverandre: tabellen er hentet fra
 * kilden, kurven er regnet ut av oss. Mangler kurven, er det fordi utregningen
 * ikke lot seg forene med tabellen — se `standings.ts` i skjemapakka.
 */
export function loadStandings(competitionId: string, season: number): {
  table: StandingsRow[];
  progression: ProgressionPoint[];
} {
  const db = open();
  try {
    const table = all<{
      position: number; team: string; club_id: string | null;
      played: number; wins: number; draws: number; losses: number;
      goals_for: number; goals_against: number; goal_difference: number;
      points: number; outcome: string; note: string | null; url: string | null;
      club_name: string | null; club_short_name: string | null;
    }>(
      db,
      `SELECT s.position, s.team, s.club_id, s.played, s.wins, s.draws, s.losses, s.goals_for,
              s.goals_against, s.goal_difference, s.points, s.outcome, s.note, s.url,
              c.name AS club_name, c.short_name AS club_short_name
         FROM standings s LEFT JOIN core_clubs c ON c.id = s.club_id
        WHERE s.competition_id = ? AND s.season = ? ORDER BY s.position`,
      competitionId, season,
    );
    const progression = all<ProgressionPoint>(
      db,
      `SELECT round, position, points, played, goal_difference AS goalDifference
         FROM standings_progression WHERE competition_id = ? AND season = ? ORDER BY round`,
      competitionId, season,
    );
    return {
      table: table.map((row) => ({
        position: row.position,
        team: row.team,
        displayName: standingsName(row.team, row.club_id, row.club_name, row.club_short_name),
        clubId: row.club_id,
        played: row.played,
        wins: row.wins,
        draws: row.draws,
        losses: row.losses,
        goalsFor: row.goals_for,
        goalsAgainst: row.goals_against,
        goalDifference: row.goal_difference,
        points: row.points,
        outcome: row.outcome,
        note: row.note,
        url: row.url,
      })),
      progression,
    };
  } finally {
    db.close();
  }
}

export interface SquadPlayer {
  personKey: string;
  personId: string | null;
  name: string;
  /** Fra personregisteret. Null når personen ikke har en fil der. */
  number: number | null;
  position: string | null;
  nationality: string | null;
  wikidata: string | null;
  appearances: number;
  starts: number;
  goals: number;
  firstMatch: string;
  lastMatch: string;
  /** Spilte ikke for klubben sesongen før. Se `loadSquad`. */
  isNew: boolean;
  /**
   * Klubben spilleren ble hentet fra, når en kilde faktisk sier det.
   *
   * Null er det vanlige, og betyr bare at ingen overgang er ført inn. «Ny»
   * står da uendret, med det forbeholdet den alltid har hatt.
   */
  arrivedFrom: string | null;
  /** Personsiden: personfila, eller den utledede siden når fila mangler. */
  url: string | null;
  /**
   * Kamper spilt i sesongen, talt som på spillersiden (spillerindeksen):
   * startet eller kom inn. `appearances` er kamptropper, benken medregnet.
   */
  played: number;
}

/**
 * Adressen til en AaFK-spiller kjent fra oppstillingene.
 *
 * Alle slike spillere har en side: personfila når navnet er koblet til en, og
 * ellers den utledede siden på `slugify(person_key)` (se `derived-players.ts`).
 * Stallen og kampsiden viste likevel navnene som ren tekst, så det fantes ingen
 * vei fra en kamp til spilleren. Kolliderer den utledede adressen med en
 * personfil, er det fila som eier adressen — da lenkes det ikke, heller enn å
 * lenke til feil person.
 */
function playerUrl(personId: string | null, personKey: string, personIds: Set<string>): string | null {
  // En person_id som ikke er publisert i `people`, har ingen side — og heller
  // ingen utledet side, siden navnet regnes som koblet.
  if (personId) return personIds.has(personId) ? `/personer/${personId}` : null;
  const derived = slugify(personKey);
  return derived === "" || personIds.has(derived) ? null : `/personer/${derived}`;
}

/** De publiserte personene, som er dem `/personer/[id]` bygger sider for. */
function loadPersonIds(db: Db): Set<string> {
  return new Set(all<{ id: string }>(db, "SELECT id FROM people").map((row) => row.id));
}

/**
 * AaFK-spillerne i én kamp, fra navn slik kilden skrev det til personsiden.
 *
 * Bare AaFKs egen oppstilling er med. Et navneoppslag på motstanderlaget ville
 * truffet en AaFK-spiller med samme navn, og det er verre enn ingen lenke.
 * person_id er avgjort per sesong i byggesteget, det samme som `squad`-viewet
 * leser, så lenken peker dit stallen og personregisteret allerede har plassert
 * spilleren — også når to navnebrødre i hver sin epoke deler navnet.
 */
export function loadMatchPlayerLinks(matchId: string): Map<string, string> {
  const db = open();
  try {
    const personIds = loadPersonIds(db);
    const rows = all<{ name: string; person_key: string; person_id: string | null }>(
      db,
      `SELECT DISTINCT a.name, a.person_key, a.person_id
         FROM core_appearances a
        WHERE a.match_id = ?`,
      matchId,
    );
    const links = new Map<string, string>();
    for (const row of rows) {
      const url = playerUrl(row.person_id, row.person_key, personIds);
      if (url) links.set(row.name, url);
    }
    return links;
  } finally {
    db.close();
  }
}

export interface CoachSpell {
  name: string;
  /** Personsiden, når treneren er koblet til en person. */
  personId: string | null;
  fromDate: string;
  toDate: string;
  fromSeason: number;
  toSeason: number;
  matches: number;
}

/**
 * Stallen for én sesong, med hvem som var ny.
 *
 * «Ny» betyr at spilleren ikke var med sesongen før, ikke at han ble kjøpt. En
 * spiller som var skadet hele fjoråret ser like ny ut som en nysignering, og
 * arkivet vet ikke forskjellen. Derfor står det «ny i stallen» og ikke «hentet».
 *
 * Den motsatte veien er utelatt med vilje. «Sluttet» ville vært en påstand om
 * hva som skjedde med spilleren, og alt vi vet er at han ikke står i en
 * oppstilling året etter.
 */
export function loadSquad(season: number): SquadPlayer[] {
  const db = open();
  try {
    const rows = all<{
      person_key: string; person_id: string | null; name: string;
      appearances: number; starts: number;
      goals: number; first_match: string; last_match: string;
      number: number | null; position: string | null;
      nationality: string | null; wikidata: string | null;
    }>(
      db,
      `SELECT person_key, person_id, name, appearances, starts, goals, first_match, last_match,
              number, position, nationality, wikidata
         FROM squad WHERE season = ? ORDER BY appearances DESC, name COLLATE NOCASE`,
      season,
    );
    // Klubben en nykommer kom fra, der en kilde sier det. Slås opp på person_id
    // og ikke på navn: overgangen tilhører personfila, og et navneoppslag ville
    // koblet to spillere med samme normaliserte navn til samme overgang.
    const arrivals = new Map(
      all<{ person_id: string; club: string | null }>(
        db,
        "SELECT person_id, club FROM transfers WHERE season = ? AND direction = 'in'",
        season,
      ).map((row) => [row.person_id, row.club]),
    );
    // Fjoråret hentes bare når vi faktisk har det. Oppstillingene starter i
    // 2010, og uten denne sjekken ville hele stallen i 2010 stått som ny.
    const previous = one<{ n: number }>(
      db, "SELECT count(*) AS n FROM squad WHERE season = ?", season - 1,
    );
    const previousRows = previous && previous.n > 0
      ? all<{ person_key: string; person_id: string | null }>(
          db, "SELECT person_key, person_id FROM squad WHERE season = ?", season - 1,
        )
      : [];
    const before = new Set(previousRows.flatMap((row) => [row.person_key, row.person_id ?? ""]));
    const knowPrevious = (previous?.n ?? 0) > 0;
    const personIds = loadPersonIds(db);

    // Samme person kan stå med flere skrivemåter i lagoppstillingene
    // («Izatullah Ahmadzi», «Izantullah Ahmadzai»). Viewet grupperer på
    // skrivemåten, så når personfila knytter dem sammen, slås radene sammen her.
    // Rekkefølgen fra spørringen gjør at skrivemåten med flest kamper vinner.
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const key = row.person_id ?? `navn:${row.person_key}`;
      groups.set(key, [...(groups.get(key) ?? []), row]);
    }

    // Kamper spilt i sesongen fra spillerindeksen, samme nøkkel som der:
    // personfila når den finnes, ellers skrivemåten.
    const playedThisSeason = new Map(getPlayerIndex().flatMap((entry) => {
      const value = entry.perSeason.find((entry) => entry.season === season)?.played;
      return value === undefined ? [] : [[entry.personId ?? `navn:${entry.personKey}`, value] as const];
    }));

    return [...groups.values()].map((group) => {
      const row = group[0]!;
      const sum = (pick: (entry: typeof row) => number) => group.reduce((total, entry) => total + pick(entry), 0);
      return {
        personKey: row.person_key,
        personId: row.person_id,
        name: row.name,
        appearances: sum((entry) => entry.appearances),
        starts: sum((entry) => entry.starts),
        goals: sum((entry) => entry.goals),
        number: row.number,
        position: row.position,
        nationality: row.nationality,
        wikidata: row.wikidata,
        firstMatch: group.map((entry) => entry.first_match).sort()[0]!,
        lastMatch: group.map((entry) => entry.last_match).sort().at(-1)!,
        isNew: knowPrevious && !group.some((entry) => before.has(entry.person_key) || (entry.person_id !== null && before.has(entry.person_id))),
        arrivedFrom: row.person_id === null ? null : arrivals.get(row.person_id) ?? null,
        url: playerUrl(row.person_id, row.person_key, personIds),
        played: playedThisSeason.get(row.person_id ?? `navn:${row.person_key}`) ?? 0,
      };
    }).sort((a, b) => b.played - a.played || b.appearances - a.appearances || a.name.localeCompare(b.name, "nb"));
  } finally {
    db.close();
  }
}

export interface SeasonTransfer {
  personId: string;
  name: string;
  direction: "in" | "out";
  kind: string;
  date: string;
  club: string | null;
  /** Satt bare når klubben finnes i arkivet, altså når AaFK har møtt den. */
  clubId: string | null;
}

/**
 * Overgangene som er kildeført for én sesong.
 *
 * Aldri fullstendig, og skal ikke leses som en fasit over hvem som kom og gikk.
 * Et år uten rader betyr at ingen kilde er ført inn ennå — arkivet har
 * overganger fra medlemsbladene i 1950 og ingen fra 1951.
 */
export function loadTransfers(season: number): SeasonTransfer[] {
  const db = open();
  try {
    return all<{
      person_id: string; name: string; direction: "in" | "out";
      kind: string; date: string; club: string | null; club_id: string | null;
    }>(
      db,
      `SELECT person_id, name, direction, kind, date, club, club_id
         FROM transfers WHERE season = ?
        ORDER BY date, name COLLATE NOCASE`,
      season,
    ).map((row) => ({
      personId: row.person_id,
      name: row.name,
      direction: row.direction,
      kind: row.kind,
      date: row.date,
      club: row.club,
      clubId: row.club_id,
    }));
  } finally {
    db.close();
  }
}

/**
 * Trenerperioder oppgitt av en kilde, for årene kampdataene ikke rekker.
 *
 * Holdt atskilt fra de utledede med vilje. Disse har bare årstall og mangler
 * vikarene; de utledede har eksakte datoer og har med hver eneste en, men bare
 * fra 2010.
 */
export function loadDeclaredCoaches(season: number): { name: string; personId: string | null; fromSeason: number; toSeason: number | null }[] {
  const db = open();
  try {
    return all<{ name: string; person_id: string | null; from_season: number; to_season: number | null }>(
      db,
      `SELECT name, person_id, from_season, to_season FROM declared_coach_spells
        WHERE from_season <= ? AND (to_season IS NULL OR to_season >= ?)
        ORDER BY from_season`,
      season, season,
    ).map((row) => ({ name: row.name, personId: row.person_id, fromSeason: row.from_season, toSeason: row.to_season }));
  } finally {
    db.close();
  }
}

/** Trenerne som hadde laget i løpet av sesongen, i rekkefølge. */
export function loadSeasonCoaches(season: number): CoachSpell[] {
  const db = open();
  try {
    return all<{
      name: string; person_id: string | null; from_date: string; to_date: string;
      from_season: number; to_season: number; matches: number;
    }>(
      db,
      `SELECT name, person_id, from_date, to_date, from_season, to_season, matches
         FROM coach_spells WHERE from_season <= ? AND to_season >= ? ORDER BY from_date`,
      season, season,
    ).map((row) => ({
      name: row.name,
      personId: row.person_id,
      fromDate: row.from_date,
      toDate: row.to_date,
      fromSeason: row.from_season,
      toSeason: row.to_season,
      matches: row.matches,
    }));
  } finally {
    db.close();
  }
}

export interface ArchiveContribution {
  id: string;
  scope: "match" | "season" | "person";
  targetId: string;
  category: "memory" | "context" | "trivia" | "event_detail";
  text: string;
  contributor: string | null;
  submittedAt: string;
  verification: "unverified" | "corroborated" | "verified";
  sourceUrl: string | null;
}

/** Henter bidrag for en kamp, sesong eller person. */
export function loadContributions(targetId: string, scope: ArchiveContribution["scope"]): ArchiveContribution[] {
  const db = open();
  try {
    return all<{
      id: string; scope: string; target_id: string; category: string;
      text: string; contributor: string | null; submitted_at: string;
      verification: string; source_url: string | null;
    }>(
      db,
      `SELECT id, scope, target_id, category, text, contributor, submitted_at, verification, source_url
         FROM contributions WHERE target_id = ? AND scope = ? ORDER BY submitted_at DESC`,
      targetId, scope,
    ).map((row) => ({
      id: row.id,
      scope: row.scope as ArchiveContribution["scope"],
      targetId: row.target_id,
      category: row.category as ArchiveContribution["category"],
      text: row.text,
      contributor: row.contributor,
      submittedAt: row.submitted_at,
      verification: row.verification as ArchiveContribution["verification"],
      sourceUrl: row.source_url,
    }));
  } finally {
    db.close();
  }
}
