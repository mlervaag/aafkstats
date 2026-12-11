import { one, open } from "@aafkstats/db";
import { formatDate } from "@/lib/date";

/**
 * Hva delingsbildet for en kamp skal vise.
 *
 * Henting og regler er skilt, som for sesongen: `matchCard` er ren og testes
 * uten database.
 */

export interface MatchCardRow {
  id: string;
  season: number;
  is_home: number;
  match_date: string;
  kickoff: string | null;
  status: string;
  competition_name: string;
  round: number | null;
  stage: string | null;
  home_name: string;
  away_name: string;
  home_score: number | null;
  away_score: number | null;
  home_ht_score: number | null;
  away_ht_score: number | null;
  home_et_score: number | null;
  away_et_score: number | null;
  home_pens: number | null;
  away_pens: number | null;
  venue_name: string | null;
  attendance: number | null;
  events: string | null;
}

interface MatchEvent {
  minute?: number;
  stoppage?: number;
  type: string;
  team: "home" | "away";
  player?: string;
}

export interface MatchCard {
  eyebrow: string;
  home: string;
  away: string;
  aafkSide: "home" | "away";
  /** «2–1», eller null når kampen ikke er spilt eller resultatet er ukjent. */
  score: string | null;
  /** Seier, uavgjort eller tap sett fra AaFK, eller at kampen kommer. */
  outcome: { text: string; tone: "win" | "draw" | "loss" } | null;
  /** Tillegg til resultatet: ekstraomganger, straffer, utsatt. */
  scoreNote: string | null;
  scorers: { home: string[]; away: string[] } | null;
  facts: string[];
  alt: string;
}

const STAGES: Record<string, string> = {
  group: "Gruppespill",
  qualifying: "Kvalifisering",
  round_of_32: "16-delsfinale",
  round_of_16: "Åttedelsfinale",
  quarter_final: "Kvartfinale",
  semi_final: "Semifinale",
  third_place: "Bronsefinale",
  final: "Finale",
  promotion_playoff: "Opprykkskvalifisering",
  relegation_playoff: "Nedrykkskvalifisering",
};

function played(status: string): boolean {
  return status === "played" || status === "awarded";
}

function minuteText(e: MatchEvent): string | null {
  if (e.minute === undefined) return null;
  return e.stoppage ? `${e.minute}+${e.stoppage}'` : `${e.minute}'`;
}

/** Etternavnet, slik referater skriver målscorere. Navn uten fornavn står som de er. */
function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts.at(-1)! : name.trim();
}

/**
 * Målscorerne for hver side, samlet per spiller: «Fredriksen 18', 60'».
 *
 * Bare når hvert mål i kampen har en målscorer. Står halvparten, ser det ut som
 * om de andre målene ikke fantes.
 */
export function scorerLines(events: MatchEvent[], homeGoals: number, awayGoals: number): MatchCard["scorers"] {
  const goals = events.filter((e) => e.type === "goal" || e.type === "penalty_goal" || e.type === "own_goal");
  const side = (team: "home" | "away") => goals.filter((e) => e.team === team);
  const complete = (team: "home" | "away", n: number) =>
    side(team).length === n && side(team).every((e) => Boolean(e.player));
  if (homeGoals + awayGoals === 0 || !complete("home", homeGoals) || !complete("away", awayGoals)) return null;

  const lines = (team: "home" | "away") => {
    const byPlayer = new Map<string, string[]>();
    for (const e of side(team)) {
      const label = e.type === "own_goal" ? `${surname(e.player!)} (selvmål)` : surname(e.player!);
      const minute = minuteText(e);
      const marks = [minute, e.type === "penalty_goal" ? "str." : null].filter(Boolean).join(" ");
      const list = byPlayer.get(label) ?? [];
      if (marks) list.push(marks);
      byPlayer.set(label, list);
    }
    return [...byPlayer].map(([name, marks]) => (marks.length > 0 ? `${name} ${marks.join(", ")}` : name));
  };
  return { home: lines("home"), away: lines("away") };
}

