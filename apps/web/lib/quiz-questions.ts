import { all, open, type Db } from "@aafkstats/db";
import { computePlayerIndex, type PlayerIndexEntry } from "@aafkstats/query/services/player-index";
import { getRecords } from "@aafkstats/query";
import { formatDate, formatDayMonth } from "./date";
import { hash } from "./hash";
import { addDays, KIND_ORDER, pickQuiz, shuffled, type QuizDay, type QuizKind, type QuizQuestion } from "./quiz";

/**
 * Spørsmålene i dagens quiz, laget av arkivets egne tall.
 *
 * Ingen spørsmål er skrevet for hånd. Hver type henter kandidatene sine med én
 * spørring, og tar bare med dem der arkivet har alt svaret trenger: en
 * toppscorerliste må ha navn på hvert mål, og et tilskuertall på hver kamp.
 * Et feil svar i en quiz er verre enn et spørsmål for lite.
 *
 * Feilsvarene hentes også fra arkivet, så de er andre lag, spillere og år som
 * kunne vært riktige.
 */

const COUNTING = "('league','national_cup','european','playoff')";
const GOALS = "('goal','penalty_goal')";
/**
 * Før dette er det få igjen som husker sesongene, og da blir spørsmålene ren
 * gjetning. De store cupkampene får være med uansett år.
 */
const FROM_SEASON = 1970;

