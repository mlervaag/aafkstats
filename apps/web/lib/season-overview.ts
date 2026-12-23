import { all, open, type Db } from "@aafkstats/db";
import { slugify } from "@aafkstats/schema";
import { getDerivedPlayers } from "@aafkstats/query/services/derived-players";
import { formatDayMonth, formatWeekdayDate } from "./date";

/**
 * Det sesongsida sier om året som helhet: hvordan det endte, nøkkeltallene,
 * turneringene hver for seg, formen og målscorerne.
 *
 * Sida var tidligere én lang kampliste per konkurranse. Alt som står her fantes
 * allerede i databasen, men leseren måtte regne det ut selv, og det viktigste,
 * om AaFK rykket opp eller ned, sto ingen steder. Utregningen ligger samlet her,
 * slik at tall som vises flere steder på sida ikke kan spri hverandre.
 */

export type Result = "S" | "U" | "T";
export type GroupKind = "league" | "playoff" | "cup" | "european" | "friendly";

export interface SeasonMatchRow {
  matchId: string;
  date: string;
  /** Dato der kilden oppgir dagen. Ukedag vises bare da. */
  exactDate: boolean;
  status: string;
  isHome: boolean;
  neutralVenue: boolean;
  opponent: string;
  aafkScore: number | null;
  opponentScore: number | null;
  result: Result | null;
  afterExtraTime: boolean;
  decidedOnPenalties: boolean;
  wonOnPenalties: boolean | null;
  kickoff: string | null;
  attendance: number | null;
  /** Gruppa kampen hører til, se `groupKey`. */
  group: string;
  /** «1. runde», «Kvartfinale», «Runde 12». Null når runden ikke er kjent. */
  roundLabel: string | null;
  /** AaFKs mål, i rekkefølge, som «Christensen 56». */
  scorers: string[];
  url: string;
}

export interface CompetitionGroup {
  key: string;
  kind: GroupKind;
  /** Visningsnavnet: «1. divisjon», «Opprykkskvalifisering», «NM 2025/26». */
  label: string;
  competitionId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Hvordan det endte i denne turneringen, kort: «4. plass», «Kvartfinale, Viking 0–1». */
  ended: string | null;
  /** Grønn for opprykk og cupseier, rød for nedrykk. Ellers nøytral. */
  tone: "good" | "bad" | null;
}

export interface CupStep {
  roundLabel: string;
  opponent: string;
  /** Stillingen sett fra AaFK, med «e.e.o.» eller straffer. */
  score: string;
  result: Result | null;
  /**
   * Om AaFK vant kampen eller gikk videre: seier, eller seier på straffer.
   * Fargen på cupveien følger dette, ikke `result`, der straffekampen står
   * som uavgjort. null: uavgjort uten straffer (omkamp eller tolagsoppgjør).
   */
  advanced: boolean | null;
  isHome: boolean;
  neutral: boolean;
  url: string;
}

export interface TopScorer {
  name: string;
  url: string | null;
  goals: number;
  league: number;
  cup: number;
  playoff: number;
  /** Ett navn uten fornavn kan være flere personer. Vises, men ikke som toppscorer. */
  surnameOnly: boolean;
}

export interface KeyFacts {
  /** Sluttplassen, eller plassen nå når sesongen pågår (se `ongoing`). */
  finalPosition: number | null;
  ongoing: boolean;
  teams: number | null;
  points: number | null;
  league: { label: string; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number } | null;
  home: { wins: number; draws: number; losses: number } | null;
  away: { wins: number; draws: number; losses: number } | null;
  attendance: { average: number; counted: number; homeMatches: number; best: { value: number; opponent: string } } | null;
  biggestWin: { margin: number; score: string; matches: { opponent: string; isHome: boolean }[] } | null;
}

export interface SeasonOutcome {
  /** Setningen øverst på sida. Null når året ikke har en serie å si noe om. */
  sentence: string | null;
  /** «opp», «ned» eller ingenting. Brukes til fargen og til den korte formen. */
  move: "up" | "down" | null;
  /** Kort form til nøkkeltallet: «opp via kvalik», «rykket ned». */
  short: string | null;
  /** Neste sesong og nivået der, til navigasjonen: «Eliteserien». */
  nextLeague: string | null;
  previousLeague: string | null;
}