export function matchCard(m: MatchCardRow): MatchCard {
  const aafkSide = m.is_home === 1 ? "home" : "away";
  const when = formatDate(m.match_date);
  const stage = m.stage && STAGES[m.stage] ? STAGES[m.stage] : null;
  const round = stage ?? (m.round ? `${m.round}. runde` : null);
  const eyebrow = [m.competition_name, round, when].filter(Boolean).join(" · ");

  const isPlayed = played(m.status);
  const homeScore = m.home_score === null ? null : m.home_score + (m.home_et_score ?? 0);
  const awayScore = m.away_score === null ? null : m.away_score + (m.away_et_score ?? 0);
  const known = isPlayed && homeScore !== null && awayScore !== null;
  const score = known ? `${homeScore}–${awayScore}` : null;

  let outcome: MatchCard["outcome"] = null;
  let scoreNote: string | null = null;
  if (known) {
    const us = aafkSide === "home" ? homeScore! : awayScore!;
    const them = aafkSide === "home" ? awayScore! : homeScore!;
    if (m.home_pens !== null && m.away_pens !== null) {
      const usP = aafkSide === "home" ? m.home_pens : m.away_pens;
      const themP = aafkSide === "home" ? m.away_pens : m.home_pens;
      scoreNote = `${m.home_pens}–${m.away_pens} på straffer`;
      outcome = usP > themP ? { text: "AaFK videre på straffer", tone: "win" } : { text: "AaFK ute på straffer", tone: "loss" };
    } else {
      if (m.home_et_score !== null || m.away_et_score !== null) scoreNote = "Etter ekstraomganger";
      outcome = us > them ? { text: "Seier for AaFK", tone: "win" } : us < them ? { text: "Tap for AaFK", tone: "loss" } : { text: "Uavgjort", tone: "draw" };
    }
    if (m.status === "awarded") scoreNote = "Tildelt resultat";
  } else if (m.status === "scheduled") {
    outcome = { text: "Kommende kamp", tone: "draw" };
    if (m.kickoff) scoreNote = `Avspark ${m.kickoff.slice(0, 5)}`;
  } else if (m.status === "postponed") {
    scoreNote = "Utsatt";
  } else if (m.status === "cancelled") {
    scoreNote = "Avlyst";
  } else if (m.status === "abandoned") {
    scoreNote = "Avbrutt";
  } else if (isPlayed) {
    scoreNote = "Resultatet er ukjent";
  }

  let events: MatchEvent[] = [];
  try {
    events = m.events ? (JSON.parse(m.events) as MatchEvent[]) : [];
  } catch {
    events = [];
  }
  const scorers = known ? scorerLines(events, homeScore!, awayScore!) : null;

  const facts: string[] = [];
  if (m.venue_name) facts.push(m.venue_name);
  if (m.attendance) facts.push(`${m.attendance.toLocaleString("nb-NO")} tilskuere`);
  if (known && m.home_ht_score !== null && m.away_ht_score !== null) facts.push(`Pause ${m.home_ht_score}–${m.away_ht_score}`);

  const alt = score
    ? `${m.home_name} ${score} ${m.away_name}, ${m.competition_name} ${when}.`
    : `${m.home_name} mot ${m.away_name}, ${m.competition_name} ${when}.`;

  return { eyebrow, home: m.home_name, away: m.away_name, aafkSide, score, outcome, scoreNote, scorers, facts, alt };
}

export function loadMatchCard(id: string): MatchCard | null {
  const db = open();
  try {
    const row = one<MatchCardRow>(
      db,
      `SELECT m.id, m.season, m.is_home, m.match_date, m.kickoff, m.status, m.competition_name,
              m.round, m.stage, h.name AS home_name, a.name AS away_name,
              m.home_score, m.away_score, m.home_ht_score, m.away_ht_score,
              m.home_et_score, m.away_et_score, m.home_pens, m.away_pens,
              m.venue_name, m.attendance, m.events
         FROM core_matches m
         JOIN core_clubs h ON h.id = m.home_club_id
         JOIN core_clubs a ON a.id = m.away_club_id
        WHERE m.id = ?`,
      id,
    );
    return row ? matchCard(row) : null;
  } finally {
    db.close();
  }
}
