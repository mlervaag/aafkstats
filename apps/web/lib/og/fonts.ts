import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Skriftene delingsbildene settes med.
 *
 * Uten egne skrifter tegner bildegeneratoren alt med én innebygd skrift i én
 * vekt. Det var derfor de gamle bildene så flate ut: `fontWeight: 800` sto i
 * koden, men ble tegnet som vanlig tekst, og overskriften var ikke til å skille
 * fra brødteksten i en feed.
 *
 * Nettstedet bruker en seriff til overskrifter og en grotesk til tall og
 * etiketter, og bildene skal kjennes igjen som samme sted. Source Serif 4 og
 * Inter er begge under SIL Open Font License (lisensene ligger ved siden av
 * filene). De ligger i repoet og leses fra disk, fordi nettstedet ikke henter
 * noe utenfra, og et bilde som må hente skrift fra en annen vert, feiler den
 * dagen verten gjør det.
 *
 * Hver vekt finnes i to deler: latin og latin-ext. Latin dekker norsk; latin-ext
 * trengs for spillere som Đurđić og Kovačević. Bildegeneratoren leter gjennom
 * alle filene med samme familienavn etter et tegn den mangler.
 *
 * WOFF og ikke WOFF2: bildegeneratoren leser ikke WOFF2.
 */

const FONT_DIR = "assets/og-fonts";

type Weight = 400 | 500 | 600 | 700;

interface FontFile {
  name: string;
  file: string;
  weight: Weight;
}

const FILES: FontFile[] = [
  ...(["latin", "latin-ext"] as const).flatMap((subset) => [
    { name: "Serif", file: `source-serif-4-${subset}-600-normal.woff`, weight: 600 as const },
    { name: "Serif", file: `source-serif-4-${subset}-700-normal.woff`, weight: 700 as const },
    { name: "Sans", file: `inter-${subset}-400-normal.woff`, weight: 400 as const },
    { name: "Sans", file: `inter-${subset}-500-normal.woff`, weight: 500 as const },
    { name: "Sans", file: `inter-${subset}-700-normal.woff`, weight: 700 as const },
  ]),
];

/**
 * Mappa med skriftene.
 *
 * Samme kandidater som arkivfilen i `@aafkstats/db`: Next i produksjon og
 * utvikling kjører med `apps/web` som arbeidsmappe, testene fra repo-rota.
 */
function fontDir(): string {
  const candidates = [resolve(process.cwd(), FONT_DIR), resolve(process.cwd(), "apps/web", FONT_DIR)];
  const found = candidates.find((dir) => existsSync(dir));
  if (!found) throw new Error(`Fant ikke skriftene til delingsbildene (cwd: ${process.cwd()}).`);
  return found;
}

export interface OgFont {
  name: string;
  data: ArrayBuffer;
  weight: Weight;
  style: "normal";
}

let loaded: OgFont[] | null = null;

/** Skriftene, lest fra disk én gang per prosess. */
export function ogFonts(): OgFont[] {
  if (loaded) return loaded;
  const dir = fontDir();
  loaded = FILES.map(({ name, file, weight }) => {
    const buffer = readFileSync(resolve(dir, file));
    const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    return { name, data, weight, style: "normal" as const };
  });
  return loaded;
}