export interface SeasonOverview {
  /** Serien har terminliste, men ingen seriekamp er spilt. */
  notStarted: boolean;
  matches: SeasonMatchRow[];
  groups: CompetitionGroup[];
  facts: KeyFacts;
  outcome: SeasonOutcome;
  form: { result: Result; label: string; url: string }[];
  cupPaths: { label: string; steps: CupStep[] }[];
  topScorers: TopScorer[];
  /** Hvor mange av AaFKs mål i tellende kamper som har en målscorer. */
  scorerCoverage: { known: number; total: number };
}

interface Row {
  match_id: string; date: string; date_confidence: string | null; status: string; kickoff: string | null;
  competition_id: string; competition: string; competition_type: string; competition_tier: number | null;
  stage: string | null; round: number | null; is_home: number; neutral_venue: number | null;
  opponent: string; aafk_score: number | null; opponent_score: number | null; result: Result | null;
  after_extra_time: number; decided_on_penalties: number; won_on_penalties: number | null;
  attendance: number | null; url: string;
}

const STAGE_LABELS: Record<string, string> = {
  final: "Finale",
  semi_final: "Semifinale",
  quarter_final: "Kvartfinale",
  third_place: "Bronsefinale",
  qualifying: "Kvalifisering",
};

const PLAYOFF_STAGES = new Set(["promotion_playoff", "relegation_playoff", "playoff"]);

/**
 * Cupen som starter om høsten.
 *
 * Fra 2025 spilles NM fra august til våren etter. Kampene føres på året cupen
 * startet, så 2025 har både vårcupen som sluttet i kvartfinalen i juni og
 * cupen som startet i august og endte med semifinalen i april 2026. Slått
 * sammen ga de 11 kamper og to kvartfinaler mot Viking under én overskrift.
 */
const AUTUMN_CUP_FROM = 2025;

function cupEdition(row: Row, year: number): string {
  const autumn = row.competition_type === "national_cup"
    && year >= AUTUMN_CUP_FROM
    && row.date >= `${year}-07-01`;
  return autumn ? `${year}/${String((year + 1) % 100).padStart(2, "0")}` : String(year);
}

function groupKey(row: Row, leagueTier: number | null, year: number): { key: string; kind: GroupKind; label: string } {
  if (row.stage && PLAYOFF_STAGES.has(row.stage)) {
    // Kvalifiseringen føres på konkurransen den gjelder plass i. 2025 står
    // derfor under Eliteserien, mens AaFK spilte den fra 1. divisjon: for
    // laget var det opprykkskvalifisering, uansett hva stadiet heter.
    const up = row.stage === "promotion_playoff"
      || (leagueTier !== null && row.competition_tier !== null && row.competition_tier < leagueTier);
    return { key: "playoff", kind: "playoff", label: up ? "Opprykkskvalifisering" : "Nedrykkskvalifisering" };
  }
  if (row.competition_type === "league") return { key: `league:${row.competition_id}`, kind: "league", label: row.competition };
  if (row.competition_type === "national_cup") {
    const edition = cupEdition(row, year);
    const short = row.competition_id === "nm" ? "NM" : row.competition;
    return { key: `cup:${row.competition_id}:${edition}`, kind: "cup", label: `${short} ${edition}` };
  }
  if (row.competition_type === "european") return { key: `european:${row.competition_id}`, kind: "european", label: row.competition };
  return { key: "friendly", kind: "friendly", label: "Treningskamper" };
}

function roundLabel(row: Row, kind: GroupKind): string | null {
  if (row.stage && STAGE_LABELS[row.stage]) return STAGE_LABELS[row.stage]!;
  if (row.round === null) return null;
  return kind === "league" ? `Runde ${row.round}` : `${row.round}. runde`;
}

/** Stillingen fra AaFKs side, «0–1» eller «2–2 (str. 4–3)». Til korte oppsummeringer. */
function aafkScore(row: Pick<Row, "aafk_score" | "opponent_score" | "after_extra_time" | "decided_on_penalties">): string {
  const base = `${row.aafk_score}–${row.opponent_score}`;
  if (row.decided_on_penalties === 1) return `${base} e. str.`;
  if (row.after_extra_time === 1) return `${base} e.e.o.`;
  return base;
}