const NUMBER_WORDS = ["null", "ett", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni", "ti"];

const word = (n: number) => NUMBER_WORDS[n] ?? String(n);
const count = (value: number) => value.toLocaleString("nb-NO");

/** Setter sammen et spørsmål. `sorted` beholder rekkefølgen, for år og tabellplasser. */
function question(
  input: Omit<QuizQuestion, "options" | "answer"> & { right: string; wrong: readonly string[]; sorted?: (a: string, b: string) => number },
): QuizQuestion | null {
  const { right, wrong, sorted, ...rest } = input;
  const options = [...new Set([right, ...wrong])];
  // Fire ulike svar, ellers er det ikke et spørsmål. Et duplikat ville gitt to riktige.
  if (options.length !== 4) return null;
  const ordered = sorted ? options.sort(sorted) : shuffled(options, rest.id, (option) => option);
  return { ...rest, options: ordered, answer: ordered.indexOf(right) };
}

interface MatchRow {
  match_id: string; date: string; season: number; is_home: number; neutral_venue: number; opponent: string;
  aafk_score: number; opponent_score: number; competition: string; competition_type: string; stage: string | null;
  attendance: number | null; decided_on_penalties: number;
}

/** «hjemme», «borte» eller «på nøytral bane». */
const where = (m: MatchRow) => (m.neutral_venue === 1 ? "på nøytral bane" : m.is_home === 1 ? "hjemme" : "borte");
const teams = (m: MatchRow) => (m.is_home === 1 ? `AaFK–${m.opponent}` : `${m.opponent}–AaFK`);
const score = (m: MatchRow) => (m.is_home === 1 ? `${m.aafk_score}–${m.opponent_score}` : `${m.opponent_score}–${m.aafk_score}`);

/** Kvalifiseringskampene ligger under divisjonen de gjelder, men er ikke seriekamper. */
const isPlayoff = (m: Pick<MatchRow, "stage">) => m.stage?.endsWith("_playoff") ?? false;

/** Det som kan stå etter «i». */
function inCompetition(m: MatchRow): string {
  if (isPlayoff(m)) return "kvalifiseringen";
  if (m.competition_type === "national_cup") return "NM";
  if (m.competition_type === "european") return "kvalifiseringen til Europa League";
  return m.competition;
}

function loadMatches(db: Db): MatchRow[] {
  return all<MatchRow>(
    db,
    `SELECT match_id, date, season, is_home, neutral_venue, opponent, aafk_score, opponent_score, competition,
            competition_type, stage, attendance, decided_on_penalties
       FROM matches
      WHERE status = 'played' AND aafk_score IS NOT NULL AND competition_type IN ${COUNTING}
      ORDER BY date`,
  );
}

/** Store seire: hvem var motstanderen? */
function opponentQuestions(matches: MatchRow[]): (QuizQuestion | null)[] {
  return matches.filter((m) => m.season >= FROM_SEASON && m.aafk_score - m.opponent_score >= 5).map((m) => {
    const others = new Set(matches.filter((o) => o.season === m.season && o.competition_type === m.competition_type && isPlayoff(o) === isPlayoff(m) && o.opponent !== m.opponent).map((o) => o.opponent));
    // Samme resultat mot en annen samme år ville gitt to mulige svar for den som ikke ser på datoen.
    for (const o of matches) if (o.season === m.season && o.aafk_score === m.aafk_score && o.opponent_score === m.opponent_score) others.delete(o.opponent);
    return question({
      id: `opponent:${m.match_id}`,
      kind: "opponent",
      question: `AaFK vant ${m.aafk_score}–${m.opponent_score} ${where(m)} i ${inCompetition(m)} ${formatDate(m.date)}. Hvem var motstanderen?`,
      right: m.opponent,
      wrong: shuffled([...others], m.match_id, (name) => name).slice(0, 3),
      fact: `Kampen var ${teams(m)}, og den endte ${score(m)}.`,
      href: `/kamp/${m.match_id}`,
      link: "Se kampen",
    });
  });
}

/** Resultatet i kampene folk husker: fullt hus, Europa og langt ute i cupen. */
function scoreQuestions(matches: MatchRow[]): (QuizQuestion | null)[] {
  const late = new Set(["quarter_final", "semi_final", "final"]);
  const LIKELY = ["0-0", "1-0", "0-1", "1-1", "2-0", "0-2", "2-1", "1-2", "2-2", "3-0", "0-3", "3-1", "1-3", "3-2", "2-3", "4-0", "0-4", "4-1", "1-4", "4-2", "2-4", "3-3", "5-0", "0-5", "5-1", "1-5", "5-2", "2-5", "6-0", "0-6", "6-1", "1-6"];
  return matches
    .filter((m) => m.decided_on_penalties === 0)
    .filter((m) => (m.is_home === 1 && (m.attendance ?? 0) >= 10_000) || m.competition_type === "european" || (m.competition_type === "national_cup" && late.has(m.stage ?? "")))
    .map((m) => {
      const [home, away] = score(m).split("–").map(Number) as [number, number];
      const distance = (option: string) => {
        const [a, b] = option.split("-").map(Number) as [number, number];
        return Math.abs(a - home) + Math.abs(b - away);
      };
      // De seks nærmeste resultatene, så ingen kan utelukkes på størrelsen alene.
      const near = LIKELY.filter((option) => distance(option) > 0)
        .sort((a, b) => distance(a) - distance(b) || hash(m.match_id + a) - hash(m.match_id + b))
        .slice(0, 6);
      return question({
        id: `score:${m.match_id}`,
        kind: "score",
        question: `Hva ble resultatet i ${teams(m)} i ${inCompetition(m)} ${formatDate(m.date)}?`,
        right: score(m),
        wrong: shuffled(near, m.match_id, (option) => option).slice(0, 3).map((option) => option.replace("-", "–")),
        fact: `${teams(m)} endte ${score(m)}${m.attendance ? ` foran ${count(m.attendance)} tilskuere` : ""}.`,
        href: `/kamp/${m.match_id}`,
        link: "Se kampen",
      });
    });
}

interface ScorerRow { season: number; match_id: string; person_id: string | null; name: string | null; event_type: string }

/** Alle AaFK-mål i serien, også selvmål, så vi ser om noen mangler navn. */
function loadLeagueGoals(db: Db): ScorerRow[] {
  return all<ScorerRow>(
    db,
    `SELECT m.season, e.match_id, e.person_id, p.name, e.event_type
       FROM match_events e
       JOIN matches m USING (match_id)
       LEFT JOIN core_people p ON p.id = e.person_id
      WHERE m.competition_type = 'league' AND m.status = 'played' AND e.team = 'aafk'
        AND e.event_type IN ('goal','penalty_goal','own_goal')`,
  );
}

type SeasonScorers = Map<number, { id: string; name: string; goals: number }[]>;

/**
 * Målscorerne i serien, bare i sesongene der hvert mål har en målscorer med
 * egen side. Mangler ett navn, kan det være toppscorerens.
 */
function completeScorers(matches: MatchRow[], goals: ScorerRow[], completeSeasons: ReadonlySet<number>): SeasonScorers {
  const result: SeasonScorers = new Map();
  for (const season of completeSeasons) {
    const scored = matches.filter((m) => m.season === season && m.competition_type === "league").reduce((sum, m) => sum + m.aafk_score, 0);
    const rows = goals.filter((g) => g.season === season);
    if (rows.length !== scored || rows.some((g) => g.event_type !== "own_goal" && g.person_id === null)) continue;
    const players = new Map<string, { id: string; name: string; goals: number }>();
    for (const row of rows) {
      if (row.event_type === "own_goal") continue;
      const player = players.get(row.person_id!) ?? { id: row.person_id!, name: row.name!, goals: 0 };
      player.goals += 1;
      players.set(player.id, player);
    }
    result.set(season, [...players.values()].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, "nb")));
  }
  return result;
}

