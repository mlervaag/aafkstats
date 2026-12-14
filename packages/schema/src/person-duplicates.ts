import { clubKey, isLongerNameForm, personKey } from "./identity.js";
import { disjointSeasons, transferSeason, type Person, type Transfer } from "./person.js";

/**
 * Dubletter blant personene: to filer for samme person, og samme overgang ført
 * to ganger.
 *
 * ## Hvordan dublettene oppsto
 *
 * Begge slagene kom fra innlesinger som ikke kjente igjen det arkivet allerede
 * hadde.
 *
 * - Overgangslistene på Wikipedia skriver navnet slik meldingen gjorde:
 *   «Uba Charles Nwokoma», «Benjamin Karamoko», «Thanasis Papazoglou». Fant
 *   innlesingen ingen fil med akkurat den skrivemåten, lagde den en ny, og
 *   spilleren fikk to sider: én med kampene og én med overgangen.
 * - Karrieretabellene på Wikipedia og klubbøkene ble lest inn samme dag, hver
 *   for seg. Begge førte Pimpongs lån fra Viking i 2008, med hver sin ID, og
 *   han sto to ganger under «Kom til» på sesongsiden.
 *
 * Den eksakte navnekontrollen i `crossValidate` fanger to filer med samme
 * skrivemåte. Den så ikke et ekstra ord eller ord i en annen rekkefølge, og
 * ingenting så på overgangene. Det er det denne fila gjør.
 *
 * ## Hva som feiler, og hva som bare rapporteres
 *
 * Det som feiler valideringen, er tilfeller der svaret er gitt av dataene selv,
 * eller der et menneske må skrive ned svaret for at det skal gå videre:
 *
 * - To overganger med samme retning, klubb, sesong og avtaletype, der ikke
 *   begge har en eksakt dato som skiller dem. Det er samme hendelse.
 * - To personfiler med lignende navn (se `similarNameForms`). De slås sammen,
 *   eller føres i `distinctFrom` med begrunnelsen.
 *
 * To overganger med ulik avtaletype samme sesong («lån» og «overgang» fra
 * Rosenborg i 2001) kan være én hendelse kildene beskriver ulikt, eller et lån
 * som ble gjort permanent. Det avgjør ingen regel, så de står i
 * `pnpm data:duplicates`.
 */

