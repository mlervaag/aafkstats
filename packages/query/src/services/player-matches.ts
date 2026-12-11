import { all, open } from "@aafkstats/db";
import { personKey } from "@aafkstats/schema";

/**
 * Hva spilleren gjorde i kampen, så langt kildene sier det.
 *
 * - `start`: i startoppstillingen.
 * - `sub`: kom inn fra benken. Enten står byttet som hendelse, eller spilleren
 *   har mål, kort eller målgivende i kampen og må derfor ha vært på banen.
 * - `bench`: sto på benken, og kampen har registrerte AaFK-bytter uten at
 *   spilleren er blant dem. Da vet vi at spilleren ikke kom inn.
 * - `bench_unknown`: sto på benken, men kampen har ingen registrerte AaFK-bytter.
 *   Kilden skiller ikke mellom brukt og ubrukt innbytter, og å telle det som
 *   enten spilt eller ikke spilt ville vært å gjette. Gjelder særlig 1999–2008.
 * - `unlisted`: står ikke i oppstillingen, men en hendelse (typisk et mål)
 *   nevner spilleren. Spilleren var altså på banen, men oppstillingen er
 *   ufullstendig.
 */
export type PlayerMatchRole = "start" | "sub" | "bench" | "bench_unknown" | "unlisted";

export interface PlayerMatchMoment {
  minute: number | null;
  stoppage: number | null;
}

export interface PlayerMatchGoal extends PlayerMatchMoment {
  penalty: boolean;
}

export interface PlayerMatch {
  matchId: string;
  url: string;
  date: string;
  season: number;
  competition: string;
  competitionId: string;
  competitionType: string | null;
  isHome: boolean;
  opponent: string;
  opponentClubId: string | null;
  aafkScore: number | null;
  opponentScore: number | null;
  result: string | null;
  role: PlayerMatchRole;
  /** Minuttet spilleren kom inn, når byttet står som hendelse. */
  subOn: number | null;
  /** Minuttet spilleren gikk av, ved bytte eller rødt kort. */
  subOff: number | null;
  goals: PlayerMatchGoal[];
  ownGoals: PlayerMatchMoment[];
  assists: PlayerMatchMoment[];
  yellowCards: PlayerMatchMoment[];
  redCards: PlayerMatchMoment[];
}

/** Spilleren er på banen i kampen etter det arkivet vet. */
export function playedInMatch(match: Pick<PlayerMatch, "role">): boolean {
  return match.role === "start" || match.role === "sub" || match.role === "unlisted";
}

export type PlayerIdentity = { personId: string } | { personKey: string };

interface AppearanceRow {
  match_id: string;
  season: number;
  person_key: string;
  role: "start" | "bench";
}

interface MatchRow {
  match_id: string;
  date: string;
  season: number;
  competition: string;
  competition_id: string;
  competition_type: string | null;
  is_home: number;
  opponent: string;
  opponent_club_id: string | null;
  aafk_score: number | null;
  opponent_score: number | null;
  result: string | null;
  url: string;
}

interface EventRow {
  match_id: string;
  event_index: number;
  minute: number | null;
  stoppage: number | null;
  event_type: string;
  team: "aafk" | "opponent";
  player: string | null;
  assist: string | null;
  player_off: string | null;
}

const GOAL_TYPES = new Set(["goal", "penalty_goal"]);

/**
 * Én rad per kamp spilleren er knyttet til, eldste først.
 *
 * Grunnlaget er lagoppstillingene (`core_appearances`), slik at identiteten er
 * den byggesteget allerede har avgjort per sesong. Hendelsene peker på navn,
 * ikke på personer, så de knyttes til spilleren med samme `personKey()` som
 * oppstillingene bruker, og bare innenfor sesonger der spilleren står i en
 * oppstilling. Det holder navnebrødre i hver sin epoke fra hverandre, slik
 * `core_appearances.person_id` gjør.
 *
 * Kamper der spilleren bare finnes i en hendelse, tas med som `unlisted`. Mål
 * fra før lagoppstillingene (før 1982) kommer ikke med her: der finnes det ingen
 * oppstilling å avgjøre identiteten mot.
 */
