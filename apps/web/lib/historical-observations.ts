import { all, open } from "@aafkstats/db";
import type { CitedRef } from "@/components/SourceChips";

export interface HistoricalObservation {
  id: string; title: string; text: string; date: string | null; note: string | null; sources: CitedRef[];
}
interface ObservationRow extends Omit<HistoricalObservation, "sources"> { sources: string }

function parseSources(value: string): (CitedRef & { fields?: unknown })[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((ref): ref is CitedRef =>
      typeof ref === "object" && ref !== null && typeof (ref as CitedRef).sourceId === "string") : [];
  } catch { return []; }
}

function read(sql: string, value: string | number): HistoricalObservation[] {
  const db = open();
  try { return all<ObservationRow>(db, sql, value).map((row) => ({ ...row, sources: parseSources(row.sources) })); }
  finally { db.close(); }
}

/**
 * Observasjonene leses kronologisk overalt.
 *
 * Personsiden sorterte nyest først og sesongsiden eldst først, som gjorde at
 * samme to funn sto i motsatt rekkefølge på to sider. En observasjonsliste er en
 * liten tidslinje, og en tidslinje leses framover.
 */
const ORDER = "ORDER BY o.date NULLS LAST, o.id";
const COLUMNS = "SELECT o.id, o.title, o.text, o.date, o.note, o.sources FROM core_historical_observations o";

export function getPersonObservations(personId: string): HistoricalObservation[] {
  return read(`${COLUMNS} JOIN observation_people p ON p.observation_id = o.id
    WHERE p.person_id = ? ${ORDER}`, personId);
}

/**
 * Sesongsida viser årets egne observasjoner først.
 *
 * Mange observasjoner gjelder flere sesonger. På 2002-sida sto Vågnes' overgang
 * fra 1978 og stadionskissene fra 1997 øverst, foran opprykket, og når lista
 * kortes ned er det de første som vises. Årets daterte kommer derfor først, så
 * de udaterte, så de som er datert et annet år. Innenfor hver gruppe gjelder
 * tidsrekkefølgen.
 */
export function getSeasonObservations(year: number): HistoricalObservation[] {
  const rows = read(`${COLUMNS} JOIN observation_seasons s ON s.observation_id = o.id
    WHERE s.season = ? ${ORDER}`, year);
  const group = (observation: HistoricalObservation) =>
    observation.date === null ? 1 : observation.date.startsWith(String(year)) ? 0 : 2;
  return rows
    .map((observation, index) => ({ observation, index }))
    .sort((a, b) => group(a.observation) - group(b.observation) || a.index - b.index)
    .map(({ observation }) => observation);
}

export function getMatchObservations(matchId: string): HistoricalObservation[] {
  return read(`${COLUMNS} JOIN observation_matches m ON m.observation_id = o.id
    WHERE m.match_id = ? ${ORDER}`, matchId);
}

export function getVenueObservations(venueId: string): HistoricalObservation[] {
  return read(`${COLUMNS} JOIN observation_venues v ON v.observation_id = o.id
    WHERE v.venue_id = ? ${ORDER}`, venueId);
}

/** En kilde til sesongposten, med feltene den faktisk belegger. */
export interface SeasonSourceRef extends CitedRef {
  fields: string[];
}

/**
 * Kildene bak sesongposten — sluttplass, lagtall, forventet omfang.
 *
 * `fields` blir med. Overskriften over brikkene het «Kilder til sesongoversikten»
 * og sto i store bokstaver over én eneste brikke på 31 av de 35 sesongene som har
 * en kilde i det hele tatt. Den fortalte hverken hvor mange kilder det var eller
 * hva de belegger, og «sesongoversikten» finnes ikke som noe på sida. Feltlista
 * ligger i dataene og sier det presist.
 */
export function getSeasonSources(year: number): SeasonSourceRef[] {
  const db = open();
  try {
    return all<{ sources: string }>(db, "SELECT sources FROM core_seasons WHERE year = ?", year)
      .flatMap((row) => parseSources(row.sources))
      .map((ref) => ({ ...ref, fields: Array.isArray(ref.fields) ? ref.fields : [] }));
  } finally { db.close(); }
}
