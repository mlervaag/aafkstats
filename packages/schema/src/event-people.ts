import { toAafkPerspective } from "./derive.js";
import { isLongerNameForm, personKey, preferredPersonName } from "./identity.js";
import type { Archive } from "./load.js";
import type { Match, MatchEvent, StaffRole } from "./match.js";
import { personIndex } from "./person-index.js";
import type { Person } from "./person.js";

/**
 * Hvilke navn i en kamps hendelser som er AaFKs egne spillere.
 *
 * ## Hvorfor dette finnes
 *
 * Personstatistikken ble bygget fra lagoppstillingene, og de finnes i praksis
 * fra 1980. Målscorerne står derimot i referatene helt fra 1950-tallet. Uten en
 * kobling fra hendelse til person telte ikke Arne Finsnes' 59 mål på Arne
 * Finsnes, og en toppscorerliste ville stått uten ham.
 *
 * Regelen ligger her, ett sted, fordi både byggesteget og rapporten over
 * ukoblede målscorere må svare likt på hvem som var «vår».
 *
 * ## Selvmål
 *
 * Et selvmål står på laget som fikk målet. Et selvmål ført på motstanderen ble
 * altså laget av en av våre, og et selvmål ført på oss av en av deres.
 */
export type EventPersonField = "player" | "assist" | "player_off";

export interface EventPerson {
  matchId: string;
  season: number;
  date: string;
  eventIndex: number;
  field: EventPersonField;
  type: MatchEvent["type"];
  name: string;
  /** Personfila som har gjort krav på akkurat denne hendelsen (`matchEvents`). Går foran navneoppslaget. */
  personId?: string;
}

const PLACEHOLDERS = new Set(["", "tbd", "tba", "ukjent", "unknown", "nn"]);

/**
 * Sant når navnet ikke er et navn, men noe kilden eller innhøstingen har satt i
 * stedet for et.
 *
 * `<TBD>` står på to mål fra 2026. Uten dette ble den en egen spiller med to mål,
 * i målscorerlista og på /spillere.
 */
export function isPlaceholderName(name: string | undefined): boolean {
  return name === undefined || PLACEHOLDERS.has(name.replace(/[<>.?\s]/g, "").toLowerCase());
}

const linkKey = (matchId: string, eventIndex: number, field: EventPersonField) => `${matchId}|${eventIndex}|${field}`;

/** Hendelse → personfil, fra personfilenes `matchEvents`. */
export function eventLinkIndex(people: Pick<Person, "id" | "matchEvents">[]): Map<string, string> {
  const links = new Map<string, string>();
  for (const person of people) {
    for (const link of person.matchEvents ?? []) links.set(linkKey(link.match, link.event, link.field), person.id);
  }
  return links;
}

export function isOurEvent(match: Match, event: MatchEvent): boolean {
  const ourSide = toAafkPerspective(match).isHome ? "home" : "away";
  return event.type === "own_goal" ? event.team !== ourSide : event.team === ourSide;
}

const CARDS = new Set<MatchEvent["type"]>(["yellow_card", "second_yellow_card", "red_card"]);

/**
 * Om hendelsen gjelder noen i støtteapparatet og ikke en spiller.
 *
 * Dommeren kan gi kort til treneren. Kilden fører kortet som andre kort, med
 * trenerens navn som `player`, og uten denne regelen fikk Kjetil Rekdal spilte
 * kamper for AaFK i 2025 og 2026 fordi han fikk gult kort på sidelinja.
 *
 * Det eksplisitte `staff`-feltet går foran. Uten det regnes et kort som
 * trenerens når navnet er lagets `coach` i oppstillingen, og ikke står blant
 * de elleve, på benken eller som innbytter. Kravet om at troppen er kjent
 * holder spillende trenere (som Hallgeir Austnes på 1980-tallet) utenfor: står
 * de i troppen, var det spilleren som fikk kortet.
 */
export function eventStaffRole(match: Match, event: MatchEvent): StaffRole | undefined {
  if (event.staff) return event.staff;
  if (!CARDS.has(event.type) || !event.player) return undefined;
  const lineup = match.lineups?.[event.team];
  if (!lineup?.coach || lineup.starters.length === 0) return undefined;
  const key = personKey(event.player);
  if (personKey(lineup.coach) !== key) return undefined;
  const inSquad = [...lineup.starters, ...lineup.subs].some((name) => personKey(name) === key)
    || match.events.some((other) => other.type === "substitution" && other.team === event.team
      && other.player !== undefined && personKey(other.player) === key);
  return inSquad ? undefined : "coach";
}

/**
 * Alle navngitte AaFK-spillere i kampens hendelser, i hendelsesrekkefølge.
 * Med `links` (fra {@link eventLinkIndex}) får hendelser en personfil har
 * gjort krav på, `personId`.
 */
export function ourEventPeople(match: Match, links?: Map<string, string>): EventPerson[] {
  const out: EventPerson[] = [];
  match.events.forEach((event, eventIndex) => {
    if (!isOurEvent(match, event)) return;
    // Trenere og andre på benken er ikke spillere, og et kort til dem skal ikke
    // gi spilte kamper. Kortet står fortsatt på kampen.
    if (eventStaffRole(match, event)) return;
    const base = { matchId: match.id, season: match.competition.season, date: match.date, eventIndex, type: event.type };
    const push = (field: EventPersonField, name: string | undefined) => {
      if (name === undefined || isPlaceholderName(name)) return;
      const personId = links?.get(linkKey(match.id, eventIndex, field));
      out.push({ ...base, field, name, ...(personId === undefined ? {} : { personId }) });
    };
    push("player", event.player);
    push("assist", event.assist);
    push("player_off", event.playerOff);
  });
  return out;
}

