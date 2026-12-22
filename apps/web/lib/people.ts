import { all, one, open } from "@aafkstats/db";
import { computeReportedGap, type ReportedGap } from "@aafkstats/query/services/reported-gaps";
import { cache } from "react";
import { getAvailability, type AbsenceReason } from "@aafkstats/query";

export interface PersonSummary {
  id: string;
  name: string;
  nationality: string | null;
  position: string | null;
  first_season: number | null;
  last_season: number | null;
  appearances: number;
  starts: number;
  role_count: number;
  first_role_year: string | null;
  last_role_year: string | null;
  role_categories: string[];
}

export interface PersonRoleSource {
  sourceId: string;
  page?: string;
  fields?: string[];
  note?: string;
}

export interface PersonRole {
  person_id: string;
  name: string;
  role_id: string;
  category: string;
  title: string;
  organization_id: string | null;
  organization_name: string | null;
  /**
   * Alle organisasjonene vervet gjaldt, når samme jobb var ført i flere av dem.
   * Settes bare av `mergeRoleSpells`; ellers er `organization_name` hele svaret.
   */
  organization_names?: string[];
  body: string | null;
  from_date: string;
  to_date: string | null;
  sources: PersonRoleSource[];
  note: string | null;
}

export interface OrganizationSnapshotPerson {
  snapshot_date: string;
  organization_id: string;
  organization_name: string;
  person_id: string;
  name: string;
  observed_title: string;
  category: string;
  body: string | null;
  sources: PersonRoleSource[];
  note: string | null;
}

/** En publikasjon som omtaler personen. */
export interface PersonMention {
  sourceId: string;
  page?: string;
  note?: string;
}

/**
 * Kilder som er uenige om et verv.
 *
 * At de er uenige er en opplysning i seg selv. Ingen avgjøres maskinelt, og
 * leseren skal se begge navnene — ikke det ene arkivet tilfeldigvis skrev først.
 */
export interface PersonConflict {
  field: string;
  values: { value: string | number | null; providerId: string; note?: string }[];
  resolved: boolean;
  chosen?: string | number | null;
  chosenProviderId?: string;
  decision: string;
  decidedAt?: string;
  reason?: string;
  locked: boolean;
  note?: string;
}

export interface PersonDetail extends PersonSummary {
  birth_date: string | null;
  birth_place: string | null;
  wikidata: string | null;
  note: string | null;
  mentions: PersonMention[];
  conflicts: PersonConflict[];
}

export interface PersonSeason {
  season: number;
  number: number | null;
  position: string | null;
  appearances: number;
  starts: number;
  goals: number;
}

/** JSON-kolonner fra databasen. En ødelagt kolonne skal ikke felle en side. */
function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function parseStringArray(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function parseProviders(value: string): PersonTransferProvider[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed as PersonTransferProvider[] : [];
  } catch {
    return [];
  }
}

function parseRoleSources(value: string): PersonRoleSource[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed as PersonRoleSource[] : [];
  } catch {
    return [];
  }
}

type PersonSummaryRow = Omit<PersonSummary, "role_categories"> & { role_categories: string | null };

function mapSummary(row: PersonSummaryRow): PersonSummary {
  return { ...row, role_categories: parseStringArray(row.role_categories) };
}

export function getPeople(): PersonSummary[] {
  const db = open();
  try {
    return all<PersonSummaryRow>(
      db,
      `SELECT id, name, nationality, position, first_season, last_season,
              appearances, starts, role_count, first_role_year, last_role_year,
              role_categories
         FROM people
        ORDER BY name COLLATE NOCASE`,
    ).map(mapSummary);
  } finally {
    db.close();
  }
}

export function getPersonIds(): string[] {
  const db = open();
  try {
    return all<{ id: string }>(db, "SELECT id FROM people ORDER BY id").map((row) => row.id);
  } finally {
    db.close();
  }
}