export function getPlayerMatches(who: PlayerIdentity): PlayerMatch[] {
  const db = open();
  try {
    const appearances = "personId" in who
      ? all<AppearanceRow>(
        db,
        `SELECT a.match_id, a.season, a.person_key, a.role
           FROM core_appearances a
           JOIN core_played m ON m.id = a.match_id
          WHERE a.person_id = ?`,
        who.personId,
      )
      : all<AppearanceRow>(
        db,
        `SELECT a.match_id, a.season, a.person_key, a.role
           FROM core_appearances a
           JOIN core_played m ON m.id = a.match_id
          WHERE a.person_key = ? AND a.person_id IS NULL`,
        who.personKey,
      );
    if (appearances.length === 0) return [];

    const keys = new Set(appearances.map((row) => row.person_key));
    const seasons = [...new Set(appearances.map((row) => row.season))];
    const isPlayer = (name: string | null): boolean => name !== null && keys.has(personKey(name));

    // Alle AaFK-kamper i sesongene spilleren er kjent fra, for å finne mål i kamper
    // der oppstillingen mangler navnet. Selvmål står med motstanderen som lag.
    const events = all<EventRow>(
      db,
      `SELECT e.match_id, e.event_index, e.minute, e.stoppage, e.event_type, e.team,
              e.player, e.assist, e.player_off
         FROM match_events e
         JOIN core_played m ON m.id = e.match_id
        WHERE e.season IN (SELECT value FROM json_each(?))
        ORDER BY e.match_id, e.event_index`,
      JSON.stringify(seasons),
    );

    const eventsByMatch = new Map<string, EventRow[]>();
    for (const event of events) {
      const list = eventsByMatch.get(event.match_id) ?? [];
      list.push(event);
      eventsByMatch.set(event.match_id, list);
    }

    const appearanceByMatch = new Map(appearances.map((row) => [row.match_id, row]));
    const matchIds = new Set(appearanceByMatch.keys());
    for (const [matchId, list] of eventsByMatch) {
      if (matchIds.has(matchId)) continue;
      // Bare egne hendelser der spilleren var på banen. Et selvmål alene er ikke
      // nok: med motstanderen som lag kan det like gjerne være en motspiller med
      // samme navn.
      if (list.some((event) => event.team === "aafk" && (isPlayer(event.player) || isPlayer(event.assist)) &&
        event.event_type !== "substitution")) {
        matchIds.add(matchId);
      }
    }

    const matches = all<MatchRow>(
      db,
      `SELECT match_id, date, season, competition, competition_id, competition_type, is_home,
              opponent, opponent_club_id, aafk_score, opponent_score, result, url
         FROM matches
        WHERE match_id IN (SELECT value FROM json_each(?))
        ORDER BY date, match_id`,
      JSON.stringify([...matchIds]),
    );

    return matches.map((match) => {
      const list = eventsByMatch.get(match.match_id) ?? [];
      const own = list.filter((event) => event.team === "aafk");
      const moment = (event: EventRow): PlayerMatchMoment => ({ minute: event.minute, stoppage: event.stoppage });

      const goals = own
        .filter((event) => GOAL_TYPES.has(event.event_type) && isPlayer(event.player))
        .map((event) => ({ ...moment(event), penalty: event.event_type === "penalty_goal" }));
      const assists = own.filter((event) => isPlayer(event.assist)).map(moment);
      const yellowCards = own.filter((event) => event.event_type === "yellow_card" && isPlayer(event.player)).map(moment);
      const redCards = own.filter((event) => event.event_type === "red_card" && isPlayer(event.player)).map(moment);
      const appearance = appearanceByMatch.get(match.match_id);
      // Selvmål telles bare når spilleren står i oppstillingen; se over.
      const ownGoals = appearance
        ? list
          .filter((event) => event.team === "opponent" && event.event_type === "own_goal" && isPlayer(event.player))
          .map(moment)
        : [];

      const substitutions = own.filter((event) => event.event_type === "substitution");
      const on = substitutions.find((event) => isPlayer(event.player));
      const off = substitutions.find((event) => isPlayer(event.player_off));

      let role: PlayerMatchRole;
      if (!appearance) role = "unlisted";
      else if (appearance.role === "start") role = "start";
      else if (on || goals.length + assists.length + yellowCards.length + redCards.length + ownGoals.length > 0) role = "sub";
      else role = substitutions.length > 0 ? "bench" : "bench_unknown";

      return {
        matchId: match.match_id,
        url: match.url,
        date: match.date,
        season: match.season,
        competition: match.competition,
        competitionId: match.competition_id,
        competitionType: match.competition_type,
        isHome: match.is_home === 1,
        opponent: match.opponent,
        opponentClubId: match.opponent_club_id,
        aafkScore: match.aafk_score,
        opponentScore: match.opponent_score,
        result: match.result,
        role,
        subOn: on?.minute ?? null,
        subOff: off?.minute ?? redCards[0]?.minute ?? null,
        goals,
        ownGoals,
        assists,
        yellowCards,
        redCards,
      };
    });
  } finally {
    db.close();
  }
}