function tally(rows: Row[]) {
  const played = rows.filter((r) => r.result !== null);
  return {
    played: played.length,
    wins: played.filter((r) => r.result === "S").length,
    draws: played.filter((r) => r.result === "U").length,
    losses: played.filter((r) => r.result === "T").length,
    goalsFor: played.reduce((sum, r) => sum + (r.aafk_score ?? 0), 0),
    goalsAgainst: played.reduce((sum, r) => sum + (r.opponent_score ?? 0), 0),
  };
}

/** Etternavn alene, som «Jansen». Kan være flere personer, og vises med forbehold. */
function isSurnameOnly(name: string): boolean {
  return !/\s/.test(name.trim());
}

/**
 * Adressene til de utledede spillersidene, regnet ut én gang per bygg.
 *
 * En utledet side finnes bare for spillere arkivet kjenner fra
 * lagoppstillingene. En målscorer fra før oppstillingene (som «Larsen» i 1954)
 * har ingen, og fikk tidligere en lenke som endte på 404.
 */
let derivedPlayerIds: Set<string> | null = null;
function derivedIds(): Set<string> {
  derivedPlayerIds ??= new Set(getDerivedPlayers().map((player) => player.id));
  return derivedPlayerIds;
}

function playerUrl(personId: string | null, personKey: string, personIds: Set<string>): string | null {
  // Samme regel som stallen: personfila når navnet er koblet, ellers den
  // utledede spillersiden, men aldri en adresse som tilhører noen andre, og
  // aldri en adresse som ikke finnes.
  if (personId) return personIds.has(personId) ? `/personer/${personId}` : null;
  const derived = slugify(personKey);
  if (derived === "" || personIds.has(derived) || !derivedIds().has(derived)) return null;
  return `/personer/${derived}`;
}

export function loadSeasonOverview(year: number): SeasonOverview {
  const db = open();
  try {
    return build(db, year);
  } finally {
    db.close();
  }
}