export const getPersonById = cache(function getPersonById(id: string): PersonDetail | undefined {
  const db = open();
  try {
    const row = one<PersonSummaryRow & {
      birth_date: string | null;
      birth_place: string | null;
      wikidata: string | null;
      note: string | null;
      sources: string;
      conflicts: string;
    }>(
      db,
      `SELECT id, name, nationality, birth_date, birth_place, position, wikidata, note, sources, conflicts,
              first_season, last_season, appearances, starts, role_count,
              first_role_year, last_role_year, role_categories
         FROM people WHERE id = ?`,
      id,
    );
    if (!row) return undefined;
    const observationSourceKeys = new Set(all<{ source_id: string; page: string | null }>(db, `
      SELECT DISTINCT json_extract(ref.value, '$.sourceId') AS source_id,
                      json_extract(ref.value, '$.page') AS page
        FROM observation_people op
        JOIN core_historical_observations o ON o.id = op.observation_id
        JOIN json_each(o.sources) ref
       WHERE op.person_id = ?`, id).map((entry) => `${entry.source_id}:${entry.page ?? ""}`));
    return {
      ...row,
      role_categories: parseStringArray(row.role_categories),
      // En omtale skjules bare når observasjonen dekker nøyaktig samme belegg:
      // samme kilde og samme side. Filteret sammenlignet tidligere også mot
      // «kilden uten side», slik at én sideløs observasjon skjulte samtlige
      // omtaler fra den kilden — også omtaler fra helt andre sider, som sier
      // noe annet. Det er tap av opplysninger, ikke deduplisering.
      mentions: parseJson<PersonMention[]>(row.sources, []).filter(
        (mention) => !observationSourceKeys.has(`${mention.sourceId}:${mention.page ?? ""}`),
      ),
      conflicts: parseJson<PersonConflict[]>(row.conflicts, []),
    };
  } finally {
    db.close();
  }
});

export interface PersonReportedTotal {
  metric: "goals" | "appearances";
  value: number;
  scope: "all_matches" | "eliteserien";
  year_from: number | null;
  year_to: number | null;
  archive_value: number;
  sources: PersonRoleSource[];
  note: string | null;
  /** Hvor mye av forskjellen hullene i arkivets egne kamper kan forklare. */
  gap: ReportedGap;
}

/** Summer en publikasjon oppgir for personen, med arkivets egen telling ved siden av. */
/**
 * Kampene klubben selv har oppgitt for hver spiller, høyeste tall per person.
 *
 * Rundt 70 spillere fra 1950- til 1970-årene kjenner arkivet bare fra medlemsbladets
 * kampstatistikk. Registeret sa «Ingen kamper i arkivet» om dem, og det er sant,
 * men det høres ut som om de aldri spilte.
 */
export function getReportedAppearances(): Map<string, { value: number; from: number | null; to: number | null }> {
  const db = open();
  try {
    return new Map(
      all<{ person_id: string; value: number; year_from: number | null; year_to: number | null }>(
        db,
        `SELECT person_id, max(value) AS value, year_from, year_to
           FROM person_reported_totals
          WHERE metric = 'appearances' AND scope = 'all_matches'
          GROUP BY person_id`,
      ).map((row) => [row.person_id, { value: row.value, from: row.year_from, to: row.year_to }]),
    );
  } finally {
    db.close();
  }
}

export function getPersonReportedTotals(personId: string): PersonReportedTotal[] {
  const db = open();
  try {
    const rows = all<Omit<PersonReportedTotal, "sources" | "gap"> & { sources: string }>(
      db,
      `SELECT metric, value, scope, year_from, year_to, archive_value, sources, note
         FROM person_reported_totals WHERE person_id = ?`,
      personId,
    );
    return rows.map((row) => ({
      ...row,
      sources: parseRoleSources(row.sources),
      gap: computeReportedGap(db, {
        personId,
        metric: row.metric,
        scope: row.scope,
        yearFrom: row.year_from,
        yearTo: row.year_to,
        value: row.value,
        archiveValue: row.archive_value,
      }),
    }));
  } finally {
    db.close();
  }
}

