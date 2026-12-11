import { PLAYED_SQL, all, one, open, type Db } from "@aafkstats/db";
import { slugify } from "@aafkstats/schema";

/**
 * Klubbens rekorder, regnet ut av arkivet.
 *
 * ## Hvorfor hver rekord har et omfang
 *
 * En rekord er bare så god som dataene den er regnet over. «Lengste
 * ubeseirede rekke» betyr noe fordi alle seriesesongene fra 1950 er komplette;
 * «flest kamper» betyr noe annet, fordi lagoppstillingene i praksis først finnes
 * fra 1980. Hver rekord bærer derfor et omfang som sier hvilke kamper og år den
 * er regnet over, og nettsiden viser det ved siden av tallet. Et tall uten
 * omfang ville påstått mer enn arkivet vet.
 *
 * ## Tellende kamper
 *
 * Treningskamper holdes utenfor rekordene. En 15–0 mot Vigra i en
 * treningskamp er et resultat, men ikke klubbens største seier i den
 * betydningen en leser legger i ordet. De kildedokumenterte resultatene uten
 * kampkobling (`source_results`) er heller ikke med, av samme grunn som i resten
 * av arkivet: de er ikke identifiserte kamper.
 */

/** Konkurransetypene som teller i rekordene. */
export const RECORD_COMPETITION_TYPES = ["league", "national_cup", "european", "playoff"] as const;
const COUNTING_SQL = `competition_type IN (${RECORD_COMPETITION_TYPES.map((t) => `'${t}'`).join(", ")})`;

export interface RecordMatch {
  matchId: string;
  date: string;
  season: number;
  opponent: string;
  isHome: boolean;
  aafkScore: number;
  opponentScore: number;
  competition: string;
  url: string;
}

export interface Streak {
  kind: "unbeaten" | "wins" | "winless" | "losses";
  length: number;
  from: RecordMatch;
  to: RecordMatch;
  /** Rekka pågår fortsatt: siste spilte seriekamp er med i den. */
  ongoing: boolean;
}

export interface SeasonRecord {
  season: number;
  competition: string;
  /** Mål totalt i sesongen. */
  value: number;
  /** Snitt per kamp, som er det sesongene rangeres på. */
  perMatch: number;
  played: number;
  url: string;
}

export interface PlayerRef {
  name: string;
  /** Personside når den finnes: personfil eller utledet spiller. */
  url: string | null;
}

export interface PlayerTotal extends PlayerRef {
  value: number;
  firstSeason: number;
  lastSeason: number;
}

export interface PlayerSeason extends PlayerRef {
  season: number;
  value: number;
}

export interface PlayerMatch extends PlayerRef {
  value: number;
  match: RecordMatch;
}

/** Hvilke kamper og år et tall er regnet over. */
export interface Scope {
  label: string;
  fromSeason: number;
  toSeason: number;
}

export interface Records {
  biggestWins: RecordMatch[];
  biggestLeagueWins: RecordMatch[];
  biggestDefeats: RecordMatch[];
  /** Største seier i en treningskamp, nevnt for fullstendighetens skyld. */
  biggestFriendlyWin: RecordMatch | null;
  matchScope: Scope;

  streaks: Streak[];
  streakScope: Scope;

  mostLeagueGoalsSeason: SeasonRecord[];
  fewestLeagueConcededSeason: SeasonRecord[];
  seasonScope: Scope;

  attendanceHome: RecordMatch & { attendance: number; venue: string | null } | null;
  attendanceAny: RecordMatch & { attendance: number; venue: string | null } | null;
  attendanceScope: Scope;

  topScorers: PlayerTotal[];
  topScorersSeason: PlayerSeason[];
  mostGoalsPlayerMatch: PlayerMatch[];
  scorerScope: Scope & { namedGoals: number; unnamedGoals: number };

  mostAppearances: PlayerTotal[];
  appearanceScope: Scope;
}

interface MatchRow {
  match_id: string;
  date: string;
  season: number;
  opponent: string;
  is_home: number;
  aafk_score: number;
  opponent_score: number;
  competition: string;
  url: string;
}

