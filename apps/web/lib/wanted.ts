import { PLAYED_SQL, all, open } from "@aafkstats/db";
import { getCoachOverview } from "@aafkstats/query/services/coach-matches";
import { loadMatchPlayerLinks } from "./archive";
import { formatDate, formatDateShort } from "./date";
import { isPlaceholderName, missingScorersPrompt, scorerGap, scorerPrompt, unknownAafkGoals, type GoalEventLike } from "./match-asks";

/**
 * Spørsmålene arkivet kan stille, samlet på ett sted. De står på Bidra.
 *
 * Hvert spørsmål står allerede ved hullet, på kampen eller trenersiden. Her
 * står de samlet, med en egen adresse og et eget delingsbilde, slik at et
 * spørsmål kan deles der folk som vet svaret faktisk er: i en supportergruppe,
 * en tråd om gamle dager, en melding til en som var der.
 *
 * Bare spørsmål en leser kan svare på med én opplysning tas med. Hver ID er
 * laget av kampen eller sesongen spørsmålet gjelder, så en delt lenke peker på
 * det samme spørsmålet så lenge hullet finnes. Er hullet fylt, finnes ikke
 * spørsmålet lenger, og lenken går til lista.
 */

export type WantedGroup = "trenerbytte" | "malscorer";

export interface WantedAsk {
  id: string;
  group: WantedGroup;
  question: string;
  /** Hva spørsmålet gjelder, slik en leser sier det: «AaFK–Rollon 4–1, 16. mai 1920». */
  context: string;
  /** Siden der hullet står. */
  href: string;
  /** For skjemaet. */
  scope: "match" | "season";
  targetId: string;
  formTitle: string;
  /** Til sortering: kampdatoen, eller sesongen som årstall. */
  sortKey: string;
  year: number;
  /** Sesongen spørsmålet hører til. Før 1962 gikk den fra høst til vår. */
  season: number;
}

/**
 * Kamper der AaFK scoret mål arkivet ikke har målscorer for: alle målene, eller
 * noen av dem. Står i lista, uten egen side.
 */
export interface MatchWithoutScorers {
  matchId: string;
  context: string;
  date: string;
  /** AaFKs mål, med ekstraomganger. */
  goals: number;
  /** Av dem: uten målscorer i arkivet. */
  missing: number;
}

export interface WantedOverview {
  asks: WantedAsk[];
  withoutScorers: MatchWithoutScorers[];
}

interface MatchRow {
  id: string;
  season: number;
  match_date: string;
  is_home: number;
  home_name: string;
  away_name: string;
  home_score: number | null;
  away_score: number | null;
  home_et_score: number | null;
  away_et_score: number | null;
  events: string;
}

function seasonLabel(season: number): string {
  return season <= 1962 && season >= 1949 ? `${season - 1}/${String(season).slice(2)}` : String(season);
}

function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
}

function coachAsks(): WantedAsk[] {
  const namesBySeason = new Map<number, Set<string>>();
  for (const spell of getCoachOverview().spells) {
    if (spell.candidates.length === 0) continue;
    const names = namesBySeason.get(spell.fromSeason) ?? new Set<string>();
    for (const candidate of spell.candidates) names.add(candidate.name);
    namesBySeason.set(spell.fromSeason, names);
  }
  return [...namesBySeason].map(([season, set]) => {
    const label = seasonLabel(season);
    const names = joinNames([...set]);
    return {
      id: `trenerbytte-${season}`,
      group: "trenerbytte" as const,
      question: `Når byttet AaFK trener i ${label}?`,
      context: `Arkivet har ${names} samme år, uten dato for skiftet.`,
      href: "/trenere",
      scope: "season" as const,
      targetId: String(season),
      formTitle: `Sesongen ${label}`,
      sortKey: String(season),
      year: season,
      season,
    };
  });
}

function parseEvents(raw: string): GoalEventLike[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed as GoalEventLike[] : [];
  } catch {
    return [];
  }
}

/**
 * Målscorerspørsmålene, fra de samme reglene som kampsiden bruker.
 *
 * Personkoblingene slås bare opp for kamper som har et kandidatmål, slik at
 * lista koster noen titalls oppslag og ikke ett per kamp i arkivet.
 */