/** Samme klubb, også når den ene kilden skriver «Mjällby AIF» og den andre «Mjällby». */
export function sameTransferClub(left: Transfer, right: Transfer): boolean {
  if (left.clubId !== undefined && right.clubId !== undefined) return left.clubId === right.clubId;
  if (left.club === null || right.club === null) return left.club === right.club && left.clubId === right.clubId;
  const a = clubKey(left.club);
  const b = clubKey(right.club);
  return a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`);
}

const exactDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date);

/**
 * Er de to overgangene samme overgang til samme klubb samme sesong?
 *
 * To eksakte datoer som er ulike, er to hendelser: Odven ble lånt ut til Hødd
 * både i mars og i juli 2022. Står bare året på den ene, kan den ikke skilles
 * fra den andre.
 */
function sameMove(left: Transfer, right: Transfer): boolean {
  if (left.direction !== right.direction) return false;
  if (transferSeason(left) !== transferSeason(right)) return false;
  if (!sameTransferClub(left, right)) return false;
  return !(exactDate(left.date) && exactDate(right.date) && left.date !== right.date);
}

/** Overganger ført to ganger på samme person: samme flytting og samme avtaletype. */
export function duplicateTransfers(p: Pick<Person, "transfers">): [Transfer, Transfer][] {
  const pairs: [Transfer, Transfer][] = [];
  p.transfers.forEach((left, i) => {
    for (const right of p.transfers.slice(i + 1)) {
      if (left.kind === right.kind && sameMove(left, right)) pairs.push([left, right]);
    }
  });
  return pairs;
}

/**
 * Samme flytting med ulik avtaletype. Kan være én hendelse eller to, og det
 * må et menneske avgjøre; se fila over.
 */
export function uncertainTransferPairs(p: Pick<Person, "transfers">): [Transfer, Transfer][] {
  const pairs: [Transfer, Transfer][] = [];
  p.transfers.forEach((left, i) => {
    for (const right of p.transfers.slice(i + 1)) {
      if (left.kind !== right.kind && sameMove(left, right)) pairs.push([left, right]);
    }
  });
  return pairs;
}

/**
 * Hvorfor to navn kan være samme person, eller null.
 *
 * - Det ene er det andre pluss et ord: «Sondre Midthjell» og «Sondre Nor
 *   Midthjell». Se `isLongerNameForm`.
 * - De samme ordene i en annen rekkefølge: «Ebiye Moses» og «Moses Ebiye».
 *   Nigerianske og ungarske navn står ofte med etternavnet først.
 */
export function similarNameForms(left: string, right: string): "mellomnavn" | "rekkefølge" | null {
  if (isLongerNameForm(left, right) || isLongerNameForm(right, left)) return "mellomnavn";
  const a = personKey(left).split(" ").filter(Boolean);
  const b = personKey(right).split(" ").filter(Boolean);
  if (a.length < 2 || a.length !== b.length || a.join(" ") === b.join(" ")) return null;
  const sorted = (words: string[]) => [...words].sort().join(" ");
  return sorted(a) === sorted(b) ? "rekkefølge" : null;
}

export interface SuspectedDuplicate {
  left: Person;
  right: Person;
  leftName: string;
  rightName: string;
  why: "mellomnavn" | "rekkefølge";
}

/**
 * Par av personfiler med lignende navn, uten en avgjørelse i `distinctFrom`.
 *
 * Navnebrødre med `matchSeasons` som ikke overlapper, er allerede avgjort: det
 * er nettopp det feltet sier.
 */
export function suspectedDuplicatePeople(people: Person[]): SuspectedDuplicate[] {
  const decided = new Set<string>();
  for (const p of people) {
    for (const other of p.distinctFrom ?? []) {
      decided.add(`${p.id}|${other.id}`);
      decided.add(`${other.id}|${p.id}`);
    }
  }
  // Hver navneform får ordene sine én gang. Å sammenligne alle par direkte tok
  // over fire sekunder med 870 personer, fordi `personKey` normaliserer Unicode
  // for hvert kall. To former kan bare ligne hvis de deler minst to ord, så et
  // oppslag fra ord til former gir kandidatene.
  interface Form { person: Person; index: number; name: string; words: string[] }
  const forms: Form[] = [];
  people.forEach((person, index) => {
    for (const name of [person.name, ...person.names]) {
      const words = [...new Set(personKey(name).split(" ").filter(Boolean))];
      if (words.length >= 2) forms.push({ person, index, name, words });
    }
  });
  const byWord = new Map<string, Form[]>();
  for (const form of forms) {
    for (const word of form.words) byWord.set(word, [...(byWord.get(word) ?? []), form]);
  }
  const hits = new Map<string, SuspectedDuplicate>();
  for (const form of forms) {
    const shared = new Map<Form, number>();
    for (const word of form.words) {
      for (const other of byWord.get(word) ?? []) {
        if (other.index > form.index) shared.set(other, (shared.get(other) ?? 0) + 1);
      }
    }
    for (const [other, count] of shared) {
      const pair = `${form.person.id}|${other.person.id}`;
      if (hits.has(pair) || decided.has(pair) || disjointSeasons(form.person, other.person)) continue;
      const [short, long] = form.words.length <= other.words.length ? [form, other] : [other, form];
      // Alle ordene i den korte formen finnes i den lange: et ord til, eller
      // samme ord i en annen rekkefølge.
      if (count !== short.words.length) continue;
      const why = short.words.length < long.words.length ? "mellomnavn" : "rekkefølge";
      if (why === "rekkefølge" && form.words.join(" ") === other.words.join(" ")) continue;
      hits.set(pair, { left: form.person, right: other.person, leftName: form.name, rightName: other.name, why });
    }
  }
  return [...hits.values()];
}

const sourceKey = (ref: { sourceId: string; page?: string | number | null }) => `${ref.sourceId}:${ref.page ?? ""}`;
const providerKey = (ref: { providerId: string; url?: string }) => `${ref.providerId}:${ref.url ?? ""}`;

/**
 * Hva fra `removed` som mangler i `kept`, når `removed` er slått sammen inn i
 * `kept`. Tom liste betyr at ingen kildeført opplysning gikk tapt.
 *
 * Brukes av historikkvernet for både overganger (to overganger blir én) og hele
 * personfiler (to filer blir én). Teksten er beskrivelser for en feilmelding.
 */
export function missingFromTransfer(kept: Transfer, removed: Transfer): string[] {
  const missing: string[] = [];
  if (kept.direction !== removed.direction || !sameTransferClub(kept, removed)
    || transferSeason(kept) !== transferSeason(removed)) {
    missing.push("overgangen den er slått sammen med, gjelder en annen flytting");
  }
  if (kept.kind !== removed.kind) missing.push(`avtaletypen «${removed.kind}»`);
  const keptSources = new Set(kept.sources.map(sourceKey));
  for (const ref of removed.sources) if (!keptSources.has(sourceKey(ref))) missing.push(`kilden ${sourceKey(ref)}`);
  const keptProviders = new Set(kept.providers.map(providerKey));
  for (const ref of removed.providers) if (!keptProviders.has(providerKey(ref))) missing.push(`leverandøren ${providerKey(ref)}`);
  if (removed.note !== undefined && !(kept.note ?? "").includes(removed.note)) missing.push("merknaden");
  return missing;
}

/** Overgangen i `candidates` som har tatt opp `removed` uten tap, om noen. */
export function absorbingTransfer(candidates: Transfer[], removed: Transfer): Transfer | undefined {
  return candidates.find((kept) => missingFromTransfer(kept, removed).length === 0);
}

/** Det fra personfila `removed` som ikke finnes i `kept`. */
export function missingFromPerson(kept: Person, removed: Person): string[] {
  const missing: string[] = [];
  const keptNames = new Set([kept.name, ...kept.names].map(personKey));
  for (const name of [removed.name, ...removed.names]) {
    if (!keptNames.has(personKey(name))) missing.push(`navnet «${name}»`);
  }
  for (const field of ["birthDate", "birthPlace", "nationality", "position", "wikidata"] as const) {
    if (removed[field] !== undefined && removed[field] !== kept[field]) missing.push(`${field} ${removed[field]}`);
  }
  for (const role of removed.roles) {
    const match = kept.roles.find((r) => r.id === role.id);
    if (!match) { missing.push(`rollen ${role.id}`); continue; }
    const have = new Set(match.sources.map(sourceKey));
    for (const ref of role.sources) if (!have.has(sourceKey(ref))) missing.push(`kilden ${sourceKey(ref)} på rollen ${role.id}`);
  }
  for (const transfer of removed.transfers) {
    const same = kept.transfers.find((t) => t.id === transfer.id);
    const lost = same ? missingFromTransfer(same, transfer) : [];
    if (same ? lost.length > 0 : absorbingTransfer(kept.transfers, transfer) === undefined) {
      missing.push(`overgangen ${transfer.id}`);
    }
  }
  const json = (value: unknown) => JSON.stringify(value);
  const listed = <T>(label: string, from: T[] | undefined, to: T[] | undefined, key: (item: T) => string) => {
    const have = new Set((to ?? []).map(key));
    for (const item of from ?? []) if (!have.has(key(item))) missing.push(`${label} ${key(item)}`);
  };
  listed("kilden", removed.sources, kept.sources, sourceKey);
  listed("leverandøren", removed.providers, kept.providers, providerKey);
  listed("draktnummeret", removed.squadNumbers, kept.squadNumbers, (s) => `${s.season}:${s.number}`);
  listed("trenerperioden", removed.coachSpells, kept.coachSpells, json);
  listed("klubbperioden", removed.opponentSpells, kept.opponentSpells, (s) => `${s.clubId}:${s.from}-${s.to}`);
  listed("summen", removed.reportedTotals, kept.reportedTotals, json);
  listed("hendelseskoblingen", removed.matchEvents, kept.matchEvents, json);
  listed("uenigheten", removed.conflicts, kept.conflicts, json);
  if (removed.note !== undefined && !(kept.note ?? "").includes(removed.note)) missing.push("merknaden");
  return missing;
}
