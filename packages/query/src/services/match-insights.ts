import { all, open, type Db } from "@aafkstats/db";
import { collectPlayers, playerPageId, wasOnPitch, type CollectedPlayers, type MatchState } from "./player-index.js";

/**
 * Det kampen betydde utover resultatet: milepæler, tabellen etter kampen og
 * hvem som var nye i laget.
 *
 * ## Hva som er med, og hvorfor ikke mer
 *
 * Bare det leseren ikke ser selv. Ham-Kams arkiv skriver én setning per mål
 * («scoret sitt 5. mål»), og det blir støy. Her er det:
 *
 * - første kamp og første mål for klubben,
 * - hver 50. kamp og hvert 25. mål,
 * - siste kamp for spillere med minst 25 kamper, når karrieren er over,
 * - poeng og tabellplass etter seriekampen,
 * - endringer i startelleveren fra forrige seriekamp.
 *
 * ## Omfanget står i setningen
 *
 * Kamptallet er bare sikkert når vi har lagoppstillingen i alle kampene
 * spilleren kan ha spilt. Mangler én av dem, er tallet «registrerte» kamper,
 * og første kamp nevnes ikke i det hele tatt: den kan ha vært en annen. Det
 * samme gjelder mål, der det er målscorerne som må være kjent. Regelen er
 * streng med vilje: et «første kamp» som ikke stemmer, er verre enn ingenting.
 *
 * Kampene telles likt med spillersidene og rekordene (`collectPlayers`):
 * serie, NM, europacup og kvalifisering, bare kamper spilleren var på banen.
 *
 * Tabellsetningen står bare for sesonger der kampene våre gir nøyaktig samme
 * kamper, seire, uavgjorte og poeng som sluttabellen. Da vet vi at ingen
 * seriekamp mangler. 1987 faller ut av seg selv: uavgjorte kamper gikk til
 * straffer, og vinneren fikk et ekstra poeng.
 */

export interface InsightPlayer {
  /** Adressen under /personer/, eller null for et navn uten side. */
  id: string | null;
  name: string;
}

export type MilestoneKind = "debut" | "matches" | "first_goal" | "goals" | "last";

export interface Milestone {
  kind: MilestoneKind;
  player: InsightPlayer;
  /** Kamp- eller måltallet milepælen gjelder. For «last»: kamper i alt. */
  count: number;
  /** false: tallet er «registrerte», fordi kamper eller målscorere mangler. */
  exact: boolean;
}

export interface TableAfter {
  points: number;
  played: number;
  /** Plassen etter kampen, der vi har tabellen runde for runde. */
  position: number | null;
}

export interface LineupChange {
  /** Kampen startelleveren sammenlignes med. */
  previousId: string;
  in: InsightPlayer[];
  out: InsightPlayer[];
  /** Hvor mange seriekamper på rad med denne startelleveren, denne medregnet. 1 = endret. */
  sameRun: number;
}

export interface MatchInsights {
  milestones: Milestone[];
  table: TableAfter | null;
  lineup: LineupChange | null;
}

export const MATCH_MILESTONE_STEP = 50;
export const GOAL_MILESTONE_STEP = 25;
/** «Siste kamp» nevnes bare for spillere med minst så mange kamper. */
export const LAST_MATCH_MIN = 25;

/** Hvor mange sesonger før spilleren først dukker opp målscorerne må være kjent. */
const GOAL_WINDOW_SEASONS = 4;

const COUNTING_TYPES = new Set(["league", "national_cup", "european", "playoff"]);

interface MatchRow {
  match_id: string;
  date: string;
  kickoff: string | null;
  season: number;
  competition_id: string;
  competition_type: string | null;
  stage: string | null;
  result: string | null;
  aafk_score: number | null;
  starters: number;
  scorers_known: number;
  goals_logged: number;
}

interface CountingMatch extends MatchRow {
  order: number;
  lineupKnown: boolean;
  scorersKnown: boolean;
}