const MATCH_COLUMNS = "match_id, date, season, opponent, is_home, aafk_score, opponent_score, competition, url";

function toMatch(row: MatchRow): RecordMatch {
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
  };
}

/** Hvor mange plasser en toppliste viser. Like verdier på siste plass tas med. */
const TOP = 10;

/**
 * Topp-N uten at like verdier avgjøres av tilfeldig rekkefølge.
 *
 * Deler flere plassen på kanten, tas de med så lenge lista ikke vokser mer enn
 * to plasser. Ellers kuttes hele gruppen, og lista blir heller kortere: fem
 * kamper som endte 8–0 er ikke en rangering, og å vise én av dem ville vært
 * et valg arkivet ikke har grunnlag for. Ikke-like verdier etter gruppen fylles
 * heller ikke på, for da ville en dårligere verdi stått foran de kuttede.
 */
export function topWithTies<T>(rows: T[], value: (row: T) => number, size: number): T[] {
  if (rows.length <= size) return rows;
  const cut = value(rows[size - 1]!);
  const withTies = rows.filter((row, index) => index < size || value(row) === cut);
  if (withTies.length <= size + 2) return withTies;
  // Ingen påfylling fra neste verdi: den ville hoppet over kampene i gruppen.
  return rows.slice(0, size).filter((row) => value(row) !== cut);
}

/**
 * Personsida en spiller lenkes til. En personfil har egen side; en spiller
 * som bare er kjent fra lagoppstillingene har en utledet side under
 * slugify(person_key). En målscorer som verken har fil eller står i en
 * oppstilling, har ingen side ennå.
 */
export function playerUrls(db: Db): (personId: string | null, personKey: string) => string | null {
  const people = new Set(all<{ id: string }>(db, "SELECT id FROM people").map((r) => r.id));
  const derived = new Set(
    all<{ person_key: string }>(db, "SELECT DISTINCT person_key FROM squad WHERE person_id IS NULL").map((r) => r.person_key),
  );
  return (personId, personKey) => {
    if (personId !== null && people.has(personId)) return `/personer/${personId}`;
    if (personId === null && derived.has(personKey)) {
      const slug = slugify(personKey);
      return slug === "" || people.has(slug) ? null : `/personer/${slug}`;
    }
    return null;
  };
}

function rankBy(rows: MatchRow[], key: (row: MatchRow) => number, size: number): RecordMatch[] {
  return topWithTies(rows, key, size).map(toMatch);
}

/**
 * Første sesong der dekningen holder seg: hver sesong fra og med denne har
 * minst halvparten av kampene med opplysningen. Én tidlig kamp med oppstilling
 * gjør ikke 1922 til starten på oppstillingsdataene.
 */
export function sustainedFrom(shares: { season: number; share: number }[], threshold = 0.5): number | null {
  let from: number | null = null;
  for (const row of shares) {
    if (row.share >= threshold) from ??= row.season;
    else from = null;
  }
  return from;
}

function seasonsWithGoodLeagueCoverage(db: Db): number[] {
  return all<{ season: number }>(
    db,
    `SELECT season FROM seasons
      WHERE competition_type = 'league' AND coverage IN ('complete', 'in_progress')
      ORDER BY season`,
  ).map((r) => r.season);
}

/**
 * Den lengste sammenhengende perioden med serieår der hver sesong er komplett.
 * Rekker og sesongrekorder regnes bare innenfor den, så et hull i arkivet
 * aldri kan se ut som en rekke.
 */
export function longestCoveredRun(seasons: number[]): Scope | null {
  let best: [number, number] | null = null;
  let start = seasons[0];
  for (let i = 0; i < seasons.length; i++) {
    const season = seasons[i]!;
    const next = seasons[i + 1];
    if (next !== season + 1) {
      if (start !== undefined && (best === null || season - start > best[1] - best[0])) best = [start, season];
      start = next;
    }
  }
  return best === null ? null : { label: "", fromSeason: best[0], toSeason: best[1] };
}

