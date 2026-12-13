import { all, one, open } from "@aafkstats/db";
import { cache } from "react";

interface SourceProvider {
  providerId: string;
  url?: string;
}

export interface Source {
  id: string;
  parent_source_id: string | null;
  title: string;
  source_type: string;
  issue: string | null;
  volume: string | null;
  publisher: string | null;
  year: number | null;
  urn: string | null;
  author: string | null;
  description: string | null;
  cover_url: string | null;
  access_url: string | null;
  providers: SourceProvider[];
}

interface SourceRow extends Omit<Source, "providers"> {
  providers: string;
}

export interface SourceUsage {
  id: string;
  source_id: string;
  source_title: string;
  date: string;
  season: number;
  opponent: string;
  competition: string;
  is_home: number;
  aafk_score: number | null;
  opponent_score: number | null;
  page: string | null;
  note: string | null;
}

export interface SourceRoleUsage {
  person_id: string;
  name: string;
  title: string;
  from_date: string;
  to_date: string | null;
  page: string | null;
}

export interface SourceSeasonUsage {
  season: number;
  competition: string;
  page: string | null;
  note: string | null;
}

export interface SourceResultUsage {
  season: number;
  results: number;
  first_page: number;
  last_page: number;
}

export interface SourceObservationUsage {
  id: string;
  title: string;
  date: string | null;
  page: string | null;
  url: string | null;
}

const sourceColumns = `id, parent_source_id, title, source_type, issue, volume,
  publisher, year, urn, author, description, cover_url, access_url, providers`;

function parseProviders(value: string): SourceProvider[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is SourceProvider => {
      if (typeof entry !== "object" || entry === null) return false;
      const provider = entry as Record<string, unknown>;
      return typeof provider.providerId === "string" &&
        (provider.url === undefined || typeof provider.url === "string");
    });
  } catch {
    return [];
  }
}

function mapSource(row: SourceRow): Source {
  return { ...row, providers: parseProviders(row.providers) };
}

export function getSources(): Source[] {
  const db = open();
  try {
    return all<SourceRow>(
      db,
      `SELECT ${sourceColumns}
       FROM core_sources
       ORDER BY coalesce(year, 0) DESC, title COLLATE NOCASE`,
    ).map(mapSource);
  } finally {
    db.close();
  }
}

/**
 * Bare ID-ene, til `generateStaticParams()`.
 *
 * Kildesidene ble bygget per forespørsel, selv om de leser det samme bygde
 * SQLite-arkivet som kamp- og sesongsidene, som alle er forhåndsgenererte. Én
 * spørring for lista er billigere enn å lese hele katalogen for å kaste alt annet.
 */
export function getSourceIds(): string[] {
  const db = open();
  try {
    return all<{ id: string }>(db, "SELECT id FROM core_sources ORDER BY id").map((row) => row.id);
  } finally {
    db.close();
  }
}

/**
 * Visningsnavnet på hver dataleverandør, fra `core_providers`.
 *
 * Kildesiden hadde «Nasjonalbiblioteket» skrevet inn i JSX-en, med ID-en som
 * reserveløsning for alle andre. Navnet står allerede i providerfila, og det er
 * det ene stedet det skal stå — ellers får kildesiden og kampsiden hver sitt navn
 * på samme leverandør.
 */
export function getProviderNames(): Map<string, string> {
  const db = open();
  try {
    return new Map(
      all<{ id: string; name: string }>(db, "SELECT id, name FROM core_providers").map(
        (row) => [row.id, row.name],
      ),
    );
  } finally {
    db.close();
  }
}

export const getSourceById = cache(function getSourceById(id: string): Source | undefined {
  const db = open();
  try {
    const row = one<SourceRow>(
      db,
      `SELECT ${sourceColumns} FROM core_sources WHERE id = ?`,
      id,
    );
    return row ? mapSource(row) : undefined;
  } finally {
    db.close();
  }
});

export function getSourceChildren(parentId: string): Source[] {
  const db = open();
  try {
    return all<SourceRow>(
      db,
      `SELECT ${sourceColumns}
       FROM core_sources
       WHERE parent_source_id = ?
       -- Nyeste årgang først, men utgavene innenfor et år i den rekkefølgen de kom.
       -- Nr. 1 til 6 lest baklengs er ikke slik noen leser et blad.
       --
       -- Ikke alle utgaver har et tall: noen heter «Jul» eller «Jubelnr.». De
       -- sorteres bakerst i året framfor å bli CAST-et til 0 og havne foran nr. 1.
       ORDER BY coalesce(year, 0) DESC,
                CASE WHEN issue GLOB '[0-9]*' THEN 0 ELSE 1 END,
                CAST(issue AS INTEGER),
                issue COLLATE NOCASE`,
      parentId,
    ).map(mapSource);
  } finally {
    db.close();
  }
}

export function getParentSource(parentId: string): Pick<Source, "id" | "title"> | undefined {
  const db = open();
  try {
    return one<Pick<Source, "id" | "title">>(
      db,
      "SELECT id, title FROM core_sources WHERE id = ?",
      parentId,
    );
  } finally {
    db.close();
  }
}