function build(db: Db, year: number): SeasonOverview {
  const rows = all<Row>(
    db,
    `SELECT m.match_id, m.date, m.date_confidence, m.status, m.kickoff, m.competition_id, m.competition,
            m.competition_type, m.competition_tier, m.stage, m.round, m.is_home, m.neutral_venue,
            m.opponent, m.aafk_score, m.opponent_score, m.result, m.after_extra_time,
            m.decided_on_penalties, m.won_on_penalties, m.attendance, m.url
       FROM matches m WHERE m.season = ? ORDER BY m.date, m.kickoff`,
    year,
  );

  const leagueRows = (y: number) => all<{ season: number; competition_id: string; competition: string; competition_tier: number | null; final_position: number | null; teams_in_league: number | null; promoted: number; relegated: number; scheduled: number; played: number; coverage: string }>(
    db,
    `SELECT season, competition_id, competition, competition_tier, final_position, teams_in_league, promoted, relegated, scheduled, played, coverage
       FROM seasons WHERE season = ? AND competition_type = 'league'
      ORDER BY competition_tier, played DESC`,
    y,
  );
  const lead = leagueRows(year)[0] ?? null;
  const next = leagueRows(year + 1)[0] ?? null;
  const previous = leagueRows(year - 1)[0] ?? null;
  const leagueTier = lead?.competition_tier ?? null;

  // Målene, med person der byggesteget har koblet navnet. Selvmål står på
  // laget som fikk målet, så et selvmål på AaFK-sida er motstanderens.
  const goals = all<{ match_id: string; event_index: number; minute: number | null; stoppage: number | null; event_type: string; player: string | null; person_key: string | null; person_id: string | null }>(
    db,
    `SELECT e.match_id, e.event_index, e.minute, e.stoppage, e.event_type, e.player, e.person_key, e.person_id
       FROM match_events e
      WHERE e.season = ? AND e.team = 'aafk' AND e.event_type IN ('goal', 'penalty_goal', 'own_goal')
      ORDER BY e.match_id, e.event_index`,
    year,
  );
  const personIds = new Set(all<{ id: string }>(db, "SELECT id FROM people").map((r) => r.id));

  const scorersByMatch = new Map<string, Map<string, { label: string; minutes: string[] }>>();
  for (const goal of goals) {
    const name = goal.event_type === "own_goal" ? "selvmål" : goal.player;
    if (!name) continue;
    const label = goal.event_type === "own_goal" ? "selvmål" : surname(name);
    const byName = scorersByMatch.get(goal.match_id) ?? new Map();
    const entry = byName.get(name) ?? { label, minutes: [] };
    // To scorere med samme etternavn i samme kamp skilles med fullt navn.
    for (const [other, otherEntry] of byName) {
      if (other !== name && otherEntry.label === label && label !== "selvmål") {
        otherEntry.label = other;
        entry.label = name;
      }
    }
    if (goal.minute !== null) {
      const minute = goal.stoppage ? `${goal.minute}+${goal.stoppage}` : String(goal.minute);
      entry.minutes.push(goal.event_type === "penalty_goal" ? `${minute} str.` : minute);
    }
    byName.set(name, entry);
    scorersByMatch.set(goal.match_id, byName);
  }

  const keyed = rows.map((row) => ({ row, ...groupKey(row, leagueTier, year) }));

  const matches: SeasonMatchRow[] = keyed.map(({ row, key, kind }) => ({
    matchId: row.match_id,
    date: row.date,
    exactDate: (row.date_confidence ?? "exact") === "exact",
    status: row.status,
    isHome: row.is_home === 1,
    neutralVenue: row.neutral_venue === 1,
    opponent: row.opponent,
    aafkScore: row.aafk_score,
    opponentScore: row.opponent_score,
    result: row.result,
    afterExtraTime: row.after_extra_time === 1,
    decidedOnPenalties: row.decided_on_penalties === 1,
    wonOnPenalties: row.won_on_penalties === null ? null : row.won_on_penalties === 1,
    kickoff: row.kickoff,
    attendance: row.attendance,
    group: key,
    roundLabel: roundLabel(row, kind),
    scorers: [...(scorersByMatch.get(row.match_id)?.values() ?? [])].map((s) =>
      s.minutes.length > 0 ? `${s.label} ${s.minutes.join(", ")}` : s.label),
    url: row.url,
  }));

  // Turneringene i den rekkefølgen leseren tenker på dem: serien, så det som
  // avgjorde serien, så cupene etter når de startet, og treningskampene sist.
  const order: Record<GroupKind, number> = { league: 0, playoff: 1, cup: 2, european: 3, friendly: 4 };
  const groupMap = new Map<string, { kind: GroupKind; label: string; rows: Row[] }>();
  for (const { row, key, kind, label } of keyed) {
    const group = groupMap.get(key) ?? { kind, label, rows: [] };
    group.rows.push(row);
    groupMap.set(key, group);
  }

  const standingsAafk = lead
    ? all<{ points: number; position: number }>(
      db,
      "SELECT points, position FROM standings WHERE competition_id = ? AND season = ? AND club_id = 'aalesunds-fk'",
      lead.competition_id, year,
    )[0] ?? null
    : null;

  const moved: "up" | "down" | null = lead?.promoted ? "up" : lead?.relegated ? "down" : null;
  const playoffRows = groupMap.get("playoff")?.rows.filter((r) => r.result !== null) ?? [];

  const groups: CompetitionGroup[] = [...groupMap.entries()]
    .map(([key, group]) => {
      const counts = tally(group.rows);
      const played = group.rows.filter((r) => r.result !== null);
      let ended: string | null = null;
      let tone: CompetitionGroup["tone"] = null;
      if (group.kind === "league" && lead && key === `league:${lead.competition_id}`) {
        ended = lead.coverage === "not_started"
          ? "Ikke startet"
          : lead.scheduled > 0
          ? "Pågår"
          : lead.final_position ? `${lead.final_position}. plass` : null;
        if (moved && playoffRows.length === 0) {
          ended = `${ended ? `${ended}, ` : ""}${moved === "up" ? "opprykk" : "nedrykk"}`;
          tone = moved === "up" ? "good" : "bad";
        }
      } else if (group.kind === "playoff") {
        ended = playoffEnding(played, moved, group.label);
        tone = moved === "up" ? "good" : moved === "down" ? "bad" : null;
      } else if (group.kind === "cup" || group.kind === "european") {
        const last = played.at(-1);
        if (last) {
          const stage = roundLabel(last, group.kind) ?? "Siste kjente kamp";
          // En finale vunnet på straffer står som uavgjort i resultatet, men er
          // like fullt en tittel (NM 2009 mot Molde).
          const wonFinal = last.result === "S" || (last.decided_on_penalties === 1 && last.won_on_penalties === 1);
          if (last.stage === "final" && wonFinal) { ended = "Vant finalen"; tone = "good"; }
          else if (last.result === "T" || (last.decided_on_penalties === 1 && last.won_on_penalties === 0)) ended = `${stage}, ${last.opponent} ${aafkScore(last)}`;
          else ended = `${stage}: ${last.opponent} ${aafkScore(last)}`;
        }
      } else if (group.kind === "friendly") {
        ended = "Teller ikke";
      }
      return {
        key, kind: group.kind, label: group.label, competitionId: group.rows[0]!.competition_id,
        ...counts, ended, tone,
      };
    })
    .filter((group) => group.played > 0 || group.kind === "league")
    .sort((a, b) => order[a.kind] - order[b.kind]);

  // Nøkkeltallene gjelder serien. Det er den sesongen måles på, og tallene
  // skal stemme med tabellen rett under.
  const league = lead ? groupMap.get(`league:${lead.competition_id}`)?.rows.filter((r) => r.result !== null && r.stage === "regular_season") ?? [] : [];
  const homeRows = league.filter((r) => r.is_home === 1 && r.neutral_venue !== 1);
  const awayRows = league.filter((r) => r.is_home !== 1);
  const withAttendance = homeRows.filter((r) => r.attendance !== null);
  // Et snitt over et par kamper er et tall om de kampene, ikke om sesongen.
  // Det vises bare når minst halvparten av hjemmekampene har tilskuertall.
  const attendance = withAttendance.length > 0 && withAttendance.length * 2 >= homeRows.length
    ? (() => {
      const best = withAttendance.reduce((a, b) => (b.attendance! > a.attendance! ? b : a));
      return {
        average: Math.round(withAttendance.reduce((sum, r) => sum + r.attendance!, 0) / withAttendance.length),
        counted: withAttendance.length,
        homeMatches: homeRows.length,
        best: { value: best.attendance!, opponent: best.opponent },
      };
    })()
    : null;

  const counting = keyed.filter((k) => k.kind !== "friendly" && k.row.result !== null).map((k) => k.row);
  const margin = (r: Row) => (r.aafk_score ?? 0) - (r.opponent_score ?? 0);
  const best = counting.reduce((m, r) => Math.max(m, margin(r)), 0);
  const biggest = best > 0 ? counting.filter((r) => margin(r) === best) : [];
  const topWin = biggest[0];

  // Kampene står i datorekkefølge, så den første i serien er åpningskampen.
  const opener = lead?.coverage === "not_started"
    ? matches.find((m) => m.status === "scheduled" && m.group === `league:${lead.competition_id}`) ?? null
    : null;

  const facts: KeyFacts = {
    finalPosition: lead?.final_position ?? null,
    ongoing: (lead?.scheduled ?? 0) > 0,
    teams: lead?.teams_in_league ?? null,
    points: standingsAafk?.points ?? null,
    league: lead && league.length > 0 ? { label: lead.competition, ...pick(tally(league)) } : null,
    home: homeRows.length > 0 ? pick3(tally(homeRows)) : null,
    away: awayRows.length > 0 ? pick3(tally(awayRows)) : null,
    attendance,
    biggestWin: topWin
      ? {
        margin: best,
        score: `${topWin.aafk_score}–${topWin.opponent_score}`,
        matches: biggest
          .filter((r) => r.aafk_score === topWin.aafk_score)
          .map((r) => ({ opponent: r.opponent, isHome: r.is_home === 1 })),
      }
      : null,
  };

  const form = league
    .slice()
    .sort((a, b) => (a.round ?? 0) - (b.round ?? 0) || a.date.localeCompare(b.date))
    .map((r) => ({
      result: r.result!,
      label: `${r.round ? `Runde ${r.round}: ` : ""}${r.is_home === 1 ? `AaFK–${r.opponent}` : `${r.opponent}–AaFK`} ${aafkScore(r)}`,
      url: r.url,
    }));

  const cupPaths = groups
    .filter((g) => g.kind === "cup")
    .map((g) => ({
      label: g.label,
      steps: groupMap.get(g.key)!.rows.filter((r) => r.result !== null).map((r) => ({
        roundLabel: roundLabel(r, "cup") ?? "Ukjent runde",
        opponent: r.opponent,
        score: aafkScore(r),
        result: r.result,
        advanced: r.result === "S" || (r.decided_on_penalties === 1 && r.won_on_penalties === 1)
          ? true
          : r.result === "T" || (r.decided_on_penalties === 1 && r.won_on_penalties === 0)
            ? false
            : null,
        isHome: r.is_home === 1,
        neutral: r.neutral_venue === 1,
        url: r.url,
      })),
    }))
    .filter((path) => path.steps.length > 0);

  // Toppscorerne i tellende kamper. Treningskamper er holdt utenfor, som på
  // rekordsida: en hat-trick mot et lag fra 4. divisjon i mars er ikke det
  // sesongen huskes for.
  const kindByMatch = new Map(keyed.map((k) => [k.row.match_id, k.kind]));
  const scorerMap = new Map<string, TopScorer>();
  let known = 0;
  for (const goal of goals) {
    const kind = kindByMatch.get(goal.match_id);
    if (!kind || kind === "friendly" || goal.event_type === "own_goal" || !goal.player) continue;
    known++;
    const key = goal.person_id ?? goal.person_key ?? goal.player;
    const entry = scorerMap.get(key) ?? {
      name: goal.player,
      url: playerUrl(goal.person_id, goal.person_key ?? goal.player, personIds),
      goals: 0, league: 0, cup: 0, playoff: 0,
      surnameOnly: isSurnameOnly(goal.player),
    };
    entry.goals++;
    if (kind === "league") entry.league++;
    else if (kind === "playoff") entry.playoff++;
    else entry.cup++;
    scorerMap.set(key, entry);
  }
  const ownGoals = goals.filter((g) => g.event_type === "own_goal" && kindByMatch.get(g.match_id) !== "friendly").length;
  const total = counting.reduce((sum, r) => sum + (r.aafk_score ?? 0), 0) - ownGoals;
  const topScorers = [...scorerMap.values()].sort((a, b) => b.goals - a.goals || b.league - a.league || a.name.localeCompare(b.name, "nb"));

  return {
    matches,
    groups,
    facts,
    notStarted: lead?.coverage === "not_started",
    outcome: describeOutcome(lead, next, previous, moved, playoffRows.length > 0, groups, opener),
    form,
    cupPaths,
    topScorers,
    scorerCoverage: { known, total: Math.max(total, known) },
  };
}