function loadMatches(db: Db): CountingMatch[] {
  const rows = all<MatchRow>(
    db,
    `SELECT m.match_id, m.date, m.kickoff, m.season, m.competition_id, m.competition_type, m.stage,
            m.result, m.aafk_score,
            (SELECT count(*) FROM core_appearances a WHERE a.match_id = m.match_id AND a.role = 'start') AS starters,
            (SELECT count(*) FROM match_events e WHERE e.match_id = m.match_id AND e.team = 'aafk'
               AND (e.event_type = 'own_goal' OR (e.event_type IN ('goal', 'penalty_goal') AND e.person_id IS NOT NULL))) AS scorers_known,
            (SELECT count(*) FROM match_events e WHERE e.match_id = m.match_id AND e.team = 'aafk'
               AND e.event_type IN ('goal', 'penalty_goal', 'own_goal')) AS goals_logged
       FROM matches m
      WHERE m.status IN ('played', 'awarded')
      ORDER BY m.date, coalesce(m.kickoff, ''), m.match_id`,
  );
  return rows
    .filter((row) => COUNTING_TYPES.has(row.competition_type ?? ""))
    .map((row, order) => ({
      ...row,
      order,
      lineupKnown: row.starters >= 11,
      // Alle målene har en kjent scorer (eller er selvmål), og de stemmer med
      // resultatet. Et mål på et navn uten person kan være hvem som helst.
      scorersKnown: row.aafk_score !== null && row.scorers_known === row.aafk_score && row.goals_logged === row.aafk_score,
    }));
}