export function getPersonRoles(personId?: string): PersonRole[] {
  const db = open();
  try {
    const rows = all<Omit<PersonRole, "sources"> & { sources: string }>(
      db,
      `SELECT person_id, name, role_id, category, title, organization_id, organization_name, body, from_date, to_date, sources, note
         FROM (
           SELECT person_id, name, role_id, category, title, organization_id, organization_name, body, from_date, to_date, sources, note
             FROM person_roles
           UNION ALL
           SELECT d.person_id, p.name,
                  'oppgitt-hovedtrener-' || d.from_season AS role_id,
                  'coach' AS category, 'Hovedtrener' AS title,
                  NULL AS organization_id, NULL AS organization_name, 'A-laget' AS body,
                  -- Datoen når kilden oppgir den: Rekdal ble ansatt 4. september
                  -- 2008, ikke ved nyttår.
                  coalesce(d.from_date, printf('%04d', d.from_season)) AS from_date,
                  CASE WHEN d.to_season IS NULL THEN NULL
                       ELSE coalesce(d.to_date, printf('%04d', d.to_season)) END AS to_date,
                  '[]' AS sources,
                  'Oppgitt trenerperiode; eksakte kampdatoer finnes i trenerstatistikken fra 2010.' AS note
             FROM core_declared_coach_spells d
             JOIN core_people p ON p.id = d.person_id
         )
        ${personId ? "WHERE person_id = ?" : ""}
        ORDER BY from_date, name COLLATE NOCASE`,
      ...(personId ? [personId] : []),
    );
    return rows.map((row) => ({ ...row, sources: parseRoleSources(row.sources) }));
  } finally {
    db.close();
  }
}

export interface PersonTransfer {
  person_id: string;
  name: string;
  direction: "in" | "out";
  kind: string;
  season: number;
  date: string;
  club_id: string | null;
  club: string | null;
  sources: PersonRoleSource[];
  providers: PersonTransferProvider[];
  note: string | null;
}

/** En nettmelding som belegger overgangen: hvem som publiserte den, og hvor. */
export interface PersonTransferProvider {
  providerId: string;
  url?: string;
  retrievedAt?: string;
  note?: string;
}

/**
 * Kildeførte overganger for én person, eldste først.
 *
 * Ingen fallback mot stallen. At en spiller er «ny» i en sesong sier bare at
 * han ikke var med i fjor, og å vise det som en overgang ville gjort en
 * observasjon om til en påstand om en klubbovergang som ingen kilde har gjort.
 */
export function getPersonTransfers(personId: string): PersonTransfer[] {
  const db = open();
  try {
    const rows = all<Omit<PersonTransfer, "sources" | "providers"> & { sources: string; providers: string }>(
      db,
      `SELECT person_id, name, direction, kind, season, date, club_id, club, sources, providers, note
         FROM transfers WHERE person_id = ? ORDER BY date, direction`,
      personId,
    );
    return rows.map((row) => ({
      ...row,
      sources: parseRoleSources(row.sources),
      providers: parseProviders(row.providers),
    }));
  } finally {
    db.close();
  }
}

export interface PersonAbsence {
  absence_id: string;
  reason: "injury" | "illness" | "suspension" | "international" | "other";
  from_date: string;
  until_date: string | null;
  expected_return: string | null;
  doubtful: number;
  onset_match_id: string | null;
  onset_minute: number | null;
  body_part: string | null;
  injury_kind: string | null;
  surgery: number | null;
  providers: PersonTransferProvider[];
  sources: ReturnType<typeof parseRoleSources>;
  note: string | null;
  /** Tellende kamper utenfor troppen som fraværet forklarer, regnet fra oppstillingene. */
  missed: number;
  /** Kampen skaden skjedde i, med adresse og motstander, når kilden sier det. */
  onset: { url: string; label: string } | null;
}

/** Kildeførte skader og annet fravær for personen, eldste først. */
export function getPersonAbsences(personId: string): PersonAbsence[] {
  const db = open();
  try {
    const rows = all<Omit<PersonAbsence, "sources" | "providers" | "missed" | "onset"> & { sources: string; providers: string }>(
      db,
      `SELECT absence_id, reason, from_date, until_date, expected_return, doubtful, onset_match_id, onset_minute,
              body_part, injury_kind, surgery, sources, providers, note
         FROM core_absences WHERE person_id = ? ORDER BY from_date, absence_id`,
      personId,
    );
    if (rows.length === 0) return [];
    const missed = new Map<string, number>();
    for (const season of getAvailability().values()) {
      const player = season.players.find((entry) => entry.personId === personId);
      for (const [id, count] of Object.entries(player?.missedByAbsence ?? {})) missed.set(id, (missed.get(id) ?? 0) + count);
    }
    return rows.map((row) => {
      const match = row.onset_match_id === null ? undefined : one<{ url: string; opponent: string; is_home: number }>(
        db, "SELECT url, opponent, is_home FROM matches WHERE match_id = ?", row.onset_match_id,
      );
      return {
        ...row,
        sources: parseRoleSources(row.sources),
        providers: parseProviders(row.providers),
        missed: missed.get(row.absence_id) ?? 0,
        onset: match ? { url: match.url, label: match.is_home ? `AaFK–${match.opponent}` : `${match.opponent}–AaFK` } : null,
      };
    });
  } finally {
    db.close();
  }
}

