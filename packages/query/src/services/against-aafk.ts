import { all, open, type Db } from "@aafkstats/db";
import { personKey } from "@aafkstats/schema";

/**
 * Kampene en AaFK-spiller spilte mot AaFK, for en annen klubb.
 *
 * Motstandernes lagoppstillinger er bare navn. Et navn kobles til en person
 * bare når personfila har en kildeført periode i klubben (`opponentSpells`),
 * og bare for kamper i de sesongene. Samme navn hos en annen klubb, eller
 * utenfor perioden, er en annen person så lenge ingen kilde sier noe annet.
 *
 * Bare tellende kamper, som ellers i arkivet. Benk uten bytte teller ikke som
 * spilt; en innbytter teller når byttet står i hendelsene.
 */
export interface AgainstMatch {
  matchId: string;
  date: string;
  season: number;
  clubId: string;
  /** Kortnavnet når klubben har et («Odd», «Brann»), ellers navnet. Forkortelser som «VIF» brukes ikke. */
  clubName: string;
  isHome: boolean;
  role: "start" | "sub";
  goals: number;
  /** AaFKs mål og motstanderens, sett fra AaFK. */
  aafkScore: number | null;
  opponentScore: number | null;
}

export interface AgainstAafk {
  matches: AgainstMatch[];
  /** Adressene som bekrefter klubbperiodene, så leseren kan sjekke koblingen. */
  sources: string[];
  goals: number;
  clubs: { clubId: string; clubName: string; matches: number; from: number; to: number }[];
}

const COUNTING_TYPES = new Set(["league", "national_cup", "european", "playoff"]);

interface Spell { person_id: string; club_id: string; from_season: number; to_season: number; providers: string }
interface MatchRow {
  id: string;
  match_date: string;
  season: number;
  is_home: number;
  opponent_club_id: string;
  club_name: string;
  competition_type: string | null;
  lineups: string | null;
  events: string | null;
  aafk_score: number | null;
  opponent_score: number | null;
}

type Name = string | { name?: string };
interface Side { starters?: Name[]; subs?: Name[] }
interface Event { type: string; team: string; player?: string }

function nameOf(entry: Name): string | undefined {
  return typeof entry === "string" ? entry : entry.name;
}

export function computeAgainstAafk(db: Db): Map<string, AgainstAafk> {
  const spells = all<Spell>(db, "SELECT person_id, club_id, from_season, to_season, providers FROM core_opponent_spells");
  const result = new Map<string, AgainstAafk>();
  if (spells.length === 0) return result;

  const keys = new Map<string, Set<string>>();
  for (const row of all<{ person_id: string; person_key: string }>(db, "SELECT person_id, person_key FROM core_person_names")) {
    const set = keys.get(row.person_id) ?? new Set<string>();
    set.add(row.person_key);
    keys.set(row.person_id, set);
  }

  const clubs = [...new Set(spells.map((s) => s.club_id))];
  const matches = all<MatchRow>(
    db,
    `SELECT m.id, m.match_date, m.season, m.is_home, m.opponent_club_id, CASE WHEN c.short_name IS NOT NULL AND c.short_name <> upper(c.short_name) THEN c.short_name ELSE c.name END AS club_name,
            comp.type AS competition_type, m.lineups, m.events, m.aafk_score, m.opponent_score
       FROM core_played m
       JOIN core_clubs c ON c.id = m.opponent_club_id
       LEFT JOIN core_competitions comp ON comp.id = m.competition_id
      WHERE m.opponent_club_id IN (${clubs.map(() => "?").join(",")})
      ORDER BY m.match_date, m.id`,
    ...clubs,
  );

  for (const m of matches) {
    if (!COUNTING_TYPES.has(m.competition_type ?? "") || !m.lineups) continue;
    const relevant = spells.filter((s) => s.club_id === m.opponent_club_id && s.from_season <= m.season && m.season <= s.to_season);
    if (relevant.length === 0) continue;
    const lineups = JSON.parse(m.lineups) as { home?: Side; away?: Side };
    const side = (m.is_home ? lineups.away : lineups.home) ?? {};
    const events = (m.events ? JSON.parse(m.events) : []) as Event[];
    const theirs = events.filter((e) => e.team === "opponent" || e.team === (m.is_home ? "away" : "home"));
    const cameOn = new Set(theirs.filter((e) => e.type === "substitution" && e.player).map((e) => personKey(e.player!)));
    const scored = theirs.filter((e) => (e.type === "goal" || e.type === "penalty_goal") && e.player).map((e) => personKey(e.player!));
    const starters = new Set((side.starters ?? []).map(nameOf).filter((n): n is string => !!n).map(personKey));
    const subs = new Set((side.subs ?? []).map(nameOf).filter((n): n is string => !!n).map(personKey));

    for (const spell of relevant) {
      const own = keys.get(spell.person_id);
      if (!own) continue;
      const hit = (set: Set<string>) => [...own].some((k) => set.has(k));
      const goals = scored.filter((k) => own.has(k)).length;
      const role = hit(starters) ? "start" : hit(subs) && (hit(cameOn) || goals > 0) ? "sub" : null;
      if (!role) continue;
      const entry = result.get(spell.person_id) ?? { matches: [], sources: [], goals: 0, clubs: [] };
      if (entry.matches.some((x) => x.matchId === m.id)) continue;
      entry.matches.push({
        matchId: m.id, date: m.match_date, season: m.season, clubId: m.opponent_club_id, clubName: m.club_name, isHome: m.is_home === 1,
        role, goals, aafkScore: m.aafk_score, opponentScore: m.opponent_score,
      });
      entry.goals += goals;
      for (const ref of JSON.parse(spell.providers) as { url?: string }[]) {
        if (ref.url && !entry.sources.includes(ref.url)) entry.sources.push(ref.url);
      }
      result.set(spell.person_id, entry);
    }
  }

  for (const entry of result.values()) {
    const byClub = new Map<string, AgainstAafk["clubs"][number]>();
    for (const m of entry.matches) {
      const club = byClub.get(m.clubId) ?? { clubId: m.clubId, clubName: m.clubName, matches: 0, from: m.season, to: m.season };
      club.matches++;
      club.to = m.season;
      byClub.set(m.clubId, club);
    }
    entry.clubs = [...byClub.values()].sort((a, b) => a.from - b.from);
  }
  return result;
}

let cached: Map<string, AgainstAafk> | null = null;

export function getAgainstAafk(personId: string): AgainstAafk | null {
  if (!cached) {
    const db = open();
    try {
      cached = computeAgainstAafk(db);
    } finally {
      db.close();
    }
  }
  return cached.get(personId) ?? null;
}