/** Den lengste sammenhengende rekka der vilkåret holder. Første rekke vinner ved likhet. */
export function longestRun<T>(items: T[], holds: (item: T) => boolean): { from: number; to: number } | null {
  let best: { from: number; to: number } | null = null;
  let start: number | null = null;
  items.forEach((item, index) => {
    if (!holds(item)) {
      start = null;
      return;
    }
    start ??= index;
    if (best === null || index - start > best.to - best.from) best = { from: start, to: index };
  });
  return best;
}

function streaks(db: Db, scope: Scope): Streak[] {
  const rows = all<MatchRow & { result: string }>(
    db,
    `SELECT ${MATCH_COLUMNS}, result FROM matches
      WHERE ${PLAYED_SQL} AND competition_type = 'league' AND result IS NOT NULL
        AND season BETWEEN ? AND ?
      ORDER BY date, match_id`,
    scope.fromSeason,
    scope.toSeason,
  );
  const tests: [Streak["kind"], (r: string) => boolean][] = [
    ["unbeaten", (r) => r !== "T"],
    ["wins", (r) => r === "S"],
    ["winless", (r) => r !== "S"],
    ["losses", (r) => r === "T"],
  ];
  const results = rows.map((row) => row.result);
  return tests.map(([kind, holds]) => {
    const found = longestRun(results, holds);
    if (found === null) return null;
    return {
      kind,
      length: found.to - found.from + 1,
      from: toMatch(rows[found.from]!),
      to: toMatch(rows[found.to]!),
      ongoing: found.to === rows.length - 1,
    };
  }).filter((s): s is Streak => s !== null);
}

