import { all, open } from "@aafkstats/db";
import { shootoutOf, type Shootout } from "./shootout.js";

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
 *   ufullstendig eller ukjent (se `lineupKnown`).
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
  /** Avgjort på straffer: resultatet står som uavgjort, men AaFK vant eller tapte konkurransen. */
  shootout: Shootout;
  role: PlayerMatchRole;
  /** Kampen har en kjent AaFK-oppstilling. Før 1982 har de fleste ikke det. */
  lineupKnown: boolean;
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
  decided_on_penalties: number | null;
  won_on_penalties: number | null;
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

interface EventPersonRow {
  match_id: string;
  event_index: number;
  field: "player" | "assist" | "player_off";
}

/**
 * Én rad per kamp spilleren er knyttet til, eldste først.
 *
 * To kilder avgjør hvilke kamper det er:
 *
 * - Lagoppstillingene (`core_appearances`), med identiteten byggesteget har
 *   avgjort per sesong. De gir rollen: start eller benk.
 * - Hendelsene (`core_event_people`), koblet til personen i byggesteget etter
 *   samme regel. De gir mål, målgivende, kort og bytter, og de rekker lenger
 *   tilbake enn oppstillingene: målscorerne står i referatene fra 1950-tallet.
 *
 * En kamp der spilleren bare finnes i en hendelse, blir `unlisted`. Om kampen i
 * det hele tatt har en kjent AaFK-oppstilling, står i `lineupKnown`, slik at
 * sida kan skille «mangler i oppstillingen» fra «oppstillingen er ukjent».
 *
 * Med `personKey` er det spillerne uten personfil som menes: rader med samme
 * nøkkel som er koblet til en personfil, hører til den personen og tas ikke med.
 */
export function getPlayerMatches(who: PlayerIdentity): PlayerMatch[] {
  const db = open();
  try {
    const [where, value] = "personId" in who
      ? ["person_id = ?", who.personId]
      : ["person_key = ? AND person_id IS NULL", who.personKey];

    const appearances = all<AppearanceRow>(
      db,
      `SELECT a.match_id, a.season, a.person_key, a.role
         FROM core_appearances a
         JOIN core_played m ON m.id = a.match_id
        WHERE a.${where}`,
      value,
    );
    const eventPeople = all<EventPersonRow>(
      db,
      `SELECT ep.match_id, ep.event_index, ep.field
         FROM core_event_people ep
         JOIN core_played m ON m.id = ep.match_id
        WHERE ep.${where}`,
      value,
    );
    if (appearances.length === 0 && eventPeople.length === 0) return [];

    const mine = new Set(eventPeople.map((row) => `${row.match_id}#${row.event_index}#${row.field}`));
    const is = (event: EventRow, field: EventPersonRow["field"]) =>
      mine.has(`${event.match_id}#${event.event_index}#${field}`);

    const appearanceByMatch = new Map(appearances.map((row) => [row.match_id, row]));
    const matchIds = [...new Set([...appearanceByMatch.keys(), ...eventPeople.map((row) => row.match_id)])];
    const ids = JSON.stringify(matchIds);

    const events = all<EventRow>(
      db,
      `SELECT match_id, event_index, minute, stoppage, event_type, team, player, assist, player_off
         FROM match_events
        WHERE match_id IN (SELECT value FROM json_each(?))
        ORDER BY match_id, event_index`,
      ids,
    );
    const eventsByMatch = new Map<string, EventRow[]>();
    for (const event of events) {
      const list = eventsByMatch.get(event.match_id) ?? [];
      list.push(event);
      eventsByMatch.set(event.match_id, list);
    }

    const withLineup = new Set(all<{ match_id: string }>(
      db,
      `SELECT DISTINCT match_id FROM core_appearances WHERE match_id IN (SELECT value FROM json_each(?))`,
      ids,
    ).map((row) => row.match_id));

    const matches = all<MatchRow>(
      db,
      `SELECT match_id, date, season, competition, competition_id, competition_type, is_home,
              opponent, opponent_club_id, aafk_score, opponent_score, result, url,
              decided_on_penalties, won_on_penalties
         FROM matches
        WHERE match_id IN (SELECT value FROM json_each(?))
        ORDER BY date, match_id`,
      ids,
    );

    return matches.map((match) => {
      const list = eventsByMatch.get(match.match_id) ?? [];
      const moment = (event: EventRow): PlayerMatchMoment => ({ minute: event.minute, stoppage: event.stoppage });
      // Koblingen tar bare med AaFKs egne hendelser, så laget trenger ikke
      // sjekkes her. Selvmål for oss står med motstanderen som lag.
      const goals = list
        .filter((event) => GOAL_TYPES.has(event.event_type) && is(event, "player"))
        .map((event) => ({ ...moment(event), penalty: event.event_type === "penalty_goal" }));
      const ownGoals = list.filter((event) => event.event_type === "own_goal" && is(event, "player")).map(moment);
      const assists = list.filter((event) => is(event, "assist")).map(moment);
      const yellowCards = list.filter((event) => event.event_type === "yellow_card" && is(event, "player")).map(moment);
      const redCards = list.filter((event) => event.event_type === "red_card" && is(event, "player")).map(moment);

      const substitutions = list.filter((event) => event.team === "aafk" && event.event_type === "substitution");
      const on = substitutions.find((event) => is(event, "player"));
      const off = substitutions.find((event) => is(event, "player_off"));
      const appearance = appearanceByMatch.get(match.match_id);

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
        shootout: shootoutOf(match.decided_on_penalties, match.won_on_penalties),
        role,
        lineupKnown: withLineup.has(match.match_id),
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