const SCORING = new Set(["goal", "penalty_goal"]);

/** Et navn i målscorerlistene som ingen personfil dekker. */
export interface UnlinkedScorer {
  personKey: string;
  /** Skrivemåten som vises, valgt med samme regel som stallen. */
  name: string;
  /** Alle skrivemåtene kildene bruker. */
  spellings: string[];
  goals: number;
  firstSeason: number;
  lastSeason: number;
  /** Kamper med mål, eldste først. Nok til å slå opp kilden. */
  matchIds: string[];
  /** Bare ett ord: et etternavn, som kan høre til flere personer. */
  surnameOnly: boolean;
  /**
   * Personfiler som kan være samme person: samme etternavn, eller et lengre
   * navn med de samme ordene. Forslag til et menneske, aldri en kobling.
   */
  candidates: { id: string; name: string }[];
  /**
   * Andre ukoblede navn i rapporten som kan være samme person: et kortere eller
   * lengre navn med de samme ordene, eller samme etternavn når ett av dem bare
   * er et etternavn. «Bugge Aarøe» og «Leif Bugge Aarøe» er et eksempel.
   */
  relatedNames: string[];
}

export interface UnlinkedScorerReport {
  /** AaFK-mål med navngitt målscorer (selvmål ikke medregnet). */
  namedGoals: number;
  /** Av dem: koblet til en personfil. */
  linkedGoals: number;
  /** AaFK-mål der kilden ikke oppgir målscorer. */
  anonymousGoals: number;
  unlinked: UnlinkedScorer[];
}

function words(name: string): string[] {
  return personKey(name).split(" ").filter(Boolean);
}

function candidatesFor(key: string, people: Person[]): { id: string; name: string }[] {
  const own = key.split(" ").filter(Boolean);
  const surname = own.at(-1);
  if (surname === undefined) return [];
  return people
    .filter((person) =>
      [person.name, ...person.names].some((written) => {
        const theirs = words(written);
        if (theirs.at(-1) !== surname) return false;
        // Ett ord: alle med samme etternavn er kandidater. Flere ord: bare et
        // lengre navn med de samme ordene, ellers blir hver Hansen en kandidat.
        return own.length === 1 || own.every((word) => theirs.includes(word));
      }),
    )
    .map((person) => ({ id: person.id, name: person.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "nb"));
}

/** AaFK-målscorere som ikke er koblet til noen personfil, flest mål først. */
export function unlinkedScorers(archive: Pick<Archive, "matches" | "people">): UnlinkedScorerReport {
  const index = personIndex(archive.people);
  const links = eventLinkIndex(archive.people);
  const played = archive.matches.filter((m) => m.status === "played" || m.status === "awarded");

  let namedGoals = 0;
  let linkedGoals = 0;
  let anonymousGoals = 0;
  interface Group { spellings: Map<string, number>; goals: number; seasons: number[]; matches: { id: string; date: string }[] }
  const groups = new Map<string, Group>();

  for (const match of played) {
    for (const event of match.events) {
      if (!SCORING.has(event.type) || !isOurEvent(match, event)) continue;
      if (isPlaceholderName(event.player)) {
        anonymousGoals += 1;
        continue;
      }
    }
    for (const person of ourEventPeople(match, links)) {
      if (person.field !== "player" || !SCORING.has(person.type)) continue;
      namedGoals += 1;
      if (person.personId !== undefined || index.find(person.name, person.season)) {
        linkedGoals += 1;
        continue;
      }
      const key = personKey(person.name);
      const group: Group = groups.get(key) ?? { spellings: new Map(), goals: 0, seasons: [], matches: [] };
      group.spellings.set(person.name, (group.spellings.get(person.name) ?? 0) + 1);
      group.goals += 1;
      group.seasons.push(person.season);
      if (!group.matches.some((m) => m.id === person.matchId)) group.matches.push({ id: person.matchId, date: person.date });
      groups.set(key, group);
    }
  }

  const unlinked = [...groups].map(([key, group]): UnlinkedScorer => ({
    personKey: key,
    name: preferredPersonName([...group.spellings].map(([name, count]) => ({ name, count }))),
    spellings: [...group.spellings.keys()].sort((a, b) => a.localeCompare(b, "nb")),
    goals: group.goals,
    firstSeason: Math.min(...group.seasons),
    lastSeason: Math.max(...group.seasons),
    matchIds: group.matches.sort((a, b) => a.date.localeCompare(b.date)).map((m) => m.id),
    surnameOnly: key.split(" ").filter(Boolean).length === 1,
    candidates: candidatesFor(key, archive.people),
    relatedNames: [],
  }));
  for (const scorer of unlinked) {
    const surname = scorer.personKey.split(" ").at(-1);
    scorer.relatedNames = unlinked
      .filter((other) => other !== scorer)
      .filter((other) =>
        isLongerNameForm(scorer.name, other.name)
        || isLongerNameForm(other.name, scorer.name)
        || ((scorer.surnameOnly || other.surnameOnly) && other.personKey.split(" ").at(-1) === surname))
      .map((other) => other.name)
      .sort((a, b) => a.localeCompare(b, "nb"));
  }
  unlinked.sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, "nb"));

  return { namedGoals, linkedGoals, anonymousGoals, unlinked };
}
