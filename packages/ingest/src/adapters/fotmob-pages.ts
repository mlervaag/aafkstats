import { fetchJson, fetchText } from "../http.js";
import type { FetchJsonOptions } from "../http.js";

/**
 * Reserveløp mot FotMobs offentlige sider når API-et nekter oss.
 *
 * ## Hvorfor dette finnes
 *
 * `/api/data/…` er et udokumentert endepunkt, og det kan stenge uten varsel. Det
 * gjorde det 2026-12-05: hvert endepunkt svarte 401, og etter-kamp meldte da
 * «kilden har ikke sluttresultat ennå» om en kamp som var ferdigspilt. Samme
 * opplysninger står i sidene en leser får opp i nettleseren, i `__NEXT_DATA__`,
 * i samme form som API-svaret. Eieren har besluttet at rutinen kan falle tilbake
 * dit (providers/fotmob.yaml gjelder fortsatt: bare fakta, fartsgrense, ingen
 * omgåelse).
 *
 * ## Hva det ikke er
 *
 * Det er ikke en omgåelse. Vi ber om de samme offentlige HTML-sidene som en
 * leser, med vår egen User-Agent og samme fartsgrense og cache som alt annet.
 * Faller sidene også med 401/403 gir vi opp og lar feilen stå — vi etterligner
 * aldri en nettleser og leter ikke etter signaturer.
 *
 * Reserven slår bare inn på 401 og 403. Alle andre feil (404, 5xx, nettverk)
 * er ikke tegn på at API-et er stengt, og skal ikke skjules.
 */

const SITE = "https://www.fotmob.com";

/** Sidene som svarer med samme innhold som hvert API-endepunkt. */
export const fotmobPageUrl = {
  /** `/leagues` har tabell, runderekke og kampliste, som API-et. */
  league: (leagueId: string, season: string) =>
    `${SITE}/leagues/${encodeURIComponent(leagueId)}?season=${encodeURIComponent(season)}`,
  /** `/matchDetails`: sidens `general`, `header` og `content`. */
  match: (matchId: string) => `${SITE}/match/${encodeURIComponent(matchId)}`,
  /**
   * `/teams`: lagprofilen ligger under `fallback["team-<id>"]`, ikke rett i
   * pageProps. Adressen uten navn omdirigerer til lagets egen side.
   */
  team: (teamId: string) => `${SITE}/teams/${encodeURIComponent(teamId)}`,
};

const denied = (error: unknown) => error instanceof Error && /^40[13] /.test(error.message);

let warned = false;

/** Leser `props.pageProps` ut av en Next.js-side. */
export function parsePageProps<T>(html: string, url: string): T {
  const match = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!match) throw new Error(`fant ingen sidedata (__NEXT_DATA__) på ${url}`);
  const props = (JSON.parse(match[1]!) as { props?: { pageProps?: T } }).props?.pageProps;
  if (props === undefined) throw new Error(`sidedataene på ${url} mangler pageProps`);
  return props;
}

/**
 * API først. Nekter det (401/403), leses den offentlige siden med samme innhold.
 *
 * `fromPage` trengs der siden pakker innholdet inn et annet sted enn API-et gjør
 * (lagprofilen). Uten den er pageProps selve API-svaret.
 */
export async function fetchFotmobWithPageFallback<T, P = T>(
  apiUrl: string,
  pageUrl: string,
  options: FetchJsonOptions = {},
  fromPage: (props: P) => T = (props) => props as unknown as T,
): Promise<T> {
  try {
    return await fetchJson<T>(apiUrl, options);
  } catch (error) {
    if (!denied(error)) throw error;
    if (!warned) {
      warned = true;
      console.error("NB: FotMob-API-et nekter tilgang (401/403). Leser de offentlige sidene i stedet.");
    }
    return fromPage(parsePageProps<P>(await fetchText(pageUrl, options), pageUrl));
  }
}

/** Bare til tester. */
export function resetFallbackWarning(): void {
  warned = false;
}