function scorerAsks(): { asks: WantedAsk[]; withoutScorers: MatchWithoutScorers[] } {
  const db = open();
  let rows: MatchRow[];
  try {
    rows = all<MatchRow>(
      db,
      `SELECT m.id, m.season, m.match_date, m.is_home, h.name AS home_name, a.name AS away_name,
              m.home_score, m.away_score, m.home_et_score, m.away_et_score, m.events
         FROM core_matches m
         JOIN core_clubs h ON h.id = m.home_club_id
         JOIN core_clubs a ON a.id = m.away_club_id
        WHERE m.${PLAYED_SQL}`,
    );
  } finally {
    db.close();
  }

  const asks: WantedAsk[] = [];
  const withoutScorers: MatchWithoutScorers[] = [];
  for (const row of rows) {
    const side = row.is_home ? "home" : "away";
    const events = parseEvents(row.events);
    // Med ekstraomganger, slik hendelsene teller målene.
    const regular = row.is_home ? row.home_score : row.away_score;
    const aafkGoals = regular === null ? null : regular + ((row.is_home ? row.home_et_score : row.away_et_score) ?? 0);
    const score = row.home_score === null || row.away_score === null ? "" : ` ${row.home_score}–${row.away_score}`;
    const context = `${row.home_name}–${row.away_name}${score}, ${formatDate(row.match_date)}`;
    const scoring = events.filter((event) => event.team === side && (event.type === "goal" || event.type === "penalty_goal"));

    const missing = unknownAafkGoals(aafkGoals, events, side);
    if (missing > 0) withoutScorers.push({ matchId: row.id, context, date: row.match_date, goals: aafkGoals!, missing });

    const candidates = scoring.filter((event) => isPlaceholderName(event.player) || !/\s/.test(event.player!.trim()));
    if (candidates.length === 0) continue;

    const links = loadMatchPlayerLinks(row.id);
    const seen = new Map<string, number>();
    for (const event of candidates) {
      const gap = scorerGap(event, side, (name) => links.has(name));
      if (!gap) continue;
      const base = `malscorer-${row.id}-${event.minute ?? "u"}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      asks.push({
        id: n === 1 ? base : `${base}-${n}`,
        group: "malscorer",
        question: scorerPrompt(event, gap),
        context,
        href: `/kamp/${row.id}`,
        scope: "match",
        targetId: row.id,
        formTitle: `${row.home_name} mot ${row.away_name} ${formatDateShort(row.match_date)}`,
        sortKey: row.match_date,
        year: Number(row.match_date.slice(0, 4)),
        season: row.season,
      });
    }
  }
  return { asks, withoutScorers };
}

let cached: WantedOverview | undefined;

/** Alle spørsmålene. Regnes ut én gang per byggeprosess. */
export function loadWanted(): WantedOverview {
  if (cached) return cached;
  const scorers = scorerAsks();
  cached = {
    // Nyeste først: en kamp fra i fjor har flere som husker den enn en fra 1920.
    asks: [
      ...scorers.asks.sort((a, b) => b.sortKey.localeCompare(a.sortKey)),
      ...coachAsks().sort((a, b) => a.year - b.year),
    ],
    withoutScorers: scorers.withoutScorers.sort((a, b) => b.date.localeCompare(a.date)),
  };
  return cached;
}

/** Eldre enn dette husker få noe selv. Spørsmålene står i lista på Bidra, men velges ikke som dagens. */
const REMEMBERED_FROM = 1960;

/**
 * Dagens spørsmål: ett, og et nytt hver dag.
 *
 * Følger datoen og ikke tilfeldigheten, så siden er den samme for alle hele
 * dagen, og mellomlagringen kan stå. 7 er bare et steg som hopper forbi de
 * andre målene i samme kamp.
 */
export function askOfTheDay(asks: WantedAsk[], isoDate: string): WantedAsk | undefined {
  const pool = asks.filter((ask) => ask.year >= REMEMBERED_FROM);
  if (pool.length === 0) return asks[0];
  const day = Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000);
  return pool[(day * 7) % pool.length];
}

/** Et spørsmål fra denne sesongen, til hjelpeseksjonen på sesongsida. */
export function askForSeason(season: number): WantedAsk | undefined {
  return loadWanted().asks.find((ask) => ask.season === season);
}

export function loadWantedAsk(id: string): WantedAsk | undefined {
  return loadWanted().asks.find((ask) => ask.id === id);
}

/** Spørsmålet ved en kamp uten målscorere, til knappen i lista. */
export function withoutScorersPrompt(goals: number, missing: number): string {
  return missingScorersPrompt(goals, missing);
}