export interface MatchAbsentee {
  name: string;
  pageId: string | null;
  reason: AbsenceReason;
}

export interface MatchInjured {
  name: string;
  pageId: string | null;
  minute: number | null;
}

/**
 * AaFK-spillere en kilde sier var borte fra kampen, og spillere som ble skadet
 * i den. «Borte» følger samme regler som stripa på sesongsiden: spilleren sto
 * utenfor troppen, og et kildeført fravær dekker kampen.
 */
export function getMatchAbsences(matchId: string): { out: MatchAbsentee[]; injured: MatchInjured[] } {
  const out: MatchAbsentee[] = [];
  const injured: MatchInjured[] = [];
  for (const season of getAvailability().values()) {
    const index = season.matches.findIndex((match) => match.matchId === matchId);
    if (index < 0) continue;
    for (const player of season.players) {
      const reason = player.reasons[index];
      if (reason) out.push({ name: player.name, pageId: player.pageId, reason });
    }
    break;
  }
  const db = open();
  try {
    const rows = all<{ name: string; person_id: string; onset_minute: number | null }>(
      db,
      `SELECT p.name, a.person_id, a.onset_minute
         FROM core_absences a JOIN core_people p ON p.id = a.person_id
        WHERE a.onset_match_id = ? AND a.reason = 'injury'
        ORDER BY a.onset_minute, p.name`,
      matchId,
    );
    for (const row of rows) injured.push({ name: row.name, pageId: row.person_id, minute: row.onset_minute });
  } finally {
    db.close();
  }
  return { out: out.sort((a, b) => a.name.localeCompare(b.name, "nb")), injured };
}

export function getOrganizationSnapshots(): OrganizationSnapshotPerson[] {
  const db = open();
  try {
    const rows = all<Omit<OrganizationSnapshotPerson, "sources"> & { sources: string }>(
      db,
      `SELECT snapshot_date, organization_id, organization_name, person_id, name,
              observed_title, category, body, sources, note
         FROM organization_snapshots
        ORDER BY snapshot_date, organization_name, name COLLATE NOCASE`,
    );
    return rows.map((row) => ({ ...row, sources: parseRoleSources(row.sources) }));
  } finally {
    db.close();
  }
}

/** Årstallet i en dato som «1948» eller «1948-05-03». */
function year(value: string): number {
  return Number(value.slice(0, 4));
}

/**
 * Organet et verv hører til, normalisert.
 *
 * Et tomt organ og «Hovedstyret» er det samme vervet: begge betyr klubben som
 * helhet. Kildene skriver det ulikt — jubileumsboka sier «formann», medlemsbladet
 * «formann i hovedstyret» — og uten denne likheten sto Lauritz Giske med
 * «1953–1954 Hovedstyret» og «1954» som to verv. En navngitt komité er derimot
 * noe annet enn hovedstyret, og slås aldri sammen med det.
 */
const CLUB_WIDE = new Set(["hovedstyret", "a-laget"]);

function organ(body: string | null): string {
  const value = (body ?? "").trim().toLowerCase();
  return CLUB_WIDE.has(value) ? "" : value;
}

/**
 * Tittelen, med de synonymene kildene faktisk bruker om hverandre.
 *
 * «Trener» og «Hovedtrener» er samme jobb: aafk.no og Wikipedia sier det ene,
 * bøkene det andre, og Kjetil Rekdal sto derfor med begge deler for de samme
 * årene. Det samme gjelder «Formann» og «Styreleder» — ordet skiftet et sted på
 * veien, og Peder Puck sto med begge for perioder som møtes i 1945.
 * «Assistenttrener» og «Keepertrener» er noe annet og røres ikke.
 */
