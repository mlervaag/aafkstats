import { INTERNAL_WORDS } from "./chat-check";

/**
 * Kontrollen av de ferdig bygde sidene, uten filer og uten Next, så reglene kan
 * testes for seg. `scripts/check-content.mts` leser bygget og bruker dem.
 */

/**
 * Tekst som ikke skal nå en leser: ordene spørsmålssvarene heller ikke får
 * bruke, ord fra innhøstingen, kolonnenavn og verdier som ikke ble satt inn.
 */
const LEAKS: RegExp[] = [
  INTERNAL_WORDS,
  /(?<![\w/.-])canonical[\w-]*/iu,
  /(?<!\p{L})kanonis\p{L}*/iu,
  /(?<!\p{L})(?:parser|resolver)(?:en|ens|e|ne)?(?!\p{L})/iu,
  /\b(?:contentsearch|accepted_risk|search_only|machine_ocr)\b/iu,
  // Kolonnenavn og regelnavn: to eller flere ord med understrek mellom.
  /(?<![\w/.@-])[a-z]+(?:_[a-z]+)+(?![\w/-])/u,
  /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\bTBD\b/u,
];

/**
 * Sidene som er skrevet for utviklere og viser datamodellen med vilje.
 *
 * Reglene for døde lenker gjelder også her.
 */
export const DEVELOPER_PAGES = new Set(["/data", "/utviklere", "/api-docs"]);

/** Elementer der innholdet ikke er løpende tekst. */
const NOT_PROSE = new Set(["script", "style", "template", "code", "pre"]);

/** Teksten leseren ser, uten kode, kommentarer og nettadresser. */
export function visibleTextOf(html: string): string {
  let text = "";
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) {
      text += html.slice(at);
      break;
    }
    text += html.slice(at, open);
    if (html.startsWith("<!--", open)) {
      // React deler tekst med tomme kommentarer. De skal ikke dele ord.
      const end = html.indexOf("-->", open);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    const close = html.indexOf(">", open);
    if (close < 0) break;
    text += " ";
    const name = /^<([a-z]+)/i.exec(html.slice(open, open + 12))?.[1]?.toLowerCase() ?? "";
    const end = NOT_PROSE.has(name) ? html.indexOf(`</${name}>`, close) : -1;
    at = end < 0 ? close + 1 : end + name.length + 3;
  }
  return text
    .replace(/&(?:nbsp|#160|#xa0);/gi, " ")
    .replace(/&(?:quot|#x27|#39);/gi, "'")
    .replace(/&amp;/g, "&")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ");
}

/** Interne ord i teksten, med litt av setningen rundt. */
export function leaksIn(text: string): string[] {
  // Flere regler kan treffe samme ord. Det er ett funn.
  const found = new Map<number, string>();
  for (const pattern of LEAKS) {
    const match = pattern.exec(text);
    if (!match || found.has(match.index)) continue;
    found.set(match.index, `«${match[0]}» i «…${text.slice(Math.max(0, match.index - 50), match.index + match[0].length + 40).trim()}…»`);
  }
  return [...found.values()];
}

export interface BuiltPage {
  ids: Set<string>;
  /** Interne lenker, slik de står: «/kamp/x#mal», med egen side foran rene ankre. */
  links: Set<string>;
}

export function readPage(path: string, html: string): BuiltPage {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!));
  const links = new Set<string>();
  for (const match of html.matchAll(/<a\s[^>]*?href="((?:\/(?!\/)|#)[^"]*)"/g)) {
    const href = match[1]!.replace(/&amp;/g, "&");
    links.add(href.startsWith("#") ? path + href : href);
  }
  return { ids, links };
}

/**
 * Lenkene som ikke leder noe sted, som «fra side → mål».
 *
 * `servedOnRequest` svarer for adressene bygget ikke har en ferdig side til.
 */
export function deadLinks(pages: ReadonlyMap<string, BuiltPage>, servedOnRequest: (path: string) => boolean): string[] {
  const dead = new Map<string, string>();
  for (const [from, page] of pages) {
    for (const link of page.links) {
      if (dead.has(link)) continue;
      const [address, hash] = link.split("#", 2);
      const path = decodeURI(address!.split("?")[0]!);
      const target = pages.get(path);
      if (!target) {
        if (!servedOnRequest(path)) dead.set(link, `${from} lenker til ${link}, som ikke finnes`);
      } else if (hash && !target.ids.has(decodeURIComponent(hash))) {
        dead.set(link, `${from} lenker til ${link}, men siden har ikke noe med den id-en`);
      }
    }
  }
  return [...dead.values()];
}