function topscorerQuestions(scorers: SeasonScorers): (QuizQuestion | null)[] {
  return [...scorers].filter(([season]) => season >= FROM_SEASON).map(([season, players]) => {
    const [top, second] = players;
    if (!top || !second || top.goals < 5 || top.goals === second.goals) return null;
    return question({
      id: `topscorer:${season}`,
      kind: "topscorer",
      question: `Hvem scoret flest seriemål for AaFK i ${season}?`,
      right: top.name,
      wrong: players.slice(1, 4).map((p) => p.name),
      fact: `${top.name} scoret ${top.goals} seriemål. Neste på lista var ${second.name}${players[2]?.goals === second.goals ? " og flere" : ""} med ${second.goals}.`,
      href: `/sesong/${season}`,
      link: `Se sesongen ${season}`,
    });
  });
}

/** Tre mål eller mer av samme spiller i én kamp. */
function hattrickQuestions(db: Db, matches: MatchRow[], scorers: SeasonScorers): (QuizQuestion | null)[] {
  const rows = all<{ match_id: string; person_id: string | null; name: string | null; goals: number }>(
    db,
    `SELECT e.match_id, e.person_id, p.name, count(*) AS goals
       FROM match_events e LEFT JOIN core_people p ON p.id = e.person_id
      WHERE e.team = 'aafk' AND e.event_type IN ${GOALS}
      GROUP BY e.match_id, e.person_key HAVING count(*) >= 3`,
  );
  const perMatch = new Map<string, typeof rows>();
  for (const row of rows) perMatch.set(row.match_id, [...(perMatch.get(row.match_id) ?? []), row]);
  return matches.map((m) => {
    const found = perMatch.get(m.match_id) ?? [];
    const squad = scorers.get(m.season);
    const [hero] = found;
    if (!squad || found.length !== 1 || !hero?.name) return null;
    return question({
      id: `hattrick:${m.match_id}`,
      kind: "hattrick",
      question: `Hvem scoret ${word(hero.goals)} mål for AaFK da ${teams(m)} endte ${score(m)} ${formatDate(m.date)}?`,
      right: hero.name,
      wrong: squad.filter((p) => p.id !== hero.person_id).slice(0, 3).map((p) => p.name),
      fact: `${hero.name} scoret ${hero.goals === m.aafk_score ? "alle" : `${word(hero.goals)} av`} AaFKs ${word(m.aafk_score)} mål.`,
      href: `/kamp/${m.match_id}`,
      link: "Se kampen",
    });
  });
}

interface SeasonRow {
  season: number; competition: string; final_position: number | null; teams_in_league: number | null;
  promoted: number | null; relegated: number | null;
}