export function getSourceUsages(sourceId: string): SourceUsage[] {
  const db = open();
  try {
    return all<SourceUsage>(
      db,
      `SELECT
         m.id,
         source.id AS source_id,
         source.title AS source_title,
         m.match_date AS date,
         m.season,
         c.name AS opponent,
         comp.name AS competition,
         m.home_club_id = 'aalesunds-fk' AS is_home,
         CASE WHEN m.home_club_id = 'aalesunds-fk' THEN m.home_score ELSE m.away_score END AS aafk_score,
         CASE WHEN m.home_club_id = 'aalesunds-fk' THEN m.away_score ELSE m.home_score END AS opponent_score,
         json_extract(ref.value, '$.page') AS page,
         json_extract(ref.value, '$.note') AS note
       FROM core_matches m
       JOIN json_each(m.sources) ref
       JOIN core_sources source ON source.id = json_extract(ref.value, '$.sourceId')
       LEFT JOIN core_clubs c ON c.id = CASE
         WHEN m.home_club_id = 'aalesunds-fk' THEN m.away_club_id
         ELSE m.home_club_id
       END
       LEFT JOIN core_competitions comp ON comp.id = m.competition_id
       WHERE source.id = ? OR source.parent_source_id = ?
       ORDER BY m.match_date DESC`,
      sourceId,
      sourceId,
    );
  } finally {
    db.close();
  }
}

export function getSourceResultUsages(sourceId: string): SourceResultUsage[] {
  const db = open();
  try {
    return all<SourceResultUsage>(db, `SELECT season, count(*) AS results, min(page) AS first_page, max(page) AS last_page FROM source_results WHERE source_id = ? GROUP BY season ORDER BY season`, sourceId);
  } finally {
    db.close();
  }
}

export function getSourceRoleUsages(sourceId: string): SourceRoleUsage[] {
  const db = open();
  try {
    return all<SourceRoleUsage>(
      db,
      `SELECT r.person_id, p.name, r.title, r.from_date, r.to_date,
              json_extract(ref.value, '$.page') AS page
         FROM core_person_roles r
         JOIN core_people p ON p.id = r.person_id
         JOIN json_each(r.sources) ref
         JOIN core_sources source ON source.id = json_extract(ref.value, '$.sourceId')
        WHERE source.id = ? OR source.parent_source_id = ?
        ORDER BY r.from_date, p.name COLLATE NOCASE`,
      sourceId,
      sourceId,
    );
  } finally {
    db.close();
  }
}

export function getSourceSeasonUsages(sourceId: string): SourceSeasonUsage[] {
  const db = open();
  try {
    return all<SourceSeasonUsage>(
      db,
      `SELECT s.year AS season, s.competition_name AS competition,
              json_extract(ref.value, '$.page') AS page,
              json_extract(ref.value, '$.note') AS note
         FROM core_seasons s
         JOIN json_each(s.sources) ref
         JOIN core_sources source ON source.id = json_extract(ref.value, '$.sourceId')
        WHERE source.id = ? OR source.parent_source_id = ?
        ORDER BY s.year`,
      sourceId,
      sourceId,
    );
  } finally {
    db.close();
  }
}

export function getSourceObservationUsages(sourceId: string): SourceObservationUsage[] {
  const db = open();
  try {
    return all<SourceObservationUsage>(db, `
      SELECT o.id, o.title, o.date, json_extract(ref.value, '$.page') AS page, o.url
        FROM historical_observations o
        JOIN json_each(o.sources) ref
        JOIN core_sources source ON source.id = json_extract(ref.value, '$.sourceId')
       WHERE source.id = ? OR source.parent_source_id = ?
       ORDER BY o.date, o.id`, sourceId, sourceId);
  } finally { db.close(); }
}

export interface SourceNeighbour {
  id: string;
  title: string;
  date: string;
}

/** Datoen i tittelen på et avisutklipp: «Sunnmørsposten 1993-05-03». */
const CLIPPING_DATE = /(\d{4}-\d{2}-\d{2})$/;

let clippingIndex: Map<string, SourceNeighbour[]> | null = null;

/**
 * Utklippene fra hver avis, i datorekkefølge.
 *
 * Bygges én gang: dataene endrer seg ikke før neste utrulling, og alle de
 * rundt 600 utklippssidene trenger den samme lista.
 */
function clippingsByPublisher(): Map<string, SourceNeighbour[]> {
  if (clippingIndex) return clippingIndex;
  const db = open();
  try {
    const rows = all<{ id: string; title: string; publisher: string }>(
      db,
      `SELECT id, title, publisher FROM core_sources
        WHERE parent_source_id IS NULL AND publisher IS NOT NULL`,
    );
    const index = new Map<string, SourceNeighbour[]>();
    for (const row of rows) {
      const date = CLIPPING_DATE.exec(row.title)?.[1];
      if (!date) continue;
      const list = index.get(row.publisher) ?? [];
      list.push({ id: row.id, title: row.title, date });
      index.set(row.publisher, list);
    }
    for (const list of index.values()) list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    clippingIndex = index;
    return index;
  } finally {
    db.close();
  }
}

/**
 * Utklippet før og etter i samme avis, og datoen til dette.
 *
 * Kildesidene er de mest besøkte i arkivet, og de fleste kommer rett inn fra
 * et søk. Etter kampen kilden er brukt i, var det ingen vei videre. Avisa
 * leses i datorekkefølge, og det er den rekkefølgen som kan følges herfra.
 * Bare utklipp med dato i tittelen er med; bøker og blad har sin egen
 * oversikt over utgivelsene.
 */
export function getClippingNeighbours(source: Pick<Source, "id" | "publisher" | "parent_source_id" | "title">): {
  date: string;
  previous?: SourceNeighbour;
  next?: SourceNeighbour;
} | null {
  if (source.parent_source_id || !source.publisher) return null;
  const date = CLIPPING_DATE.exec(source.title)?.[1];
  if (!date) return null;
  const list = clippingsByPublisher().get(source.publisher) ?? [];
  const index = list.findIndex((entry) => entry.id === source.id);
  if (index === -1) return null;
  return { date, previous: list[index - 1], next: list[index + 1] };
}