function pick(t: ReturnType<typeof tally>) {
  return { wins: t.wins, draws: t.draws, losses: t.losses, goalsFor: t.goalsFor, goalsAgainst: t.goalsAgainst };
}
function pick3(t: ReturnType<typeof tally>) {
  return { wins: t.wins, draws: t.draws, losses: t.losses };
}

/**
 * «Christensen» av «Mathias Christensen», slik kamplister og referater skriver det.
 *
 * Det er etternavnet som står, ikke alt etter fornavnet: «Tor Hogne Aarøy» er
 * «Aarøy», ikke «Hogne Aarøy». Småord foran etternavnet følger med, så «Pelicles
 * da Silva» blir «da Silva» og ikke «Silva». To scorere med samme etternavn i én
 * kamp får fullt navn (se `scorerLabels`).
 */
export function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name.trim();
  let start = parts.length - 1;
  while (start > 1 && PARTICLES.has(parts[start - 1]!)) start--;
  return parts.slice(start).join(" ");
}

const PARTICLES = new Set(["da", "de", "di", "do", "dos", "van", "von", "der", "den", "le", "la", "af", "av"]);

function playoffEnding(played: Row[], moved: "up" | "down" | null, label: string): string | null {
  const last = played.at(-1);
  if (!last) return null;
  const legs = played.filter((r) => r.opponent === last.opponent);
  const tie = legs.length === 2
    ? `${last.opponent} ${legs.reduce((s, r) => s + (r.aafk_score ?? 0), 0)}–${legs.reduce((s, r) => s + (r.opponent_score ?? 0), 0)} sammenlagt`
    : `${last.opponent} ${aafkScore(last)}`;
  const up = label === "Opprykkskvalifisering";
  if (moved === "up") return `Opp, ${tie}`;
  if (moved === "down") return `Ned, ${tie}`;
  return up ? `Ble i divisjonen, ${tie}` : `Berget plassen, ${tie}`;
}