/** Første indeks i `matches` med dato fra og med `date`. */
function firstFrom(matches: CountingMatch[], date: string): number {
  let lo = 0;
  let hi = matches.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (matches[mid]!.date < date) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Om alle kampene fra og med `from` til og med `to` (indekser) oppfyller `ok`. */
function allKnown(prefixGaps: number[], from: number, to: number): boolean {
  if (to < from) return true;
  return prefixGaps[to + 1]! - prefixGaps[from]! === 0;
}

function gaps(matches: CountingMatch[], ok: (m: CountingMatch) => boolean): number[] {
  const prefix = [0];
  for (const m of matches) prefix.push(prefix.at(-1)! + (ok(m) ? 0 : 1));
  return prefix;
}

function who(row: { person_id: string | null; person_key: string }): string {
  return row.person_id ? `id:${row.person_id}` : `key:${row.person_key}`;
}

interface Career {
  person: InsightPlayer;
  /** Tellende kamper spilleren var på banen, eldste først. */
  played: { state: MatchState; match: CountingMatch }[];
  /** Første kamp der en manglende oppstilling kan skjule en kamp av spilleren. */
  lineupFrom: number;
  /** Første kamp der en ukjent målscorer kan være spilleren. */
  goalFrom: number;
}

/**
 * Hver spillers tellende kamper, med vinduene som avgjør om tallet er sikkert.
 *
 * Grunnlaget for både milepælene som er passert og dem som nærmer seg, så
 * «98 kamper» før kampen og «sin 100. kamp» to kamper senere telles likt.
 */
function careersOf(matches: CountingMatch[], collected: CollectedPlayers): Career[] {
  const byId = new Map(matches.map((m) => [m.match_id, m]));
  const { players, names, derivedNames } = collected;
  const taken = new Set(names.keys());
  const careers: Career[] = [];
  for (const player of players.values()) {
    const allSeasons = [...player.matches.values()].map((m) => m.season);
    if (allSeasons.length === 0) continue;
    const played = [...player.matches.values()]
      .filter(wasOnPitch)
      .map((state) => ({ state, match: byId.get(state.match_id) }))
      .filter((row): row is { state: MatchState; match: CountingMatch } => row.match !== undefined)
      .sort((a, b) => a.match.order - b.match.order);
    if (played.length === 0) continue;
    careers.push({
      person: {
        id: playerPageId(player, taken),
        name: player.personId ? names.get(player.personId) ?? player.personKey : derivedNames.get(player.personKey) ?? player.personKey,
      },
      played,
      // Vinduet starter sesongen før spilleren først dukker opp. Mangler en
      // oppstilling der, kan spilleren ha vært med uten at vi vet det.
      lineupFrom: firstFrom(matches, `${played[0]!.match.season - 1}-01-01`),
      // For mål er vinduet lengre: før 1982 vet vi ofte bare om spilleren fra
      // målene, så første kjente sesong kan ligge flere år etter den første.
      goalFrom: firstFrom(matches, `${Math.min(...allSeasons) - GOAL_WINDOW_SEASONS}-01-01`),
    });
  }
  return careers;
}

export function computeMatchInsights(db: Db): Map<string, MatchInsights> {
  const matches = loadMatches(db);
  const lineupGaps = gaps(matches, (m) => m.lineupKnown);
  const scorerGaps = gaps(matches, (m) => m.scorersKnown);
  const currentSeason = matches.at(-1)?.season ?? 0;

  const result = new Map<string, MatchInsights>();
  const at = (id: string): MatchInsights => {
    let entry = result.get(id);
    if (!entry) {
      entry = { milestones: [], table: null, lineup: null };
      result.set(id, entry);
    }
    return entry;
  };

  const collected = collectPlayers(db);
  const { names, derivedNames } = collected;
  const taken = new Set(names.keys());

  for (const { person, played, lineupFrom, goalFrom } of careersOf(matches, collected)) {
    let goals = 0;
    played.forEach(({ state, match }, i) => {
      const n = i + 1;
      const lineupExact = allKnown(lineupGaps, lineupFrom, match.order);
      if (n === 1 && lineupExact) {
        at(match.match_id).milestones.push({ kind: "debut", player: person, count: 1, exact: true });
      } else if (n % MATCH_MILESTONE_STEP === 0 && match.lineupKnown) {
        at(match.match_id).milestones.push({ kind: "matches", player: person, count: n, exact: lineupExact });
      }

      if (state.goals > 0) {
        const before = goals;
        goals += state.goals;
        const goalExact = allKnown(scorerGaps, goalFrom, match.order);
        if (before === 0 && goalExact) {
          at(match.match_id).milestones.push({ kind: "first_goal", player: person, count: 1, exact: true });
        }
        const step = Math.floor(goals / GOAL_MILESTONE_STEP) * GOAL_MILESTONE_STEP;
        if (step > 0 && step > before) {
          at(match.match_id).milestones.push({ kind: "goals", player: person, count: step, exact: goalExact });
        }
      }
    });

    // Siste kamp: karrieren må være over, og ingen kamp etterpå i resten av
    // sesongen og hele neste kan mangle oppstilling.
    // Neste sesong må også være ferdigspilt, ellers kan spilleren komme tilbake.
    const last = played.at(-1)!.match;
    if (played.length >= LAST_MATCH_MIN && last.season + 1 < currentSeason) {
      const until = firstFrom(matches, `${last.season + 2}-01-01`) - 1;
      if (allKnown(lineupGaps, last.order + 1, until)) {
        const exact = allKnown(lineupGaps, lineupFrom, last.order);
        at(last.match_id).milestones.push({ kind: "last", player: person, count: played.length, exact });
      }
    }
  }

  addTables(db, matches, at);
  addLineupChanges(db, matches, names, derivedNames, taken, at);

  for (const entry of result.values()) {
    entry.milestones.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.count - a.count || a.player.name.localeCompare(b.player.name, "nb"));
  }
  return result;
}

export interface PendingMilestone {
  kind: "matches" | "goals";
  player: InsightPlayer;
  /** Kamper eller mål så langt. */
  count: number;
  /** Det runde tallet som nærmer seg. */
  target: number;
  /** false: tallet er «registrerte», som ellers. */
  exact: boolean;
}

export interface PendingMilestones {
  /** Neste tellende kamp på terminlista. Bare der er tallene riktige. */
  matchId: string;
  milestones: PendingMilestone[];
}

/** Hvor nær spilleren må være før det er verdt å nevne før kampen. */
export const PENDING_MATCHES = 3;
export const PENDING_GOALS = 2;

/** Hvor langt unna et rundt tall kan være og fortsatt regnes med. */
export interface MilestoneReach {
  matches: number;
  goals: number;
}

