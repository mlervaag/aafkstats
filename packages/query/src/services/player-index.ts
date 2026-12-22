import { all, open, type Db } from "@aafkstats/db";
import { slugify } from "@aafkstats/schema";

/**
 * Alle spillerne i arkivet på én gang, talt likt med spillersidene.
 *
 * ## Hvorfor en egen tjeneste
 *
 * Personregisteret viste «registrerte kamptropper» fra people-viewet, mens
 * spillersiden viser «kamper spilt» fra `getPlayerMatches`. Tor Hogne Aarøy
 * sto med 335 i registeret og 298 på sin egen side, og den som klikket seg
 * videre, så tallet endre seg. Rangeringer og lister trenger tallet for alle
 * spillerne samtidig, og `getPlayerMatches` per spiller ville vært hundrevis av
 * spørringer i bygget (se byggetid: ingen dyre oppslag per side).
 *
 * Denne tjenesten leser de samme tre kildene som `getPlayerMatches` én gang og
 * gir hver kamp samme rolle etter samme regel. `player-index.test.ts` sjekker
 * at tallene er like for hver eneste spiller i testarkivet, så de to ikke kan
 * gli fra hverandre uten at det oppdages.
 *
 * ## Regelen, kort
 *
 * Spilt = startet, kom inn fra benken (byttet inn, eller har mål, selvmål,
 * målgivende eller kort i kampen), eller står bare i en hendelse
 * (`unlisted`). Benk uten noe av dette er ikke spilt.
 */

export interface PlayerIndexSeason {
  season: number;
  played: number;
  starts: number;
  goals: number;
}

export interface PlayerIndexEntry {
  /** Adressen under /personer/. */
  id: string;
  personId: string | null;
  personKey: string;
  name: string;
  /** Kamper spilt, med treningskamper, som hovedtallet på spillersiden. */
  played: number;
  /** Kamper spilt i serie, NM, europacup og kvalifisering. */
  playedCounting: number;
  starts: number;
  subs: number;
  goals: number;
  /** Mål i tellende kamper, uten treningskamper. */
  goalsCounting: number;
  assists: number;
  /** Alle kamper spilleren er knyttet til, også på benken. */
  matches: number;
  /** Sesonger med minst én kamp spilt. */
  seasons: number;
  /** Første og siste sesong spilleren var på banen; null uten spilte kamper. */
  firstSeason: number | null;
  lastSeason: number | null;
  /** Sesongene med kamper spilt, eldste først. */
  perSeason: PlayerIndexSeason[];
}

/**
 * Konkurransetypene som teller, de samme som RECORD_COMPETITION_TYPES i
 * records.ts. Kopiert, ikke importert: records.ts bruker denne fila.
 */
const COUNTING_TYPES = new Set(["league", "national_cup", "european", "playoff"]);
const GOAL_TYPES = new Set(["goal", "penalty_goal"]);

interface Appearance { match_id: string; season: number; person_id: string | null; person_key: string; role: "start" | "bench" }
interface EventPerson { match_id: string; season: number; person_id: string | null; person_key: string; field: "player" | "assist" | "player_off"; event_type: string }

export type MatchState = {
  match_id: string;
  season: number;
  appearance: Appearance["role"] | null;
  on: boolean;
  goals: number;
  involved: boolean;
  assists: number;
};

function who(row: { person_id: string | null; person_key: string }): string {
  return row.person_id ? `id:${row.person_id}` : `key:${row.person_key}`;
}

export interface CollectedPlayer {
  personId: string | null;
  personKey: string;
  matches: Map<string, MatchState>;
}

export interface CollectedPlayers {
  players: Map<string, CollectedPlayer>;
  matchInfo: Map<string, { match_id: string; season: number; competition_type: string | null }>;
  names: Map<string, string>;
  derivedNames: Map<string, string>;
}

/**
 * Hver spillers kamper med rolle, mål og om spilleren var på banen.
 *
 * Grunnlaget for både indeksen og innsikten på kampsidene, så «100. kamp» på
 * kampsiden og kamptallet på spillersiden telles etter nøyaktig samme regel.
 */
export function collectPlayers(db: Db): CollectedPlayers {
  const appearances = all<Appearance>(
    db,
    `SELECT a.match_id, a.season, a.person_id, a.person_key, a.role
       FROM core_appearances a
       JOIN core_played m ON m.id = a.match_id`,
  );
  // Samme kobling som getPlayerMatches: personen står i feltet, og hendelsen
  // finnes i match_events. Hendelsestypen avgjør hva den betyr.
  const events = all<EventPerson>(
    db,
    `SELECT ep.match_id, ep.season, ep.person_id, ep.person_key, ep.field, e.event_type
       FROM core_event_people ep
       JOIN core_played m ON m.id = ep.match_id
       JOIN match_events e ON e.match_id = ep.match_id AND e.event_index = ep.event_index`,
  );
  // En kamp som bare har personen i core_event_people uten hendelse i
  // match_events, er likevel med i kamplista på spillersiden (som unlisted).
  const eventOnly = all<{ match_id: string; season: number; person_id: string | null; person_key: string }>(
    db,
    `SELECT DISTINCT ep.match_id, ep.season, ep.person_id, ep.person_key
       FROM core_event_people ep
       JOIN core_played m ON m.id = ep.match_id`,
  );
  const matchInfo = new Map(all<{ match_id: string; season: number; competition_type: string | null }>(
    db,
    "SELECT match_id, season, competition_type FROM matches",
  ).map((row) => [row.match_id, row]));
  const names = new Map(all<{ id: string; name: string }>(db, "SELECT id, name FROM people").map((row) => [row.id, row.name]));
  const derivedNames = new Map(all<{ person_key: string; name: string }>(
    db,
    "SELECT person_key, min(name) AS name FROM player_matches WHERE person_id IS NULL GROUP BY person_key",
  ).map((row) => [row.person_key, row.name]));

  const players = new Map<string, CollectedPlayer>();
  const state = (row: { match_id: string; season: number; person_id: string | null; person_key: string }): MatchState => {
    const key = who(row);
    let player = players.get(key);
    if (!player) {
      player = { personId: row.person_id, personKey: row.person_key, matches: new Map() };
      players.set(key, player);
    }
    let match = player.matches.get(row.match_id);
    if (!match) {
      match = { match_id: row.match_id, season: row.season, appearance: null, on: false, goals: 0, involved: false, assists: 0 };
      player.matches.set(row.match_id, match);
    }
    return match;
  };

  for (const row of appearances) state(row).appearance = row.role;
  for (const row of eventOnly) state(row);
  for (const row of events) {
    const match = state(row);
    if (row.field === "assist") {
      match.assists++;
      match.involved = true;
    } else if (row.field === "player") {
      if (GOAL_TYPES.has(row.event_type)) {
        match.goals++;
        match.involved = true;
      } else if (row.event_type === "own_goal" || row.event_type === "yellow_card" || row.event_type === "red_card") {
        match.involved = true;
      } else if (row.event_type === "substitution") {
        match.on = true;
      }
    }
  }

  return { players, matchInfo, names, derivedNames };
}