function positionQuestions(seasons: SeasonRow[]): (QuizQuestion | null)[] {
  return seasons.filter((s) => s.season >= FROM_SEASON && s.final_position !== null && (s.teams_in_league ?? 0) >= 8).map((s) => {
    const place = s.final_position!;
    const id = `position:${s.season}`;
    // Plassene rundt den riktige, med start på et sted som varierer, så svaret ikke alltid står i midten.
    const near = Array.from({ length: s.teams_in_league! }, (_, i) => i + 1)
      .filter((n) => n !== place)
      .sort((a, b) => Math.abs(a - place) - Math.abs(b - place) || a - b)
      .slice(0, 7);
    const label = (n: number) => `${n}. plass`;
    return question({
      id,
      kind: "position",
      question: `Hvilken plass fikk AaFK i ${s.competition} i ${s.season}?`,
      right: label(place),
      wrong: shuffled(near, id, String).slice(0, 3).map(label),
      sorted: (a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10),
      fact: `AaFK ble nummer ${place} av ${s.teams_in_league}${s.promoted ? " og rykket opp" : s.relegated ? " og rykket ned" : ""}.`,
      href: `/sesong/${s.season}`,
      link: `Se sesongen ${s.season}`,
    });
  });
}

/** Spillerne med mange nok kamper til at navnet er kjent, fra årene arkivet har lagene for. */
function knownPlayers(db: Db, lineupsFrom: number, minimum: number): PlayerIndexEntry[] {
  return computePlayerIndex(db).filter((p) => p.personId !== null && p.firstSeason !== null && p.firstSeason > lineupsFrom && p.playedCounting >= minimum);
}

function debutQuestions(players: PlayerIndexEntry[], latest: number): (QuizQuestion | null)[] {
  return players.map((p) => {
    const first = p.firstSeason!;
    const id = `debut:${p.id}`;
    const start = Math.min(first - (hash(id) % 4), latest - 3);
    return question({
      id,
      kind: "debut",
      question: `Hvilket år spilte ${p.name} sin første kamp for AaFK?`,
      right: String(first),
      wrong: Array.from({ length: 4 }, (_, i) => start + i).filter((year) => year !== first).map(String),
      sorted: (a, b) => Number(a) - Number(b),
      fact: `${p.name} spilte første gang i ${first}${p.lastSeason === first ? "" : ` og sist i ${p.lastSeason}`}. Arkivet har ${p.played} kamper, treningskamper medregnet.`,
      href: `/personer/${p.id}`,
      link: `Se ${p.name}`,
    });
  });
}

function appearanceQuestions(players: PlayerIndexEntry[]): (QuizQuestion | null)[] {
  return players.filter((p) => p.playedCounting >= 100).map((p) => {
    const id = `appearances:${p.id}`;
    const near = players.filter((o) =>
      o.playedCounting <= p.playedCounting - 10 && o.playedCounting >= p.playedCounting * 0.5
      && Math.abs(o.firstSeason! - p.firstSeason!) <= 10);
    const others = shuffled(near, id, (o) => o.id).slice(0, 3).sort((a, b) => b.playedCounting - a.playedCounting);
    return question({
      id,
      kind: "appearances",
      question: "Hvem av disse har spilt flest kamper for AaFK i serie, cup og Europa?",
      right: p.name,
      wrong: others.map((o) => o.name),
      fact: `${p.name} har ${p.playedCounting}. ${others.map((o) => `${o.name} har ${o.playedCounting}`).join(", ").replace(/, ([^,]*)$/, " og $1")}.`,
      href: `/personer/${p.id}`,
      link: `Se ${p.name}`,
    });
  });
}

/** Hvor spilleren kom fra. Bare spillere med én overgang inn, så svaret er entydig. */
function clubQuestions(db: Db, players: PlayerIndexEntry[]): (QuizQuestion | null)[] {
  const rows = all<{ person_id: string; kind: string; club: string | null; club_id: string | null; season: number | null }>(
    db,
    "SELECT person_id, kind, club, club_id, season FROM transfers WHERE direction = 'in'",
  );
  const byPerson = new Map<string, typeof rows>();
  for (const row of rows) byPerson.set(row.person_id, [...(byPerson.get(row.person_id) ?? []), row]);
  const bought = players.flatMap((player) => {
    const moves = byPerson.get(player.personId!);
    const [move] = moves ?? [];
    if (moves?.length !== 1 || move?.kind !== "transfer" || !move.club || !move.season || move.club_id === "aalesunds-fk") return [];
    // Kom hen til klubben lenge før første kamp eller etterpå, er det en annen historie enn spørsmålet spør om.
    if (Math.abs(move.season - player.firstSeason!) > 1) return [];
    return [{ player, club: move.club, season: move.season }];
  });
  return bought.map(({ player, club, season }) => {
    const id = `club:${player.id}`;
    const near = new Set(bought.filter((o) => Math.abs(o.season - season) <= 5 && o.club !== club).map((o) => o.club));
    return question({
      id,
      kind: "club",
      question: `Hvilken klubb kom ${player.name} til AaFK fra i ${season}?`,
      right: club,
      wrong: shuffled([...near], id, (name) => name).slice(0, 3),
      fact: `${player.name} kom fra ${club} i ${season} og har ${player.playedCounting} kamper for AaFK i serie, cup og Europa.`,
      href: `/personer/${player.id}`,
      link: `Se ${player.name}`,
    });
  });
}

