import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cache } from "react";
import type { Referat } from "./referat-format";

/**
 * Avisreferatene kampsiden viser.
 *
 * Bare kampsiden skal importere denne fila. Teksten er gjengitt med tillatelse
 * til å stå på kampsidene, ikke til å inngå i det åpne datasettet, så den skal
 * aldri nå API-et, MCP, nedlastingene, søket eller delingsbildene. En test
 * (`test/referat.test.ts`) holder lista over hvem som importerer den kort.
 *
 * `.data/referat.json` skrives av `scripts/referat.mts` før bygget. Mangler
 * fila, har kampsidene bare ingen referat.
 */
const loadAll = cache((): Map<string, Referat[]> => {
  // Samme kandidater som arkivfila: cwd er apps/web i Next, repo-rota i tester.
  const file = [join(process.cwd(), ".data", "referat.json"), join(process.cwd(), "apps/web/.data", "referat.json")]
    .find((candidate) => existsSync(candidate));
  const byMatch = new Map<string, Referat[]>();
  if (!file) return byMatch;
  const all = JSON.parse(readFileSync(file, "utf8")) as Referat[];
  for (const referat of all) {
    for (const matchId of referat.matches) {
      const list = byMatch.get(matchId) ?? [];
      list.push(referat);
      byMatch.set(matchId, list);
    }
  }
  return byMatch;
});

const KIND_ORDER: Record<Referat["kind"], number> = { referat: 0, notis: 1, intervju: 2, kommentar: 3, forhand: 4 };

/** Referatene om én kamp: selve referatet først, så resten etter dato. */
export function getMatchReferat(matchId: string): Referat[] {
  return [...(loadAll().get(matchId) ?? [])].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.date.localeCompare(b.date),
  );
}