/** Spilt = startet, kom inn, står bare i en hendelse, eller var med i en hendelse fra benken. */
export function wasOnPitch(match: MatchState): boolean {
  return match.appearance === "start" || match.appearance === null || match.on || match.involved;
}

/** Adressen under /personer/, eller null når en utledet spiller ville tatt en personfils adresse. */
export function playerPageId(player: Pick<CollectedPlayer, "personId" | "personKey">, taken: Set<string>): string | null {
  const id = player.personId ?? slugify(player.personKey);
  if (!player.personId && (id === "" || taken.has(id))) return null;
  return id;
}

export function computePlayerIndex(db: Db): PlayerIndexEntry[] {
  const { players, matchInfo, names, derivedNames } = collectPlayers(db);
  const taken = new Set(names.keys());
  const entries: PlayerIndexEntry[] = [];
  for (const player of players.values()) {
    // Samme vern som getDerivedPlayers: en utledet spiller som ville tatt
    // adressen til en personfil, får ingen side og tas ikke med.
    const id = playerPageId(player, taken);
    if (id === null) continue;
    const entry: PlayerIndexEntry = {
      id,
      personId: player.personId,
      personKey: player.personKey,
      name: player.personId ? names.get(player.personId) ?? player.personKey : derivedNames.get(player.personKey) ?? player.personKey,
      played: 0, playedCounting: 0, starts: 0, subs: 0, goals: 0, goalsCounting: 0, assists: 0,
      matches: 0, seasons: 0, firstSeason: null, lastSeason: null, perSeason: [],
    };
    const seasons = new Map<number, PlayerIndexSeason>();
    for (const match of player.matches.values()) {
      const info = matchInfo.get(match.match_id);
      if (!info) continue;
      entry.matches++;
      const counting = COUNTING_TYPES.has(info.competition_type ?? "");
      entry.goals += match.goals;
      entry.assists += match.assists;
      if (counting) entry.goalsCounting += match.goals;
      const played = wasOnPitch(match);
      if (match.appearance === "start") entry.starts++;
      else if (match.appearance === "bench" && played) entry.subs++;
      if (!played) continue;
      entry.played++;
      if (counting) entry.playedCounting++;
      const season = seasons.get(info.season) ?? { season: info.season, played: 0, starts: 0, goals: 0 };
      season.played++;
      if (match.appearance === "start") season.starts++;
      season.goals += match.goals;
      seasons.set(info.season, season);
    }
    entry.perSeason = [...seasons.values()].sort((a, b) => a.season - b.season);
    entry.seasons = entry.perSeason.length;
    entry.firstSeason = entry.perSeason[0]?.season ?? null;
    entry.lastSeason = entry.perSeason.at(-1)?.season ?? null;
    if (entry.matches > 0) entries.push(entry);
  }
  return entries.sort((a, b) => b.played - a.played || b.goals - a.goals || a.name.localeCompare(b.name, "nb"));
}

let cached: PlayerIndexEntry[] | null = null;

/**
 * Indeksen fra den publiserte arkivfila. Holdes i minnet: den er lik for hele
 * bygget, og personsidene spør etter den én gang hver.
 */
export function getPlayerIndex(): PlayerIndexEntry[] {
  if (cached) return cached;
  const db = open();
  try {
    cached = computePlayerIndex(db);
    return cached;
  } finally {
    db.close();
  }
}

export interface PlayerRank {
  /** Plassen, der like verdier deler plass. 1 er best. */
  rank: number;
  /** Hvor mange som deler plassen. */
  shared: number;
  /** Hvor mange spillere som er rangert. */
  of: number;
}

/**
 * Plassen en verdi får blant alle, med delt plass ved likhet.
 *
 * Spillere med 0 rangeres ikke: «nr. 412 av 560 for mål» sier ikke noe om en
 * forsvarer som aldri scoret.
 */
export function rankOf(values: number[], value: number): PlayerRank | null {
  if (value <= 0) return null;
  const ranked = values.filter((v) => v > 0);
  const better = ranked.filter((v) => v > value).length;
  const shared = ranked.filter((v) => v === value).length;
  return { rank: better + 1, shared, of: ranked.length };
}