const SAME_OFFICE: Record<string, string> = {
  trener: "hovedtrener",
  styreleder: "formann",
  nestleder: "nestformann",
  varaformann: "nestformann",
};

function office(title: string): string {
  const value = title.trim().toLowerCase();
  return SAME_OFFICE[value] ?? value;
}

/** Slutten på en periode. Ukjent slutt telles som året den begynte. */
function endYear(role: PersonRole): number {
  return year(role.to_date ?? role.from_date);
}

/**
 * Slår sammen perioder som er samme verv for samme person.
 *
 * ## Hvorfor
 *
 * Kildene oppgir det samme vervet på ulikt vis. Én bok gir perioden
 * «1946–1949», en annen nevner bare året 1948 — og arkivet lagrer begge, som
 * seg hør og bør. Men i lista sto Sigurd Nørve to ganger på rad, én gang for
 * 1946–1949 og én gang for 1948, som om han hadde hatt vervet to ganger. Verre
 * for trenerne, der kildene lister år for år: Kjetil Rekdal fikk fire rader,
 * 2009, 2010, 2011 og 2012.
 *
 * Sammenslåingen skjer i visningen, ikke i dataene. Hver kilde beholder sin
 * egen registrering; raden viser ytterpunktene og alle kildene bak dem.
 *
 * ## Hva som ikke slås sammen
 *
 * Nøkkelen er person, tittel **og** organ. Erling Bjørge var formann i
 * hovedstyret 1967–1968 og formann i redaksjonskomiteen fra 1968 — to verv i
 * samme år, ikke ett langt. Perioder med et hull i mellom står også hver for
 * seg: et opphold er en opplysning.
 */
export function mergeRoleSpells(roles: PersonRole[]): PersonRole[] {
  const groups = new Map<string, PersonRole[]>();
  for (const role of roles) {
    const key = `${role.person_id}|${role.category}|${office(role.title)}|${role.organization_id ?? ""}|${organ(role.body)}`;
    const group = groups.get(key);
    if (group) group.push(role);
    else groups.set(key, [role]);
  }

  const merged: PersonRole[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.from_date.localeCompare(b.from_date));
    let spell: PersonRole[] = [sorted[0]!];
    let reach = endYear(sorted[0]!);
    for (const role of sorted.slice(1)) {
      // Sammenhengende, ikke bare overlappende: 1938–1939 og 1940–1945 er én
      // sammenhengende periode delt av to kilder, ikke to verv.
      if (year(role.from_date) <= reach + 1) {
        spell.push(role);
        reach = Math.max(reach, endYear(role));
        continue;
      }
      merged.push(spell.length === 1 ? spell[0]! : combine(spell, reach));
      spell = [role];
      reach = endYear(role);
    }
    merged.push(spell.length === 1 ? spell[0]! : combine(spell, reach));
  }
  return foldSharedOffices(merged).sort((a, b) => a.from_date.localeCompare(b.from_date) || a.name.localeCompare(b.name, "nb"));
}

/** Delene i en tittel som «Daglig leder / klubbdirektør», normalisert. */
function offices(title: string): string[] {
  return title.split("/").map((part) => office(part)).filter(Boolean);
}

/**
 * Er de to radene samme jobb, ført én gang per organisasjon?
 *
 * Geir Steinar Vik ble i 2017 ansatt som leder for både klubben og Ålesund
 * Fotball AS. Arkivet fører det som ett verv i hver organisasjon, og det er
 * riktig, men personsida viser ikke organisasjonen, så han sto med «Daglig
 * leder / klubbdirektør» og «Daglig leder» for de samme årene, med de samme
 * kildene, som om han hadde hatt jobben to ganger.
 *
 * Kravet er strengt: ulik organisasjon, samme kategori og organ, nøyaktig samme
 * periode i år, og en tittel som er den andre eller en del av den. Henrik Hoff
 * var daglig leder i AS-et 1994–2017, men i klubben daglig leder bare til 2008
 * og klubbdirektør etter det. De periodene er ulike, og de står hver for seg,
 * med organisasjonen synlig.
 */
