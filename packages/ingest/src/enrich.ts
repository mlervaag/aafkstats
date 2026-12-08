import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { stringify } from "yaml";
import { match as matchSchema } from "@aafkstats/schema";
import type { Match, MatchEvent } from "@aafkstats/schema";
import type { Archive } from "@aafkstats/schema/load";

/**
 * Berikelse av kamper som finnes: fyll det som står tomt, la resten være.
 *
 * `reconcile()` eier opprettelsen av kamper, og der har hver kamp én kilde. Her
 * er utgangspunktet motsatt: kampen finnes, identiteten er avgjort, og en
 * annen kilde vet noe den første ikke visste. Da er regelen enkel og den samme
 * for alle kilder:
 *
 * - et tomt felt fylles, og kilden føres for akkurat det feltet
 * - et felt med verdi røres ikke
 * - sier kilden noe annet enn det som står, meldes det som avvik
 *
 * Uenighet om tilskuertall og dommer føres i kampens `conflicts[]`, uavgjort,
 * med begge verdiene og hvem som sa hva. Arkivet velger ikke side: verdien som
 * sto der blir stående, og konflikten sier at en annen kilde mener noe annet.
 *
 * To slags avvik føres ikke som konflikt, bare i rapporten. Baner, fordi de
 * fleste avvikene der er to ID-er for samme bane. Og navn som bare er skrevet
 * ulikt («Edvardsen» og «Edvartsen»), fordi det er en skrivemåte å rette og
 * ikke en uenighet om hvem som dømte.
 */

export type ArchiveMatch = Archive["matches"][number];

/** Det en kilde vet om én kamp, i arkivets egne enheter. */
export interface MatchFacts {
  homeHalfTime?: number;
  awayHalfTime?: number;
  /** Banenavnet slik kilden skriver det. Slås opp mot arkivets baner. */
  venue?: string;
  attendance?: number;
  referee?: string;
  /** Føres bare inn i en kamp uten hendelser. */
  events?: MatchEvent[];
}

export interface EnrichmentReport {
  conflicts: string[];
  spellings: string[];
  unknownVenues: Map<string, number>;
  /** Målrekker som er like på alt unntatt minuttet. Meldes, føres ikke. */
  minutes: string[];
}

export interface PlannedEnrichment {
  match: ArchiveMatch;
  url: string;
  fields: string[];
  /** Felt der kilden er uenig med det som står, ført i `conflicts[]`. */
  conflictFields: string[];
  /** Egen kildenote for denne kampen, når den sier mer enn kjøringens felles note. */
  note?: string;
  apply: (target: ArchiveMatch) => void;
}

export function newEnrichmentReport(): EnrichmentReport {
  return { conflicts: [], spellings: [], unknownVenues: new Map(), minutes: [] };
}

/**
 * Banen i arkivet et kildenavn peker på.
 *
 * Kildene skriver «Kråmyra» i én runde og «Kråmyra stadion» i neste, og
 * arkivet har «Kråmyra stadion». Det eneste som strykes er selve ordet
 * «stadion», og bare et entydig treff teller. En bane arkivet ikke kjenner,
 * blir stående tom og listet i rapporten — å opprette baner hører ikke hjemme
 * i en berikelse.
 */
export function resolveVenue(archive: Archive, name: string): string | undefined {
  const key = (value: string) => value.toLowerCase().replace(/\s+stadion$/u, "").replace(/\s+/g, " ").trim();
  const wanted = key(name);
  const hits = archive.venues.filter((venue) =>
    [venue.name, ...venue.names.map((entry) => entry.name)].some((form) => key(form) === wanted),
  );
  return hits.length === 1 ? hits[0]!.id : undefined;
}

/** Navnet slik en kilde uten æ, ø og å ville skrevet det. */
export function foldNordic(name: string): string {
  return name.toLowerCase().replace(/ø/g, "oe").replace(/å/g, "aa").replace(/æ/g, "ae");
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}

/**
 * Samme person, skrevet ulikt?
 *
 * «Doevle» og «Døvle», «Svein-Erik Edvardsen» og «Svein Erik Edvartsen»,
 * «Sivert Amland» og «Sivert Oeksnes Amland». Regelen er snever med vilje: to
 * tegn fra hverandre, eller det ene navnet er det andre uten et mellomnavn.
 * «Ken Henry Johnsen» og «Kim André Johnsen» er to dommere, og skal forbli det.
 */
