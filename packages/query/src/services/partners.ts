import { PLAYED_SQL, all, open, type Db } from "@aafkstats/db";
import { RECORD_COMPETITION_TYPES, playerUrls } from "./records.js";
import type { PlayerIdentity } from "./player-matches.js";

/**
 * Makkerpar: hvem en spiller spilte flest kamper sammen med, og hvem målene
 * kom i samarbeid med.
 *
 * ## Hvem som «spilte»
 *
 * Samme regel som `getPlayerMatches`: startoppstillingen spilte. En innbytter
 * spilte når kampen har en egen hendelse med spilleren (byttet inn, mål,
 * målgivende, kort eller byttet ut). En innbytter uten slik hendelse telles ikke,
 * enten kampen har registrerte bytter eller ikke: kilden skiller ofte ikke
 * mellom brukt og ubrukt innbytter, og en felles kamp skal være sikker.
 *
 * Kamper der spilleren bare står i en hendelse og ikke i oppstillingen, er
 * utenfor: uten oppstilling vet vi ikke hvem andre som spilte.
 *
 * ## Identitet
 *
 * Personfil når byggesteget har koblet navnet til en, ellers navnenøkkelen.
 * Oppstillinger og hendelser er koblet med samme oppslag per sesong
 * (`personIndex`), så de to kan sammenlignes direkte.
 *
 * ## Hvilke kamper
 *
 * Tellende kamper (serie, NM, europacup og kvalifisering) som standard, som
 * rekordene. `includeFriendlies` tar med treningskampene.
 */

export interface PartnerOptions {
  /** Ta med treningskamper. Standard: nei. */
  includeFriendlies?: boolean;
  /** Høyst så mange makkere, de med flest felles kamper. Standard: alle. */
  limit?: number;
}

export interface Teammate {
  name: string;
  url: string | null;
  personId: string | null;
  /** Kamper begge spilte. */
  matches: number;
  /** Kamper begge startet. */
  starts: number;
  firstSeason: number;
  lastSeason: number;
}

export interface Teammates {
  teammates: Teammate[];
  /** Kamper spilleren spilte der oppstillingen er kjent: grunnlaget for tallene. */
  matchesWithLineup: number;
}

export interface GoalPartner {
  name: string;
  url: string | null;
  personId: string | null;
  /** Spilleren ga målgivende pasning til den andre. */
  assistsTo: number;
  /** Spilleren scoret på målgivende pasning fra den andre. */
  assistsFrom: number;
  firstSeason: number;
  lastSeason: number;
}

export interface GoalPartners {
  partners: GoalPartner[];
  /** Spillerens mål i utvalget. */
  goals: number;
  /** Av dem: mål der målgivende er registrert. */
  goalsWithAssist: number;
  /** Målgivende pasninger spilleren er registrert med. */
  assists: number;
}

const ident = (personId: string | null, personKey: string) => personId ?? `key:${personKey}`;

function whoSql(who: PlayerIdentity, alias: string): [string, string] {
  return "personId" in who
    ? [`${alias}.person_id = ?`, who.personId]
    : [`${alias}.person_key = ? AND ${alias}.person_id IS NULL`, who.personKey];
}

function competitionSql(options: PartnerOptions): string {
  const types = [...RECORD_COMPETITION_TYPES, ...(options.includeFriendlies ? ["friendly"] : [])];
  return `m.competition_type IN (${types.map((t) => `'${t}'`).join(", ")})`;
}

interface LineupRow {
  match_id: string;
  season: number;
  person_id: string | null;
  person_key: string;
  name: string;
  role: "start" | "bench";
}

interface Person {
  name: string;
  personId: string | null;
  personKey: string;
}

export function computeTeammates(db: Db, who: PlayerIdentity, options: PartnerOptions = {}): Teammates {
  const [where, value] = whoSql(who, "a");
  const competitions = competitionSql(options);
  // Alle oppstillingsrader i kampene der spilleren står i oppstillingen.
  const rows = all<LineupRow>(
    db,
    `WITH mine AS (
       SELECT DISTINCT a.match_id FROM core_appearances a
         JOIN matches m ON m.match_id = a.match_id
        WHERE ${where} AND ${PLAYED_SQL.replace("status", "m.status")} AND ${competitions}
     )
     SELECT a.match_id, a.season, a.person_id, a.person_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = a.person_id), a.name) AS name, a.role
       FROM core_appearances a WHERE a.match_id IN (SELECT match_id FROM mine)`,
    value,
  );
  if (rows.length === 0) return { teammates: [], matchesWithLineup: 0 };

  // Hvem som har en egen hendelse i kampene: da var de på banen.
  const active = new Set(
    all<{ match_id: string; person_id: string | null; person_key: string }>(
      db,
      `SELECT DISTINCT match_id, person_id, person_key FROM core_event_people
        WHERE match_id IN (SELECT value FROM json_each(?))`,
      JSON.stringify([...new Set(rows.map((r) => r.match_id))]),
    ).map((r) => `${r.match_id}|${ident(r.person_id, r.person_key)}`),
  );
  const played = (r: LineupRow) =>
    r.role === "start" || active.has(`${r.match_id}|${ident(r.person_id, r.person_key)}`);

  const self = "personId" in who ? who.personId : `key:${who.personKey}`;
  const byMatch = new Map<string, LineupRow[]>();
  for (const r of rows) byMatch.set(r.match_id, [...(byMatch.get(r.match_id) ?? []), r]);

  const people = new Map<string, Person>();
  const tally = new Map<string, Omit<Teammate, "name" | "url" | "personId">>();
  let matchesWithLineup = 0;
  for (const lineup of byMatch.values()) {
    const me = lineup.find((r) => ident(r.person_id, r.person_key) === self);
    if (!me || !played(me)) continue;
    matchesWithLineup += 1;
    const seen = new Set<string>([self]);
    for (const r of lineup) {
      const id = ident(r.person_id, r.person_key);
      if (seen.has(id) || !played(r)) continue;
      seen.add(id);
      people.set(id, { name: r.name, personId: r.person_id, personKey: r.person_key });
      const t = tally.get(id) ?? { matches: 0, starts: 0, firstSeason: r.season, lastSeason: r.season };
      t.matches += 1;
      if (r.role === "start" && me.role === "start") t.starts += 1;
      t.firstSeason = Math.min(t.firstSeason, r.season);
      t.lastSeason = Math.max(t.lastSeason, r.season);
      tally.set(id, t);
    }
  }

  const toUrl = playerUrls(db);
  const teammates = [...tally.entries()]
    .map(([id, t]) => {
      const p = people.get(id)!;
      return { name: p.name, url: toUrl(p.personId, p.personKey), personId: p.personId, ...t };
    })
    .sort((a, b) => b.matches - a.matches || b.starts - a.starts || a.name.localeCompare(b.name, "nb"));
  return {
    teammates: options.limit === undefined ? teammates : teammates.slice(0, options.limit),
    matchesWithLineup,
  };
}