/** Hjemmekampen med flest tilskuere i en sesong, når alle hjemmekampene har tall. */
function attendanceQuestions(matches: MatchRow[], completeSeasons: ReadonlySet<number>): (QuizQuestion | null)[] {
  return [...completeSeasons].filter((season) => season >= FROM_SEASON).map((season) => {
    const home = matches.filter((m) => m.season === season && m.competition_type === "league" && !isPlayoff(m) && m.is_home === 1);
    if (home.length < 6 || home.some((m) => m.attendance === null)) return null;
    const [top, second] = [...home].sort((a, b) => b.attendance! - a.attendance!) as [MatchRow, MatchRow];
    if (top.attendance === second.attendance) return null;
    const id = `attendance:${season}`;
    const label = (m: MatchRow) => `${m.opponent}, ${formatDayMonth(m.date)}`;
    return question({
      id,
      kind: "attendance",
      question: `Hvilken hjemmekamp i serien hadde flest tilskuere i ${season}?`,
      right: label(top),
      wrong: shuffled(home.filter((m) => m !== top), id, (m) => m.match_id).slice(0, 3).map(label),
      fact: `${count(top.attendance!)} så kampen mot ${top.opponent}, som endte ${score(top)}.`,
      href: `/kamp/${top.match_id}`,
      link: "Se kampen",
    });
  });
}

let cached: ReadonlyMap<QuizKind, readonly QuizQuestion[]> | null = null;

/** Alle spørsmålene arkivet gir i dag, stokket innen hver type. */
export function loadQuizPools(): ReadonlyMap<QuizKind, readonly QuizQuestion[]> {
  if (cached) return cached;
  const lineupsFrom = getRecords().appearanceScope.fromSeason;
  const db = open();
  try {
    const matches = loadMatches(db);
    const complete = new Set(all<{ season: number }>(db, "SELECT season FROM season_coverage WHERE league_complete = 1").map((r) => r.season));
    const seasons = all<SeasonRow>(
      db,
      `SELECT season, competition, final_position, teams_in_league, promoted, relegated FROM seasons
        WHERE competition_type = 'league' ORDER BY season`,
    );
    const scorers = completeScorers(matches, loadLeagueGoals(db), complete);
    const players = knownPlayers(db, lineupsFrom, 30);
    const latest = Math.max(...matches.map((m) => m.season));
    const made: Record<QuizKind, (QuizQuestion | null)[]> = {
      opponent: opponentQuestions(matches),
      topscorer: topscorerQuestions(scorers),
      position: positionQuestions(seasons),
      hattrick: hattrickQuestions(db, matches, scorers),
      debut: debutQuestions(players.filter((p) => p.playedCounting >= 60), latest),
      score: scoreQuestions(matches),
      club: clubQuestions(db, players),
      attendance: attendanceQuestions(matches, complete),
      appearances: appearanceQuestions(players),
    };
    cached = new Map(KIND_ORDER.map((kind) => [
      kind,
      shuffled(made[kind].filter((q): q is QuizQuestion => q !== null), kind, (q) => q.id),
    ]));
    return cached;
  } finally {
    db.close();
  }
}

/**
 * Quizen for en dag og dagene etter.
 *
 * Siden serveres fra kanten og kan være eldre enn en time når ingen har vært
 * innom. Derfor følger de neste dagene med, og nettleseren velger selv.
 */
export function loadQuizDays(from: string, days = 3): QuizDay[] {
  const pools = loadQuizPools();
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    return { date, questions: pickQuiz(pools, date) };
  });
}