export function sameNameWrittenDifferently(a: string, b: string): boolean {
  // «Guðmundsson» og «Gudmundsson», «M'Baye» og «Mbaye», «André» og «Andre»:
  // tegn norske aviser skriver om eller dropper, er ikke en annen person.
  const norm = (value: string) => foldNordic(value)
    .replace(/ð/g, "d").replace(/þ/g, "th")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`´]/g, "")
    .replace(/[-.]/g, " ").replace(/\s+/g, " ").trim();
  const left = norm(a);
  const right = norm(b);
  if (left === right) return true;
  if (editDistance(left, right) <= 2) return true;
  const leftTokens = left.split(" ");
  const rightTokens = right.split(" ");
  // «Hans J. Andersen» og «Hans Jørgen Andersen»: samme antall navn, og der de
  // skiller seg, er det ene forbokstaven til det andre.
  if (leftTokens.length === rightTokens.length && leftTokens.length >= 3
    && leftTokens[0] === rightTokens[0] && leftTokens.at(-1) === rightTokens.at(-1)
    && leftTokens.every((token, index) => {
      const other = rightTokens[index]!;
      return token === other || (token.length === 1 && other.startsWith(token)) || (other.length === 1 && token.startsWith(other));
    })) return true;
  const [short, long] = leftTokens.length <= rightTokens.length ? [leftTokens, rightTokens] : [rightTokens, leftTokens];
  return short.length >= 2
    && short[0] === long[0]
    && short[short.length - 1] === long[long.length - 1]
    && short.every((token) => long.includes(token));
}

const GOAL_TYPES = new Set(["goal", "own_goal", "penalty_goal"]);

/** Målrekka som én linje: «12 Navn (h), 45+2 str. Navn (b), 70 selvmål Navn (h)». */
export function goalLine(events: MatchEvent[]): string {
  return events
    .filter((event) => GOAL_TYPES.has(event.type))
    .map((event) => {
      const minute = event.minute === undefined ? "?" : `${event.minute}${event.stoppage ? `+${event.stoppage}` : ""}`;
      const kind = event.type === "penalty_goal" ? "str. " : event.type === "own_goal" ? "selvmål " : "";
      return `${minute} ${kind}${event.player ?? "ukjent"} (${event.team === "home" ? "h" : "b"})`;
    })
    .join(", ");
}

/**
 * En kortere form av samme navn: «Tenden» for «Steinar Tenden», eller «Pablo
 * Herrera» for «Pablo Herrera Barrantes», der avisa dropper det siste av to
 * etternavn. Et etternavn alene er en opplysning som mangler, som et mål uten
 * navn, ikke en annen målscorer. Regelen brukes bare i målrekka, der målene
 * alt er paret på lag og rekkefølge.
 */
function shorterFormOfName(a: string, b: string): boolean {
  const tokens = (value: string) => foldNordic(value).split(/\s+/).filter(Boolean);
  const [short, long] = [tokens(a), tokens(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  if (short.length === 0 || long.length <= short.length) return false;
  if (short.length === 1) return short[0] === long.at(-1);
  return short.every((token, index) => long[index] === token);
}

/**
 * Hvordan to målrekker for samme kamp skiller seg.
 *
 * «scorer» når de er uenige om hvem som scoret, for hvilket lag, om det var
 * straffe eller selvmål, eller hvor mange mål som er ført. «minute» når alt
 * det er likt og bare minuttene spriker. To aviser har hver sin klokke, og ett
 * til tre minutters avvik er vanlig; det er ikke en uenighet om hva som
 * skjedde.
 */
export function compareGoals(a: MatchEvent[], b: MatchEvent[]): "same" | "minute" | "scorer" {
  const goals = (events: MatchEvent[], team: string) =>
    events.filter((event) => GOAL_TYPES.has(event.type) && event.team === team);
  let minuteOnly = false;
  for (const team of ["home", "away"]) {
    const left = goals(a, team);
    const right = goals(b, team);
    if (left.length !== right.length) return "scorer";
    // Målene pares i rekkefølgen de står. Rekkefølgen innen laget er den
    // samme i to aviser selv når minuttene ikke er det.
    for (const [index, goal] of left.entries()) {
      const other = right[index]!;
      if (goal.type !== other.type) return "scorer";
      // Et mål uten navn hos den ene er en opplysning som mangler, ikke en
      // uenighet. Selvmål står ofte uten navn i resultatboksene.
      const samePlayer = goal.player === undefined || other.player === undefined
        || goal.player === other.player
        || sameNameWrittenDifferently(goal.player, other.player)
        || shorterFormOfName(goal.player, other.player);
      if (!samePlayer) return "scorer";
      if (goal.minute !== other.minute || (goal.stoppage ?? 0) !== (other.stoppage ?? 0)) minuteOnly = true;
    }
  }
  return minuteOnly ? "minute" : "same";
}

/** Kildeoppføringen som står for feltet i dag, om noen gjør det. */
function providerOf(target: ArchiveMatch, field: string): ArchiveMatch["providers"][number] | undefined {
  return [...target.providers].reverse().find((entry) => entry.fields.includes(field));
}

/**
 * Hva som kan fylles i én kamp, og hva som spriker.
 *
 * `source` er navnet som står i avviksmeldingene: «RSSSF», «Wikipedia».
 */
export function planEnrichment(
  archive: Archive,
  target: ArchiveMatch,
  facts: MatchFacts,
  url: string,
  source: string,
  report: EnrichmentReport,
  providerId?: string,
): PlannedEnrichment | undefined {
  const fields: string[] = [];
  const conflictFields: string[] = [];
  const steps: ((match: ArchiveMatch) => void)[] = [];
  const label = target.id;

  // Fører uenigheten på kampen når vi vet hvem som sa det som står der. Uten
  // det ville konflikten hatt en verdi uten kilde, og da er den ikke
  // etterprøvbar. Kommer en tredje kilde med en tredje verdi, legges den til
  // konflikten som finnes.
  const recordConflict = (field: string, existing: string | number, incoming: string | number): void => {
    const owner = providerOf(target, field);
    if (!providerId || !owner) return;
    // Samme leverandør er ikke det samme som samme kilde: Nasjonalbiblioteket
    // står for både Dagsavisen og Sunnmørsposten. Bare samme dokument lest på
    // nytt er ingen uenighet. To aviser som spriker er det, og da må det stå
    // hvilket dokument hver verdi kom fra, siden leverandøren er lik.
    const sameProvider = owner.providerId === providerId;
    if (sameProvider && owner.url === url) return;
    // Verdien er kjent også når konflikten den sto i er avgjort. Ellers ville
    // neste kjøring av samme kilde åpnet en avgjort sak på nytt.
    const known = target.conflicts.some((entry) =>
      entry.field === field && entry.values.some((value) => value.value === incoming));
    if (known) return;
    const said = { value: incoming, providerId, ...(sameProvider ? { note: `${source}: ${url}` } : {}) };
    conflictFields.push(field);
    steps.push((match) => {
      const current = match.conflicts.find((entry) => entry.field === field && entry.decision === "unresolved");
      if (current) {
        current.values.push(said);
        return;
      }
      match.conflicts.push({
        field,
        values: [
          { value: existing, providerId: owner.providerId, ...(sameProvider && owner.url ? { note: owner.url } : {}) },
          said,
        ],
        resolved: false,
        decision: "unresolved",
        locked: false,
        note: "Arkivet bruker verdien som sto der først. Ingen har tatt stilling til hvilken som er riktig.",
      });
    });
  };

  if (facts.homeHalfTime !== undefined && facts.awayHalfTime !== undefined) {
    const home = facts.homeHalfTime;
    const away = facts.awayHalfTime;
    if (target.home.halfTimeScore === null && target.away.halfTimeScore === null) {
      fields.push("home.halfTimeScore", "away.halfTimeScore");
      steps.push((match) => { match.home.halfTimeScore = home; match.away.halfTimeScore = away; });
    } else if (target.home.halfTimeScore !== home || target.away.halfTimeScore !== away) {
      report.conflicts.push(
        `${label}: pause ${target.home.halfTimeScore}-${target.away.halfTimeScore} i arkivet, ${home}-${away} hos ${source}`,
      );
    }
  }

  if (facts.venue) {
    const venueId = resolveVenue(archive, facts.venue);
    if (!venueId) {
      if (target.venueId === undefined) {
        report.unknownVenues.set(facts.venue, (report.unknownVenues.get(facts.venue) ?? 0) + 1);
      }
    } else if (target.venueId === undefined) {
      fields.push("venueId");
      steps.push((match) => { match.venueId = venueId; });
    } else if (target.venueId !== venueId) {
      report.conflicts.push(`${label}: bane ${target.venueId} i arkivet, ${venueId} («${facts.venue}») hos ${source}`);
    }
  }

  if (facts.attendance !== undefined) {
    const attendance = facts.attendance;
    if (target.attendance === undefined) {
      fields.push("attendance");
      steps.push((match) => { match.attendance = attendance; });
    } else if (target.attendance !== attendance) {
      report.conflicts.push(`${label}: tilskuere ${target.attendance} i arkivet, ${attendance} hos ${source}`);
      recordConflict("attendance", target.attendance, attendance);
    }
  }

  if (facts.referee) {
    const referee = facts.referee;
    if (target.referee === undefined) {
      fields.push("referee");
      steps.push((match) => { match.referee = referee; });
    } else if (target.referee !== referee) {
      // «Doevle» og «Døvle» er samme mann. Kilder som ikke har æ, ø og å skriver
      // dem ut, og det er en skrivemåte å rette, ikke en uenighet om hvem som dømte.
      if (sameNameWrittenDifferently(target.referee, referee)) {
        report.spellings.push(`${label}: dommer «${target.referee}» i arkivet, «${referee}» hos ${source}`);
      } else {
        report.conflicts.push(`${label}: dommer «${target.referee}» i arkivet, «${referee}» hos ${source}`);
        recordConflict("referee", target.referee, referee);
      }
    }
  }

  // Hendelser føres bare inn i en kamp som ikke har noen. Har kampen hendelser
  // fra en annen kilde, er de rikere (bytter, kort, minutt), og to lister som
  // nesten er like er verre enn én.
  if (target.events.length === 0 && facts.events && facts.events.length > 0) {
    const events = facts.events;
    fields.push("events");
    steps.push((match) => { match.events = events; });
  } else if (facts.events && facts.events.some((event) => GOAL_TYPES.has(event.type))
    && target.events.some((event) => GOAL_TYPES.has(event.type))) {
    // Målrekka som står, blir stående. Men er kilden uenig om hvem som scoret,
    // skal det synes på kampen og ikke bare i loggen fra kjøringen.
    const difference = compareGoals(target.events, facts.events);
    const existing = goalLine(target.events);
    const incoming = goalLine(facts.events);
    if (difference === "scorer") {
      report.conflicts.push(`${label}: mål «${existing}» i arkivet, «${incoming}» hos ${source}`);
      // Står det alt konflikter på enkeltmål («events[1].type»), er uenigheten
      // ført mer presist enn en hel målrekke kan si, og den føres ikke en gang til.
      if (!target.conflicts.some((entry) => entry.field.startsWith("events["))) {
        recordConflict("events", existing, incoming);
      }
    } else if (difference === "minute") {
      report.minutes.push(`${label}: «${existing}» i arkivet, «${incoming}» hos ${source}`);
    }
  }

  if (fields.length === 0 && conflictFields.length === 0) return undefined;
  return { match: target, url, fields, conflictFields, apply: (match) => { for (const step of steps) step(match); } };
}

/** Skriver planen, med kilden ført for akkurat feltene den fylte. */
export async function writeEnrichments(
  root: string,
  planned: PlannedEnrichment[],
  provider: { providerId: string; retrievedAt: string; note: string },
): Promise<void> {
  for (const entry of planned) {
    const { file, ...value } = structuredClone(entry.match);
    entry.apply(value as ArchiveMatch);
    (value as Match).providers.push({
      providerId: provider.providerId,
      url: entry.url,
      retrievedAt: provider.retrievedAt,
      fields: entry.fields,
      note: entry.fields.length > 0
        ? entry.note ?? provider.note
        : "Ingen felt fylt. Kilden er uenig med arkivet; se conflicts.",
    });
    // Gjennom skjemaet før skriving: det validerer, og det legger de nye feltene
    // der kampfilene ellers har dem. Uten det havner bane og tilskuertall
    // nederst i fila, etter `manual`.
    const ordered = matchSchema.parse(value);
    await writeFile(resolve(root, file), stringify(ordered, { lineWidth: 0, defaultStringType: "PLAIN" }), "utf8");
  }
}

/** Tellinger til kjøringsrapporten, like for alle kilder. */
export function summarize(planned: PlannedEnrichment[]): Record<string, number> {
  const count = (field: string) => planned.filter((entry) => entry.fields.includes(field)).length;
  return {
    kamperSomEndres: planned.length,
    konflikterFørt: planned.reduce((total, entry) => total + entry.conflictFields.length, 0),
    pause: count("home.halfTimeScore"),
    bane: count("venueId"),
    tilskuere: count("attendance"),
    dommer: count("referee"),
    målhendelser: count("events"),
  };
}