function sameJobElsewhere(a: PersonRole, b: PersonRole): boolean {
  if (!a.organization_id || !b.organization_id || a.organization_id === b.organization_id) return false;
  if (a.category !== b.category || organ(a.body) !== organ(b.body)) return false;
  if (year(a.from_date) !== year(b.from_date) || endYear(a) !== endYear(b)) return false;
  if ((a.to_date === null) !== (b.to_date === null)) return false;
  const left = offices(a.title);
  const right = offices(b.title);
  return left.some((part) => right.includes(part));
}

/**
 * Slår sammen samme jobb ført i flere organisasjoner til én rad som nevner dem
 * alle. Tittelen er den fyldigste, og klubbens egen rad står først.
 */
function foldSharedOffices(roles: PersonRole[]): PersonRole[] {
  const used = new Set<number>();
  const result: PersonRole[] = [];
  roles.forEach((role, index) => {
    if (used.has(index)) return;
    const group = [role];
    roles.forEach((other, j) => {
      if (j <= index || used.has(j) || other.person_id !== role.person_id) return;
      if (group.every((member) => sameJobElsewhere(member, other))) {
        group.push(other);
        used.add(j);
      }
    });
    if (group.length === 1) {
      result.push(role);
      return;
    }
    const ordered = [...group].sort((a, b) => Number(b.organization_id === "aafk") - Number(a.organization_id === "aafk"));
    const fullest = ordered.reduce((a, b) => (offices(b.title).length > offices(a.title).length ? b : a));
    const combined = combine(ordered, endYear(ordered[0]!));
    const names = ordered.map((member) => member.organization_name ?? member.organization_id!);
    result.push({
      ...combined,
      title: fullest.title,
      role_id: ordered.map((member) => member.role_id).join("+"),
      organization_name: names.join(" og "),
      organization_names: names,
    });
  });
  return result;
}

/** Én rad av flere perioder: ytterpunktene, alle kildene, alle merknadene. */
function combine(roles: PersonRole[], reach: number): PersonRole {
  const first = roles[0]!;
  const last = roles.reduce((a, b) => (endYear(b) > endYear(a) ? b : a));
  const sources: PersonRoleSource[] = [];
  const seen = new Set<string>();
  for (const role of roles) {
    for (const source of role.sources) {
      const key = `${source.sourceId}|${source.page ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push(source);
    }
  }
  const notes = [...new Set(roles.map((role) => role.note).filter((note): note is string => Boolean(note)))];
  return {
    ...first,
    // Ordet fra den kilden som dekker mest: den oppgitte perioden 2008-2012 sier
    // «Hovedtrener», bøkenes enkeltår sier «Trener», og da er det den lange
    // perioden som har navngitt jobben. Samme regel gir «Formann» framfor
    // «Styreleder» der en lang formannsperiode møter et enkeltår.
    title: roles.reduce((a, b) => (endYear(b) - year(b.from_date) > endYear(a) - year(a.from_date) ? b : a)).title,
    body: roles.find((role) => role.body)?.body ?? null,
    // Slutten er den seneste kilden rekker, uansett hvilken rad den kom fra.
    to_date: last.to_date ?? (reach > year(first.from_date) ? String(reach) : null),
    sources,
    note: notes.length > 0 ? notes.join(" ") : null,
  };
}

export function getPersonSeasons(personId: string): PersonSeason[] {
  const db = open();
  try {
    return all<PersonSeason>(
      db,
      `WITH known_seasons AS (
         SELECT season FROM core_squad_numbers WHERE person_id = ?
         UNION
         SELECT season FROM squad WHERE person_id = ?
       )
       SELECT k.season, n.number, p.position,
              coalesce(s.appearances, 0) AS appearances,
              coalesce(s.starts, 0) AS starts,
              coalesce(s.goals, 0) AS goals
         FROM known_seasons k
         JOIN core_people p ON p.id = ?
         LEFT JOIN core_squad_numbers n
           ON n.person_id = p.id AND n.season = k.season
         LEFT JOIN squad s
           ON s.person_id = p.id AND s.season = k.season
        ORDER BY k.season DESC`,
      personId,
      personId,
      personId,
    );
  } finally {
    db.close();
  }
}

export function getSourceTitles(): Map<string, string> {
  const db = open();
  try {
    return new Map(all<{ id: string; title: string }>(db, "SELECT id, title FROM core_sources").map((row) => [row.id, row.title]));
  } finally {
    db.close();
  }
}