type LeadRow = { competition: string; competition_tier: number | null; final_position: number | null; teams_in_league: number | null; scheduled: number; coverage: string } | null;

function describeOutcome(
  lead: LeadRow,
  next: LeadRow,
  previous: LeadRow,
  moved: "up" | "down" | null,
  viaPlayoff: boolean,
  groups: CompetitionGroup[],
  opener: SeasonMatchRow | null,
): SeasonOutcome {
  const nextLeague = next?.competition ?? null;
  const previousLeague = previous?.competition ?? null;
  if (!lead) {
    const cup = groups.find((g) => g.kind === "cup");
    return {
      sentence: cup?.ended ? `${cup.label}: ${lowerFirst(cup.ended)}.` : null,
      move: null, short: null, nextLeague, previousLeague,
    };
  }
  if (lead.coverage === "not_started") {
    return {
      sentence: opener ? `${lead.competition} starter ${openerText(opener)}.` : `${lead.competition} har ikke startet.`,
      move: null, short: null, nextLeague, previousLeague,
    };
  }
  if (lead.scheduled > 0) {
    return {
      // Et avgjort opp- eller nedrykk er det viktigste å si om en sesong som
      // ikke er ferdig spilt. 2026 sa bare «pågår» etter at nedrykket var sikkert.
      sentence: lead.final_position
        ? `${lead.competition} pågår. AaFK ligger på ${lead.final_position}. plass${moved ? `, og ${moved === "up" ? "opprykket" : "nedrykket"} er avgjort` : ""}.`
        : `${lead.competition} pågår.`,
      move: moved, short: moved ? (moved === "up" ? "opprykk avgjort" : "nedrykk avgjort") : null, nextLeague, previousLeague,
    };
  }
  const position = lead.final_position
    ? `Nummer ${lead.final_position} i ${lead.competition}`
    : `${lead.competition}`;
  const target = nextLeague ?? (moved === "up" ? "divisjonen over" : "divisjonen under");
  const playoff = groups.find((g) => g.kind === "playoff");
  let sentence: string;
  let short: string | null = null;
  if (moved === "up") {
    sentence = viaPlayoff
      ? `${position}, og opp i ${target} etter kvalifiseringen${tieSuffix(playoff)}.`
      : `${position}, og opp i ${target}.`;
    short = viaPlayoff ? "opp via kvalik" : "rykket opp";
  } else if (moved === "down") {
    sentence = viaPlayoff
      ? `${position}, og ned i ${target} etter kvalifiseringen${tieSuffix(playoff)}.`
      : `${position}, og ned i ${target}.`;
    short = viaPlayoff ? "ned etter kvalik" : "rykket ned";
  } else if (viaPlayoff && playoff) {
    sentence = playoff.label === "Opprykkskvalifisering"
      ? `${position}. Opprykket glapp i kvalifiseringen${tieSuffix(playoff)}.`
      : `${position}, og plassen ble berget i kvalifiseringen${tieSuffix(playoff)}.`;
    short = playoff.label === "Opprykkskvalifisering" ? "tapte kvalik" : "berget plassen";
  } else {
    sentence = lead.final_position ? `${position}.` : "";
  }
  // En cuptittel er det sesongen huskes for, også når serien gikk middels.
  // Uten dette sto NM-gullet i 2009 og 2011 bare nede i turneringstabellen.
  const titles = groups
    .filter((g) => g.kind === "cup" && g.ended === "Vant finalen")
    .map((g) => (g.competitionId === "nm" ? "norgesmester" : `vant ${g.label}`));
  if (titles.length > 0) {
    const won = titles.join(" og ");
    // «Nummer 13 i Tippeligaen, og norgesmester.» Står setningen tom, blir
    // tittelen hele setningen.
    sentence = sentence
      ? `${sentence.replace(/\.$/, "")}, og ${won}.`
      : `${won.charAt(0).toUpperCase()}${won.slice(1)}.`;
  }
  return { sentence: sentence || null, move: moved, short, nextLeague, previousLeague };
}

/** «søndag 4. april, borte mot Stabæk». Åpningskampen er det leseren vil vite om en sesong som kommer. */
function openerText(match: SeasonMatchRow): string {
  const where = match.neutralVenue ? "på nøytral bane" : match.isHome ? "hjemme" : "borte";
  return `${match.exactDate ? formatWeekdayDate(match.date) : formatDayMonth(match.date)}, ${where} mot ${match.opponent}`;
}

function tieSuffix(playoff: CompetitionGroup | undefined): string {
  if (!playoff?.ended) return "";
  const detail = playoff.ended.replace(/^(Opp|Ned|Ble i divisjonen|Berget plassen), /, "");
  return ` mot ${detail.replace(/ sammenlagt$/, "")}${/sammenlagt$/.test(detail) ? " sammenlagt" : ""}`.replace("mot  ", "mot ");
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