export function computeRecords(db: Db): Records {
  const counting = all<MatchRow>(
    db,
    `SELECT ${MATCH_COLUMNS} FROM matches WHERE ${PLAYED_SQL} AND aafk_score IS NOT NULL AND ${COUNTING_SQL}`,
  );
  const matchSpan = one<{ f: number; t: number }>(
    db,
    `SELECT min(season) AS f, max(season) AS t FROM matches WHERE ${PLAYED_SQL} AND ${COUNTING_SQL}`,
  )!;
  const leagueIds = new Set(
    all<{ match_id: string }>(db, `SELECT match_id FROM matches WHERE ${PLAYED_SQL} AND competition_type = 'league'`).map((r) => r.match_id),
  );
  const byMargin = (r: MatchRow) => r.aafk_score - r.opponent_score;
  const sortDesc = <T>(rows: T[], ...keys: ((r: T) => number)[]) =>
    [...rows].sort((a, b) => {
      for (const key of keys) {
        const d = key(b) - key(a);
        if (d !== 0) return d;
      }
      return 0;
    });

  const biggestWins = rankBy(sortDesc(counting.filter((r) => byMargin(r) > 0), byMargin, (r) => r.aafk_score), byMargin, 5);
  const biggestLeagueWins = rankBy(
    sortDesc(counting.filter((r) => leagueIds.has(r.match_id) && byMargin(r) > 0), byMargin, (r) => r.aafk_score),
    byMargin,
    5,
  );
  const biggestDefeats = rankBy(
    sortDesc(counting.filter((r) => byMargin(r) < 0), (r) => -byMargin(r), (r) => r.opponent_score),
    (r) => -byMargin(r),
    5,
  );
  const friendly = one<MatchRow>(
    db,
    `SELECT ${MATCH_COLUMNS} FROM matches
      WHERE ${PLAYED_SQL} AND competition_type = 'friendly' AND aafk_score IS NOT NULL
      ORDER BY goal_difference DESC, aafk_score DESC, date LIMIT 1`,
  );

  const covered = longestCoveredRun(seasonsWithGoodLeagueCoverage(db));
  const inProgress = all<{ season: number }>(
    db,
    "SELECT season FROM seasons WHERE competition_type = 'league' AND coverage = 'in_progress'",
  ).map((r) => r.season);
  const streakScope: Scope = covered
    ? {
        ...covered,
        label: `Seriekamper ${covered.fromSeason}–${covered.toSeason}. Alle sesongene i perioden er komplette`
          + (inProgress.includes(covered.toSeason) ? `, og ${covered.toSeason} pågår` : ""),
      }
    : { label: "Ingen sammenhengende komplette serieår", fromSeason: 0, toSeason: 0 };

  const seasonRows = covered
    ? all<{ season: number; competition: string; goals_for: number; goals_against: number; played: number }>(
        db,
        `SELECT season, competition, goals_for, goals_against, played FROM seasons
          WHERE competition_type = 'league' AND coverage = 'complete' AND season BETWEEN ? AND ?`,
        covered.fromSeason,
        covered.toSeason,
      )
    : [];
  const seasonRecord = (r: (typeof seasonRows)[number], value: number): SeasonRecord => ({
    season: r.season,
    competition: r.competition,
    value,
    perMatch: Math.round((100 * value) / r.played) / 100,
    played: r.played,
    url: `/sesong/${r.season}`,
  });
  // Antall seriekamper har variert fra 10 til 30, så sesongene rangeres på
  // snitt per kamp. Totalen og antall kamper står ved tallet.
  const perGame = (n: number, r: { played: number }) => Math.round((100 * n) / r.played) / 100;
  const withGames = seasonRows.filter((r) => r.played > 0);
  const mostLeagueGoalsSeason = topWithTies(
    sortDesc(withGames, (r) => perGame(r.goals_for, r), (r) => r.goals_for),
    (r) => perGame(r.goals_for, r),
    5,
  ).map((r) => seasonRecord(r, r.goals_for));
  const fewestLeagueConcededSeason = topWithTies(
    sortDesc(withGames, (r) => -perGame(r.goals_against, r), (r) => r.played),
    (r) => -perGame(r.goals_against, r),
    5,
  ).map((r) => seasonRecord(r, r.goals_against));
  const completeSeasons = seasonRows.map((r) => r.season);
  const seasonScope: Scope = {
    label: "Komplette seriesesonger, rangert på snitt per kamp fordi antallet seriekamper har variert fra sesong til sesong",
    fromSeason: Math.min(...completeSeasons),
    toSeason: Math.max(...completeSeasons),
  };

  type AttendanceRow = MatchRow & { attendance: number; venue: string | null };
  const attendanceQuery = (extra: string) =>
    one<AttendanceRow>(
      db,
      `SELECT ${MATCH_COLUMNS}, attendance, venue FROM matches
        WHERE ${PLAYED_SQL} AND attendance IS NOT NULL ${extra}
        ORDER BY attendance DESC, date LIMIT 1`,
    );
  const asAttendance = (row: AttendanceRow | undefined) =>
    row ? { ...toMatch(row), attendance: row.attendance, venue: row.venue } : null;
  const attendanceShares = all<{ season: number; share: number; known: number; total: number }>(
    db,
    `SELECT season, avg(attendance IS NOT NULL) AS share,
            sum(attendance IS NOT NULL) AS known, count(*) AS total
       FROM matches WHERE ${PLAYED_SQL} GROUP BY season ORDER BY season`,
  );
  const attendanceFrom = sustainedFrom(attendanceShares);
  const attendanceKnown = attendanceShares.reduce((n, r) => n + r.known, 0);
  const attendanceTotal = attendanceShares.reduce((n, r) => n + r.total, 0);

  // Målscorere: tellende kamper, gruppert per person når det finnes en fil, og
  // ellers per navnenøkkel, slik goalscorers-viewet gjør det.
  const toUrl = playerUrls(db);
  const scorerRows = all<{ person_id: string | null; person_key: string; name: string; goals: number; f: number; l: number }>(
    db,
    `SELECT ep.person_id, ep.person_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = ep.person_id), min(ep.name)) AS name, count(*) AS goals,
            min(ep.season) AS f, max(ep.season) AS l
       FROM core_event_people ep
       JOIN matches m ON m.match_id = ep.match_id
       JOIN match_events e ON e.match_id = ep.match_id AND e.event_index = ep.event_index
      WHERE ep.field = 'player' AND e.event_type IN ('goal', 'penalty_goal')
        AND ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}
      GROUP BY coalesce(ep.person_id, ep.person_key)
      ORDER BY goals DESC, name`,
  );
  // Et navn uten fil som bare er et etternavn er ikke én person og hører ikke
  // hjemme på en toppliste; rapporten over ukoblede målscorere tar dem.
  const isPerson = (r: { person_id: string | null; person_key: string }) => r.person_id !== null || r.person_key.includes(" ");
  const topScorers = topWithTies(scorerRows.filter(isPerson), (r) => r.goals, TOP).map((r) => ({
    name: r.name,
    url: toUrl(r.person_id, r.person_key),
    value: r.goals,
    firstSeason: r.f,
    lastSeason: r.l,
  }));

  const seasonScorerRows = all<{ person_id: string | null; person_key: string; name: string; season: number; goals: number }>(
    db,
    `SELECT g.person_id, g.person_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = g.person_id), g.name) AS name,
            g.season, g.goals - g.friendly_goals AS goals FROM goalscorers g
      WHERE (g.person_id IS NOT NULL OR instr(g.person_key, ' ') > 0)
      ORDER BY goals DESC, g.season, name`,
  );
  const topScorersSeason = topWithTies(seasonScorerRows, (r) => r.goals, 5).map((r) => ({
    name: r.name,
    url: toUrl(r.person_id, r.person_key),
    season: r.season,
    value: r.goals,
  }));

  const perMatch = all<MatchRow & { person_id: string | null; person_key: string; name: string; goals: number }>(
    db,
    `SELECT m.match_id, m.date, m.season, m.opponent, m.is_home, m.aafk_score, m.opponent_score, m.competition, m.url,
            ep.person_id, ep.person_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = ep.person_id), min(ep.name)) AS name, count(*) AS goals
       FROM core_event_people ep
       JOIN matches m ON m.match_id = ep.match_id
       JOIN match_events e ON e.match_id = ep.match_id AND e.event_index = ep.event_index
      WHERE ep.field = 'player' AND e.event_type IN ('goal', 'penalty_goal')
        AND ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}
        AND (ep.person_id IS NOT NULL OR instr(ep.person_key, ' ') > 0)
      GROUP BY m.match_id, coalesce(ep.person_id, ep.person_key)
      HAVING goals >= 4
      ORDER BY goals DESC, m.date`,
  );
  const mostGoalsPlayerMatch = topWithTies(perMatch, (r) => r.goals, 5).map((r) => ({
    name: r.name,
    url: toUrl(r.person_id, r.person_key),
    value: r.goals,
    match: toMatch(r),
  }));

  const goalCounts = one<{ named: number; unnamed: number; f: number; t: number }>(
    db,
    `SELECT sum(e.player IS NOT NULL) AS named, sum(e.player IS NULL) AS unnamed,
            min(e.season) AS f, max(e.season) AS t
       FROM match_events e JOIN matches m ON m.match_id = e.match_id
      WHERE e.team = 'aafk' AND e.event_type IN ('goal', 'penalty_goal')
        AND ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}`,
  )!;
  const goalsInArchive = one<{ goals: number }>(
    db,
    `SELECT sum(aafk_score) AS goals FROM matches WHERE ${PLAYED_SQL} AND ${COUNTING_SQL}`,
  )!;

  // Kamper spilt, med samme regel som kamplista på spillersiden: startet, eller
  // sto på benken og har en egen hendelse i kampen (byttet inn, mål, kort ...).
  // Kamper der spilleren bare står i en hendelse, telles i sesonger der
  // spilleren også står i en oppstilling, så navnebrødre i hver sin epoke ikke
  // slås sammen. En innbytter uten hendelse telles ikke: kilden skiller ofte
  // ikke mellom brukt og ubrukt innbytter.
  const appearanceRows = all<{ person_id: string | null; person_key: string; name: string; apps: number; f: number; l: number }>(
    db,
    `WITH app AS (
       SELECT coalesce(a.person_id, 'key:' || a.person_key) AS who, a.person_id, a.person_key, a.name,
              a.match_id, a.season, a.role
         FROM core_appearances a
     ),
     ev AS (
       SELECT DISTINCT coalesce(person_id, 'key:' || person_key) AS who, person_id, person_key, name,
              match_id, season
         FROM core_event_people
     ),
     lineup_seasons AS (SELECT DISTINCT who, season FROM app),
     played AS (
       SELECT who, person_id, person_key, name, match_id, season FROM app
        WHERE role = 'start' OR EXISTS (SELECT 1 FROM ev WHERE ev.who = app.who AND ev.match_id = app.match_id)
       UNION
       SELECT ev.who, ev.person_id, ev.person_key, ev.name, ev.match_id, ev.season FROM ev
         JOIN lineup_seasons s ON s.who = ev.who AND s.season = ev.season
        WHERE NOT EXISTS (SELECT 1 FROM app WHERE app.who = ev.who AND app.match_id = ev.match_id)
     )
     SELECT p.person_id, min(p.person_key) AS person_key,
            coalesce((SELECT x.name FROM people x WHERE x.id = p.person_id), min(p.name)) AS name,
            count(DISTINCT p.match_id) AS apps, min(p.season) AS f, max(p.season) AS l
       FROM played p JOIN matches m ON m.match_id = p.match_id
      WHERE ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}
      GROUP BY p.who
      ORDER BY apps DESC, name`,
  );
  const mostAppearances = topWithTies(appearanceRows, (r) => r.apps, TOP).map((r) => ({
    name: r.name,
    url: toUrl(r.person_id, r.person_key),
    value: r.apps,
    firstSeason: r.f,
    lastSeason: r.l,
  }));
  const lineupShares = all<{ season: number; share: number }>(
    db,
    `SELECT m.season, count(DISTINCT a.match_id) * 1.0 / count(DISTINCT m.match_id) AS share
       FROM matches m LEFT JOIN core_appearances a ON a.match_id = m.match_id
      WHERE ${PLAYED_SQL.replace("status", "m.status")} AND m.${COUNTING_SQL}
      GROUP BY m.season ORDER BY m.season`,
  );
  const lineupFrom = sustainedFrom(lineupShares);

  return {
    biggestWins,
    biggestLeagueWins,
    biggestDefeats,
    biggestFriendlyWin: friendly ? toMatch(friendly) : null,
    matchScope: {
      label: "Serie, NM, europacup og kvalifisering. Treningskamper er holdt utenfor",
      fromSeason: matchSpan.f,
      toSeason: matchSpan.t,
    },
    streaks: covered ? streaks(db, streakScope) : [],
    streakScope,
    mostLeagueGoalsSeason,
    fewestLeagueConcededSeason,
    seasonScope,
    attendanceHome: asAttendance(attendanceQuery("AND is_home = 1 AND neutral_venue = 0")),
    attendanceAny: asAttendance(attendanceQuery("")),
    attendanceScope: {
      label: `Tilskuertall er kjent for ${attendanceKnown} av ${attendanceTotal} kamper i arkivet`
        + (attendanceFrom === null ? "" : `, og for de fleste kampene fra ${attendanceFrom}`),
      fromSeason: attendanceFrom ?? matchSpan.f,
      toSeason: matchSpan.t,
    },
    topScorers,
    topScorersSeason,
    mostGoalsPlayerMatch,
    scorerScope: {
      label: `Mål i tellende kamper der kilden navngir målscoreren: ${goalCounts.named} av ${goalsInArchive.goals} mål i arkivet`,
      fromSeason: goalCounts.f,
      toSeason: goalCounts.t,
      namedGoals: goalCounts.named,
      unnamedGoals: goalsInArchive.goals - goalCounts.named,
    },
    mostAppearances,
    appearanceScope: {
      label: "Spilte tellende kamper: i startoppstillingen eller byttet inn. En innbytter uten registrert bytte eller hendelse telles ikke"
        + (lineupFrom === null ? "" : `. Lagoppstillinger finnes for de fleste kampene fra ${lineupFrom}, så spillere fra før det står med for få kamper`),
      fromSeason: lineupFrom ?? matchSpan.t,
      toSeason: matchSpan.t,
    },
  };
}

/** Rekordene fra den publiserte arkivfila. */
export function getRecords(): Records {
  const db = open();
  try {
    return computeRecords(db);
  } finally {
    db.close();
  }
}