interface GoalRow {
  season: number;
  scorer_id: string | null;
  scorer_key: string;
  scorer_name: string;
  assist_id: string | null;
  assist_key: string | null;
  assist_name: string | null;
}

export function computeGoalPartners(db: Db, who: PlayerIdentity, options: PartnerOptions = {}): GoalPartners {
  const competitions = competitionSql(options);
  // Alle AaFK-mål i utvalget med scorer og eventuell målgivende, koblet til personer.
  const goals = all<GoalRow>(
    db,
    `SELECT s.season,
            s.person_id AS scorer_id, s.person_key AS scorer_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = s.person_id), s.name) AS scorer_name,
            x.person_id AS assist_id, x.person_key AS assist_key,
            coalesce((SELECT p.name FROM people p WHERE p.id = x.person_id), x.name) AS assist_name
       FROM core_event_people s
       JOIN match_events e ON e.match_id = s.match_id AND e.event_index = s.event_index
       JOIN matches m ON m.match_id = s.match_id
       LEFT JOIN core_event_people x
         ON x.match_id = s.match_id AND x.event_index = s.event_index AND x.field = 'assist'
      WHERE s.field = 'player' AND e.event_type IN ('goal', 'penalty_goal') AND e.team = 'aafk'
        AND ${PLAYED_SQL.replace("status", "m.status")} AND ${competitions}`,
  );

  const self = "personId" in who ? who.personId : `key:${who.personKey}`;
  const people = new Map<string, Person>();
  const tally = new Map<string, Omit<GoalPartner, "name" | "url" | "personId">>();
  const bump = (id: string, person: Person, season: number, field: "assistsTo" | "assistsFrom") => {
    people.set(id, person);
    const t = tally.get(id) ?? { assistsTo: 0, assistsFrom: 0, firstSeason: season, lastSeason: season };
    t[field] += 1;
    t.firstSeason = Math.min(t.firstSeason, season);
    t.lastSeason = Math.max(t.lastSeason, season);
    tally.set(id, t);
  };

  let scored = 0;
  let withAssist = 0;
  let assists = 0;
  for (const g of goals) {
    const scorer = ident(g.scorer_id, g.scorer_key);
    const assister = g.assist_key === null ? null : ident(g.assist_id, g.assist_key);
    if (scorer === self) {
      scored += 1;
      if (assister !== null) {
        withAssist += 1;
        if (assister !== self) {
          bump(assister, { name: g.assist_name!, personId: g.assist_id, personKey: g.assist_key! }, g.season, "assistsFrom");
        }
      }
    } else if (assister === self) {
      assists += 1;
      bump(scorer, { name: g.scorer_name, personId: g.scorer_id, personKey: g.scorer_key }, g.season, "assistsTo");
    }
  }

  const toUrl = playerUrls(db);
  const partners = [...tally.entries()]
    .map(([id, t]) => {
      const p = people.get(id)!;
      return { name: p.name, url: toUrl(p.personId, p.personKey), personId: p.personId, ...t };
    })
    .sort((a, b) =>
      b.assistsTo + b.assistsFrom - (a.assistsTo + a.assistsFrom) || a.name.localeCompare(b.name, "nb"));
  return {
    partners: options.limit === undefined ? partners : partners.slice(0, options.limit),
    goals: scored,
    goalsWithAssist: withAssist,
    assists,
  };
}

export function getTeammates(who: PlayerIdentity, options: PartnerOptions = {}): Teammates {
  const db = open();
  try {
    return computeTeammates(db, who, options);
  } finally {
    db.close();
  }
}

export function getGoalPartners(who: PlayerIdentity, options: PartnerOptions = {}): GoalPartners {
  const db = open();
  try {
    return computeGoalPartners(db, who, options);
  } finally {
    db.close();
  }
}
