import { all, open } from "@aafkstats/db";
import { FLAG, type MyMatchesData, type PackedMatch } from "./my-matches";
import { getHomeVenues } from "./venues";

interface Row {
  match_id: string;
  season: number;
  is_home: number;
  neutral_venue: number;
  opponent_club_id: string;
  opponent: string;
  aafk_score: number | null;
  opponent_score: number | null;
  after_extra_time: number;
  decided_on_penalties: number;
  won_on_penalties: number | null;
  competition: string;
  competition_type: string;
  venue_id: string | null;
  venue: string | null;
}

interface PlayerRow {
  match_id: string;
  person_key: string;
  person_id: string | null;
  name: string;
  goals: number;
}

/** Gir hvert navn en plass i lista og husker den. */
function indexer<T>() {
  const items: T[] = [];
  const places = new Map<string, number>();
  return {
    items,
    place(key: string, make: () => T): number {
      const known = places.get(key);
      if (known !== undefined) return known;
      places.set(key, items.length);
      items.push(make());
      return items.length - 1;
    },
  };
}

/**
 * Kampregisteret «Mine kamper» regner på, pakket så hele arkivet får plass i én
 * fil. Skrives ferdig i bygget og er lik for alle.
 */
export function loadMyMatchesData(): MyMatchesData {
  const homes = new Set(getHomeVenues().map((venue) => venue.id));
  const db = open();
  try {
    const rows = all<Row>(
      db,
      `SELECT m.match_id, m.season, m.is_home, m.neutral_venue, m.opponent_club_id, m.opponent,
              m.aafk_score, m.opponent_score, m.after_extra_time, m.decided_on_penalties,
              m.won_on_penalties, m.competition, m.competition_type, p.venue_id, m.venue
         FROM matches m
         JOIN core_played p ON p.id = m.match_id
        ORDER BY m.date DESC, m.match_id`,
    );
    const players = new Map<string, PlayerRow[]>();
    for (const row of all<PlayerRow>(
      db,
      `SELECT pm.match_id, pm.person_key, pm.person_id, coalesce(p.name, pm.name) AS name, pm.goals
         FROM player_matches pm
         LEFT JOIN core_people p ON p.id = pm.person_id
        WHERE pm.played = 1
        ORDER BY pm.match_id, name`,
    )) {
      const list = players.get(row.match_id);
      if (list) list.push(row);
      else players.set(row.match_id, [row]);
    }

    const clubs = indexer<MyMatchesData["clubs"][number]>();
    const venues = indexer<MyMatchesData["venues"][number]>();
    const competitions = indexer<string>();
    const people = indexer<MyMatchesData["people"][number]>();

    const matches = rows.map((row): PackedMatch => {
      const seen = (players.get(row.match_id) ?? []).map((player) => ({
        place: people.place(player.person_id ?? `?${player.person_key}`, () => [player.name, player.person_id]),
        goals: player.goals,
      }));
      return [
        row.match_id,
        row.season,
        clubs.place(row.opponent_club_id, () => [row.opponent_club_id, row.opponent]),
        (row.is_home ? FLAG.home : 0)
          | (row.after_extra_time ? FLAG.extraTime : 0)
          | (row.decided_on_penalties ? FLAG.penalties : 0)
          | (row.won_on_penalties ? FLAG.wonPenalties : 0)
          | (row.neutral_venue ? FLAG.neutral : 0)
          | (row.competition_type === "league" ? FLAG.league : 0),
        row.aafk_score,
        row.opponent_score,
        row.venue_id === null || row.venue === null
          ? -1
          : venues.place(row.venue_id, () => [row.venue_id!, row.venue!, homes.has(row.venue_id!) ? 1 : 0]),
        competitions.place(row.competition, () => row.competition),
        seen.map((player) => player.place),
        seen.flatMap((player) => (player.goals > 0 ? [player.place, player.goals] : [])),
      ];
    });
    return { clubs: clubs.items, venues: venues.items, competitions: competitions.items, people: people.items, matches };
  } finally {
    db.close();
  }
}