const BEFORE_MATCH: MilestoneReach = { matches: PENDING_MATCHES, goals: PENDING_GOALS };

/**
 * Spillere som nærmer seg et rundt tall før neste kamp.
 *
 * Gjelder bare neste tellende kamp: før kampen etter der igjen er tallene
 * allerede gamle. Med er de som spilte sist sesong og ikke er ført ut av
 * klubben. En spiller på utlån står som ute, og nevnes heller ikke: en milepæl
 * som ikke kan nås, er verre enn en som mangler.
 */
export function computePendingMilestones(db: Db, reach: MilestoneReach = BEFORE_MATCH): PendingMilestones | null {
  const types = [...COUNTING_TYPES].map((type) => `'${type}'`).join(", ");
  const next = all<{ match_id: string }>(
    db,
    `SELECT match_id FROM matches WHERE status = 'scheduled' AND competition_type IN (${types})
      ORDER BY date, coalesce(kickoff, ''), match_id LIMIT 1`,
  )[0];
  if (!next) return null;

  const matches = loadMatches(db);
  const latestSeason = matches.at(-1)?.season;
  const end = matches.length - 1;
  const lineupGaps = gaps(matches, (m) => m.lineupKnown);
  const scorerGaps = gaps(matches, (m) => m.scorersKnown);

  // Siste kjente overgang per spiller. Uten dato gjelder året den er ført på.
  const gone = new Set<string>();
  for (const row of all<{ person_id: string; direction: string }>(
    db,
    "SELECT person_id, direction FROM core_transfers ORDER BY coalesce(date, season), season",
  )) {
    if (row.direction === "out") gone.add(row.person_id);
    else gone.delete(row.person_id);
  }

  const milestones: PendingMilestone[] = [];
  for (const { person, played, lineupFrom, goalFrom } of careersOf(matches, collectPlayers(db))) {
    if (played.at(-1)!.match.season !== latestSeason || (person.id && gone.has(person.id))) continue;
    const count = played.length;
    const target = Math.ceil((count + 1) / MATCH_MILESTONE_STEP) * MATCH_MILESTONE_STEP;
    if (target - count <= reach.matches) {
      milestones.push({ kind: "matches", player: person, count, target, exact: allKnown(lineupGaps, lineupFrom, end) });
    }
    const goals = played.reduce((sum, { state }) => sum + state.goals, 0);
    const goalTarget = Math.ceil((goals + 1) / GOAL_MILESTONE_STEP) * GOAL_MILESTONE_STEP;
    if (goalTarget - goals <= reach.goals) {
      milestones.push({ kind: "goals", player: person, count: goals, target: goalTarget, exact: allKnown(scorerGaps, goalFrom, end) });
    }
  }
  milestones.sort((a, b) => a.target - a.count - (b.target - b.count) || b.target - a.target || a.player.name.localeCompare(b.player.name, "nb"));
  return { matchId: next.match_id, milestones };
}

const KIND_ORDER: Record<MilestoneKind, number> = { matches: 0, goals: 1, last: 2, debut: 3, first_goal: 4 };

function addTables(db: Db, matches: CountingMatch[], at: (id: string) => MatchInsights) {
  const tables = new Map(all<{ season: number; competition_id: string; played: number; wins: number; draws: number; points: number }>(
    db,
    "SELECT season, competition_id, played, wins, draws, points FROM core_standings WHERE club_id = 'aalesunds-fk'",
  ).map((row) => [`${row.season}:${row.competition_id}`, row]));
  const progression = new Map(all<{ season: number; competition_id: string; played: number; position: number }>(
    db,
    "SELECT season, competition_id, played, position FROM core_standings_progression",
  ).map((row) => [`${row.season}:${row.competition_id}:${row.played}`, row.position]));

  const seasons = new Map<string, CountingMatch[]>();
  for (const m of matches) {
    if (m.competition_type !== "league" || m.stage !== "regular_season" || !m.result) continue;
    const key = `${m.season}:${m.competition_id}`;
    seasons.set(key, [...(seasons.get(key) ?? []), m]);
  }
  for (const [key, list] of seasons) {
    const table = tables.get(key);
    if (!table) continue;
    const season = list[0]!.season;
    const win = season < 1987 ? 2 : 3;
    const wins = list.filter((m) => m.result === "S").length;
    const draws = list.filter((m) => m.result === "U").length;
    // Bare når kampene våre gir sluttabellen, er tallene underveis riktige.
    if (list.length !== table.played || wins !== table.wins || draws !== table.draws || wins * win + draws !== table.points) continue;
    let points = 0;
    list.forEach((m, i) => {
      points += m.result === "S" ? win : m.result === "U" ? 1 : 0;
      at(m.match_id).table = { points, played: i + 1, position: progression.get(`${key}:${i + 1}`) ?? null };
    });
  }
}

