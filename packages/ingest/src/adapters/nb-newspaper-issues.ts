/**
 * En annen avis enn den arkivet allerede har lest, for samme kamp.
 *
 * ## Hvorfor motstanderens avis
 *
 * Sunnmørsposten er stengt fra 1936, og alle koblede referater ligger der. Men
 * kampen ble sett av to byer. Tidens Krav i Kristiansund er åpen fra 1945 til
 * 2011 og hadde egen journalist på kampene mot KFK og Clausenengen. Et referat
 * derfra er uavhengig av det Ålesund-avisa skrev, og det kan leses i sin helhet.
 *
 * Det gir også noe hjemmeavisa ikke gir. Til lesere som ikke kjenner laget
 * skriver avisa «Bernt Skulebust» og «Ole Walderhaug», der Sunnmørsposten
 * skriver etternavn og kallenavn.
 *
 * En riksavis med resultatspalte er ikke en slik kilde: den trykker samme
 * byråmelding som alle andre. Tabellen under har derfor bare aviser der det
 * er kontrollert at de har eget referat fra en kamp mot Aalesund.
 */
import { fetchJson, fetchText, type FetchJsonOptions } from "../http.js";
import { readNewspaperBlocks, type NewspaperBlock } from "./nb-newspaper-blocks.js";
import type { NbAccessInfo } from "./nb-newspaper-access.js";

const NB_ITEMS = "https://api.nb.no/catalog/v1/items";

export interface OpponentNewspaper {
  /** Tittelen slik NBs filter `api_title` kjenner den. */
  title: string;
  town: string;
  /**
   * Årene piloten leter i når ingenting annet er sagt. Dette er ikke en
   * påstand om tilgang: den leses av NBs svar for hver enkelt utgave.
   */
  years: [from: number, to: number];
  /** Klubber fra avisas eget område. */
  clubIds: string[];
  /** Kampen der det er kontrollert at avisa har eget referat. */
  verifiedOn: string;
}

export const OPPONENT_NEWSPAPERS: OpponentNewspaper[] = [
  {
    title: "Tidens krav",
    town: "Kristiansund",
    years: [1945, 1999],
    clubIds: ["kfk", "clausenengen", "braatt", "nordlandet", "dahle", "kristiansund", "averoykameratene", "sunndal", "surnadal"],
    verifiedOn: "1982-05-31-kfk-aalesunds-fk",
  },
  { title: "Moss dagblad", town: "Moss", years: [1936, 1999], clubIds: ["moss"], verifiedOn: "1976-08-21-moss-aalesunds-fk" },
  { title: "Moss avis", town: "Moss", years: [1936, 1999], clubIds: ["moss"], verifiedOn: "1976-08-21-moss-aalesunds-fk" },
  { title: "Halden arbeiderblad", town: "Halden", years: [1936, 1999], clubIds: ["kvik-halden"], verifiedOn: "1951-06-10-kvik-halden-aalesunds-fk" },
  { title: "Fredriksstad blad", town: "Fredrikstad", years: [1936, 1999], clubIds: ["fredrikstad", "torp"], verifiedOn: "1936-09-13-aalesunds-fk-torp" },
  { title: "Nordlandsposten", town: "Bodø", years: [1936, 1999], clubIds: ["bodo-glimt", "grand-bodo"], verifiedOn: "1987-06-13-aalesunds-fk-bodo-glimt" },
];

export function findOpponentNewspaper(title: string): OpponentNewspaper | undefined {
  const wanted = title.trim().toLowerCase();
  return OPPONENT_NEWSPAPERS.find((newspaper) => newspaper.title.toLowerCase() === wanted);
}

export interface OpenIssue {
  /** NBs id for utgaven, den som står i lenker til nb.no. */
  id: string;
  urn: string;
  /** Utgivelsesdato som ÅÅÅÅ-MM-DD. */
  issued: string;
}

interface NbIssueItem {
  id: string;
  accessInfo?: NbAccessInfo;
  metadata?: { identifiers?: { urn?: string }; originInfo?: { issued?: string } };
}

/**
 * Søket som lister avisas utgaver dagene etter kampen.
 *
 * Referatet står som regel dagen etter. Etter en lørdagskamp kommer avisa
 * først mandag, og en ukeavis kan bruke fire dager. Vinduet er derfor fire
 * dager, og den tidligste utgaven med treff foretrekkes.
 */
export function buildIssueSearchUrl(title: string, matchDate: string, days = 4): string {
  const params = new URLSearchParams({ q: "*", size: "20" });
  params.append("filter", "mediatype:aviser");
  params.append("filter", `api_title:${title}`);
  params.append("filter", `date:[${shiftDate(matchDate, 1)} TO ${shiftDate(matchDate, days)}]`);
  return `${NB_ITEMS}?${params.toString()}`;
}

