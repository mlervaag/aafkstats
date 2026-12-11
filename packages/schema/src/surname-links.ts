import { toAafkPerspective } from "./derive.js";
import { eventLinkIndex, ourEventPeople, type EventPersonField } from "./event-people.js";
import { personKey } from "./identity.js";
import type { Archive } from "./load.js";
import type { Match } from "./match.js";
import { personIndex } from "./person-index.js";

/**
 * Hvem et etternavn i en kamps hendelser hører til, der arkivet har et
 * holdepunkt for det.
 *
 * ## Problemet
 *
 * Referatene fra før 1970-tallet skriver ofte bare etternavnet: «Mål:
 * Nedregård 2, Finsnes». Etternavnet kan høre til flere personer i klubbens
 * historie, så navnet alene kobles ikke (se `person-index.ts`). Målene ble
 * dermed stående på et navn i stedet for på spilleren.
 *
 * ## Holdepunktet
 *
 * En spiller er kjent i en sesong når hele navnet står i en oppstilling eller en
 * hendelse det året, eller personfila har en spillerrolle som dekker året. Et
 * etternavn i en hendelse kobles til en personfil bare når nøyaktig én kjent
 * spiller med det etternavnet var i klubben da:
 *
 * - sesongen ligger innenfor perioden spilleren er kjent fra, og
 * - spilleren er nevnt med fullt navn høyst {@link NEARBY} sesonger unna.
 *
 * Alle med samme etternavn som er nevnt høyst {@link NEARBY} sesonger unna,
 * eller hvis periode dekker sesongen, regnes som kandidater, også om de bare
 * er nevnt én gang. Er det to kandidater, eller ingen, kobles ingenting. Det samme gjelder når
 * den ene kandidaten ikke har personfil: koblingen peker alltid på en fil.
 *
 * Svaret er et forslag med begrunnelse. `data:surname-links --write` fører det
 * på personfila som `matchEvents`, med begrunnelsen i `basis`. Kampfila står
 * urørt med navnet kilden skrev. Hendelser som allerede er koblet, hoppes over.
 */

/** Hvor mange sesonger unna det fulle navnet må være nevnt. */
export const NEARBY = 3;

export interface SurnameLink {
  matchId: string;
  file?: string;
  season: number;
  eventIndex: number;
  field: EventPersonField;
  name: string;
  personId: string;
  personName: string;
  /** Sesongene spilleren er kjent fra, nærmest først, høyst fem. */
  evidence: number[];
  /** Begrunnelsen slik den føres på personfila. */
  basis: string;
}

export interface SurnameSkip {
  matchId: string;
  season: number;
  eventIndex: number;
  field: EventPersonField;
  name: string;
  reason: "ingen kandidat" | "flere kandidater" | "kandidaten har ingen personfil";
  candidates: string[];
}

export interface SurnameLinkReport {
  links: SurnameLink[];
  skipped: SurnameSkip[];
}

const words = (name: string) => personKey(name).split(" ").filter(Boolean);

function ourLineupNames(match: Match): string[] {
  const side = toAafkPerspective(match).isHome ? "home" : "away";
  const lineup = match.lineups?.[side];
  return lineup ? [...lineup.starters, ...lineup.subs] : [];
}

interface Known {
  /** Personfil, eller `null` for et fullt navn uten fil. */
  personId: string | null;
  label: string;
  seasons: Set<number>;
}