function addLineupChanges(
  db: Db,
  matches: CountingMatch[],
  names: Map<string, string>,
  derivedNames: Map<string, string>,
  taken: Set<string>,
  at: (id: string) => MatchInsights,
) {
  const starters = new Map<string, Map<string, InsightPlayer>>();
  for (const row of all<{ match_id: string; person_id: string | null; person_key: string }>(
    db,
    "SELECT match_id, person_id, person_key FROM core_appearances WHERE role = 'start'",
  )) {
    const set = starters.get(row.match_id) ?? new Map<string, InsightPlayer>();
    set.set(who(row), {
      id: playerPageId({ personId: row.person_id, personKey: row.person_key }, taken),
      name: row.person_id ? names.get(row.person_id) ?? row.person_key : derivedNames.get(row.person_key) ?? row.person_key,
    });
    starters.set(row.match_id, set);
  }

  // Seriekamp mot seriekamp i samme sesong, kvalifisering medregnet. En
  // cupkamp imellom sier lite om laget treneren foretrekker.
  let previous: CountingMatch | null = null;
  let run = 0;
  for (const m of matches) {
    if (m.competition_type !== "league") continue;
    if (previous && previous.season !== m.season) {
      previous = null;
      run = 0;
    }
    const now = m.lineupKnown ? starters.get(m.match_id) : undefined;
    const before = previous?.lineupKnown ? starters.get(previous.match_id) : undefined;
    if (!now || now.size < 11) {
      previous = m;
      run = 0;
      continue;
    }
    if (previous && before && before.size >= 11) {
      const added = [...now].filter(([key]) => !before.has(key)).map(([, p]) => p);
      const removed = [...before].filter(([key]) => !now.has(key)).map(([, p]) => p);
      run = added.length === 0 && removed.length === 0 ? run + 1 : 1;
      const byName = (a: InsightPlayer, b: InsightPlayer) => a.name.localeCompare(b.name, "nb");
      at(m.match_id).lineup = { previousId: previous.match_id, in: added.sort(byName), out: removed.sort(byName), sameRun: run };
    } else {
      run = 1;
    }
    previous = m;
  }
}

let cached: Map<string, MatchInsights> | null = null;

/** Innsikten for alle kampene, regnet én gang per bygg. */
export function getMatchInsights(): Map<string, MatchInsights> {
  if (cached) return cached;
  const db = open();
  try {
    cached = computeMatchInsights(db);
    return cached;
  } finally {
    db.close();
  }
}

let cachedPending: PendingMilestones | null | undefined;

/** Milepælene foran neste kamp, regnet én gang per bygg. */
export function getPendingMilestones(): PendingMilestones | null {
  if (cachedPending !== undefined) return cachedPending;
  const db = open();
  try {
    cachedPending = computePendingMilestones(db);
    return cachedPending;
  } finally {
    db.close();
  }
}

let cachedInSight: PendingMilestones | null | undefined;

/**
 * Milepælene et stykke lenger fram, for den som planlegger en sak og ikke bare
 * en kampdag. Ti kamper er omtrent to måneder med serie og cup.
 */
export function getMilestonesInSight(): PendingMilestones | null {
  if (cachedInSight !== undefined) return cachedInSight;
  const db = open();
  try {
    cachedInSight = computePendingMilestones(db, { matches: 10, goals: 5 });
    return cachedInSight;
  } finally {
    db.close();
  }
}