/** Utgavene alle kan lese, eldste først. Stengte utgaver gir ingen tekst og tas ikke med. */
export function openIssues(items: NbIssueItem[]): OpenIssue[] {
  return items
    .filter((item) => item.accessInfo?.viewability === "ALL" && (item.accessInfo.accessAllowedFrom ?? "EVERYWHERE") === "EVERYWHERE")
    .flatMap((item) => {
      const urn = item.metadata?.identifiers?.urn;
      const issued = item.metadata?.originInfo?.issued;
      return urn && issued && /^\d{8}$/.test(issued) ? [{ id: item.id, urn, issued: `${issued.slice(0, 4)}-${issued.slice(4, 6)}-${issued.slice(6, 8)}` }] : [];
    })
    .sort((left, right) => left.issued.localeCompare(right.issued) || left.urn.localeCompare(right.urn));
}

export async function findOpenIssues(title: string, matchDate: string, options: FetchJsonOptions = {}): Promise<OpenIssue[]> {
  const response = await fetchJson<{ _embedded?: { items?: NbIssueItem[] } }>(buildIssueSearchUrl(title, matchDate), options);
  return openIssues(response._embedded?.items ?? []);
}

export interface PageHits {
  issue: OpenIssue;
  page: string;
  hits: number;
}

/** Færre treff enn dette er en resultatspalte eller en notis, ikke et referat. */
const REPORT_HITS = 3;

/**
 * Sidene der Aalesund er nevnt, i den rekkefølgen de bør leses.
 *
 * NB sier hvilken side hvert søketreff står på, også når teksten rundt
 * treffet ikke følger med. Det er nok til å finne sportssiden uten å hente
 * alle seksten sidene i utgaven. I avisa til en annen by er «Aalesund» et
 * sjeldent ord, og en side med mange treff er stoff om kampen.
 *
 * Den tidligste utgaven går foran. 1. juni 1982 sto referatet med faktaboks
 * på side 7 med ni treff; dagen etter kom en oppfølging med elleve. Det er
 * referatet som skal leses, og det kommer først. Sider med bare ett eller to
 * treff leses til slutt, uansett dato.
 */
export function rankPages(fragments: Array<{ issue: OpenIssue; pageNumber?: string }>): PageHits[] {
  const pages = new Map<string, PageHits>();
  for (const fragment of fragments) {
    if (!fragment.pageNumber) continue;
    const key = `${fragment.issue.urn} ${fragment.pageNumber}`;
    const entry = pages.get(key) ?? { issue: fragment.issue, page: fragment.pageNumber, hits: 0 };
    entry.hits += 1;
    pages.set(key, entry);
  }
  const thin = (page: PageHits) => (page.hits < REPORT_HITS ? 1 : 0);
  return [...pages.values()].sort((left, right) =>
    thin(left) - thin(right)
    || left.issue.issued.localeCompare(right.issue.issued)
    || right.hits - left.hits
    || Number(left.page) - Number(right.page));
}

/** Skrivemåtene av Aalesund det søkes etter. NB normaliserer ikke aa og å. */
const AAFK_QUERIES = ["Aalesund", "Ålesund"];

export async function findReportPages(issues: OpenIssue[], options: FetchJsonOptions = {}): Promise<PageHits[]> {
  const fragments: Array<{ issue: OpenIssue; pageNumber?: string }> = [];
  for (const issue of issues) {
    for (const query of AAFK_QUERIES) {
      const params = new URLSearchParams({ q: query, fragments: "40", fragSize: "100" });
      const response = await fetchJson<{ contentFragments?: Array<{ pageNumber?: string }> }>(
        `${NB_ITEMS}/${encodeURIComponent(issue.id)}/contentfragments?${params.toString()}`,
        options,
      );
      for (const fragment of response.contentFragments ?? []) fragments.push({ issue, ...(fragment.pageNumber ? { pageNumber: fragment.pageNumber } : {}) });
    }
  }
  return rankPages(fragments);
}

interface IiifManifest {
  sequences?: Array<{ canvases?: Array<{ label?: unknown; "@seeAlso"?: { "@id"?: string } | Array<{ "@id"?: string }> }> }>;
}

/** Avsnittene på én side i en åpen utgave, eller `undefined` når siden ikke finnes. */
export async function readIssuePage(urn: string, page: string, options: FetchJsonOptions = {}): Promise<NewspaperBlock[] | undefined> {
  const manifest = await fetchJson<IiifManifest>(`https://api.nb.no/catalog/v1/iiif/${urn}/manifest`, options);
  const canvas = (manifest.sequences?.[0]?.canvases ?? []).find((candidate) => String(candidate.label) === page);
  const seeAlso = canvas?.["@seeAlso"];
  const altoUrl = Array.isArray(seeAlso) ? seeAlso[0]?.["@id"] : seeAlso?.["@id"];
  return altoUrl ? readNewspaperBlocks(await fetchText(altoUrl, options)) : undefined;
}

function shiftDate(isoDate: string, days: number): string {
  const shifted = new Date(Date.parse(`${isoDate}T12:00:00Z`) + days * 86_400_000);
  return shifted.toISOString().slice(0, 10).replaceAll("-", "");
}