export function proposeSurnameLinks(
  archive: Pick<Archive, "matches" | "people"> & { matches: (Match & { file?: string })[] },
): SurnameLinkReport {
  const index = personIndex(archive.people);
  const eventLinks = eventLinkIndex(archive.people);
  const played = archive.matches.filter((m) => m.status === "played" || m.status === "awarded");

  // Etternavn → kjente spillere med de sesongene de er nevnt med fullt navn.
  const known = new Map<string, Map<string, Known>>();
  const mention = (surname: string, who: string, personId: string | null, label: string, season: number) => {
    const bySurname = known.get(surname) ?? new Map<string, Known>();
    const entry = bySurname.get(who) ?? { personId, label, seasons: new Set<number>() };
    entry.seasons.add(season);
    bySurname.set(who, entry);
    known.set(surname, bySurname);
  };
  const mentionName = (name: string, season: number, explicitId?: string) => {
    const w = words(name);
    if (w.length < 2 && explicitId === undefined) return;
    const person = explicitId ? archive.people.find((p) => p.id === explicitId) : index.find(name, season);
    const surname = w.at(-1)!;
    if (person) mention(surname, person.id, person.id, person.name, season);
    else mention(surname, `key:${w.join(" ")}`, null, name, season);
  };
  for (const match of played) {
    const season = match.competition.season;
    for (const name of ourLineupNames(match)) mentionName(name, season);
    for (const e of ourEventPeople(match)) if (words(e.name).length > 1) mentionName(e.name, season);
  }
  for (const person of archive.people) {
    for (const role of person.roles) {
      if (role.category !== "player" || !role.from) continue;
      const from = Number(String(role.from).slice(0, 4));
      const to = role.to ? Number(String(role.to).slice(0, 4)) : from;
      const surname = words(person.name).at(-1);
      if (!surname || !Number.isFinite(from) || !Number.isFinite(to)) continue;
      for (let s = from; s <= to; s += 1) mention(surname, person.id, person.id, person.name, s);
    }
  }

  const links: SurnameLink[] = [];
  const skipped: SurnameSkip[] = [];
  for (const match of played) {
    const season = match.competition.season;
    for (const e of ourEventPeople(match, eventLinks)) {
      const w = words(e.name);
      if (w.length !== 1 || e.personId !== undefined || index.find(e.name, season)) continue;
      const candidates = [...(known.get(w[0]!)?.values() ?? [])].filter((k) => {
        const seasons = [...k.seasons];
        const inside = Math.min(...seasons) <= season && season <= Math.max(...seasons);
        const near = seasons.some((s) => Math.abs(s - season) <= NEARBY);
        return inside || near;
      });
      // Kandidaten som kobles, må både dekke sesongen og være nevnt i nærheten.
      const base = { matchId: match.id, season, eventIndex: e.eventIndex, field: e.field, name: e.name };
      if (candidates.length !== 1) {
        skipped.push({
          ...base,
          reason: candidates.length === 0 ? "ingen kandidat" : "flere kandidater",
          candidates: candidates.map((c) => c.label).sort((a, b) => a.localeCompare(b, "nb")),
        });
        continue;
      }
      const only = candidates[0]!;
      const onlySeasons = [...only.seasons];
      const covers = Math.min(...onlySeasons) <= season && season <= Math.max(...onlySeasons)
        && onlySeasons.some((s) => Math.abs(s - season) <= NEARBY);
      if (!covers) {
        skipped.push({ ...base, reason: "ingen kandidat", candidates: [only.label] });
        continue;
      }
      if (only.personId === null) {
        skipped.push({ ...base, reason: "kandidaten har ingen personfil", candidates: [only.label] });
        continue;
      }
      const evidence = [...only.seasons]
        .sort((a, b) => Math.abs(a - season) - Math.abs(b - season) || a - b)
        .slice(0, 5);
      links.push({
        ...base,
        ...(match.file === undefined ? {} : { file: match.file }),
        personId: only.personId,
        personName: only.label,
        evidence,
        basis: `Eneste ${e.name} i klubben ${season}; kjent med fullt navn ${formatSeasons(evidence)}`,
      });
    }
  }
  return { links, skipped };
}

/** «1949, 1950 og 1952» i stigende rekkefølge. */
function formatSeasons(seasons: number[]): string {
  const sorted = [...seasons].sort((a, b) => a - b).map(String);
  return sorted.length < 2 ? sorted.join("") : `${sorted.slice(0, -1).join(", ")} og ${sorted.at(-1)}`;
}

/**
 * Fører koblingene på personfilas tekst som `matchEvents`, og lar resten av
 * fila stå tegn for tegn som før. Finnes lista, må den stå sist i fila; nye
 * innslag legges til bakerst i den.
 */
export function appendMatchEvents(
  text: string,
  links: Pick<SurnameLink, "matchId" | "eventIndex" | "field" | "name" | "basis">[],
): string {
  const quote = (value: string) => JSON.stringify(value);
  const items = links.flatMap((link) => [
    `  - match: ${link.matchId}`,
    `    event: ${link.eventIndex}`,
    ...(link.field === "player" ? [] : [`    field: ${link.field}`]),
    `    name: ${quote(link.name)}`,
    `    basis: ${quote(link.basis)}`,
  ]);
  const body = text.endsWith("\n") ? text.slice(0, -1) : text;
  const lines = body.split("\n");
  const start = lines.findIndex((line) => line === "matchEvents:");
  if (start === -1) return `${[...lines, "matchEvents:", ...items].join("\n")}\n`;
  const after = lines.slice(start + 1).findIndex((line) => line !== "" && !line.startsWith(" "));
  if (after !== -1) throw new Error("«matchEvents:» må stå sist i personfila");
  return `${[...lines, ...items].join("\n")}\n`;
}
