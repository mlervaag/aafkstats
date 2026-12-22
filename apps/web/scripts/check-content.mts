import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { DEVELOPER_PAGES, deadLinks, leaksIn, readPage, visibleTextOf } from "../lib/built-content";
import type { BuiltPage } from "../lib/built-content";
import { parseDaySlug } from "../lib/day-path";

/**
 * Leser hver ferdige side i bygget og stopper på døde lenker og interne ord.
 *
 * Kjøres etter `next build` med det ekte arkivet. Notatene i dataene er skrevet
 * under innhøstingen, og enhetstestene ser ikke hvilke av dem som når en leser.
 * Det gjør HTML-en. Fixture-arkivet duger ikke: der mangler sidene historiene og
 * rekordlista lenker til.
 */

const build = resolve(import.meta.dirname, "..", ".next");
const root = join(build, "server", "app");
const publicDir = resolve(import.meta.dirname, "..", "public");

const pages = new Map<string, BuiltPage>();
const leaks: string[] = [];
for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".html")) continue;
  const path = `/${file.replaceAll("\\", "/").replace(/\.html$/, "")}`.replace(/^\/index$/, "/");
  const html = readFileSync(join(root, file), "utf8");
  pages.set(path, readPage(path, html));
  if (!DEVELOPER_PAGES.has(path)) leaks.push(...leaksIn(visibleTextOf(html)).map((leak) => `${path}: ${leak}`));
}

if (pages.size < 1000) {
  console.error(`Bare ${pages.size} sider i bygget. Kontrollen trenger det ekte arkivet: kjør «pnpm build» uten AAFK_DATA_DIR.`);
  process.exit(1);
}

const routes = JSON.parse(readFileSync(join(build, "routes-manifest.json"), "utf8")) as {
  staticRoutes: { page: string }[];
  redirects: { source: string }[];
};
const fixed = new Set([...routes.staticRoutes.map((route) => route.page), ...routes.redirects.map((redirect) => redirect.source)]);

/** Adresser uten ferdig side: ruter som svarer selv, filer i public/ og datoer uten egen side. */
function servedOnRequest(path: string): boolean {
  if (fixed.has(path) || existsSync(join(publicDir, path))) return true;
  if (path.startsWith("/api/")) return existsSync(join(root, path, "route.js"));
  const day = /^\/pa-denne-dagen\/([^/]+)$/.exec(path);
  return day !== null && parseDaySlug(day[1]!) !== null;
}

const dead = deadLinks(pages, servedOnRequest);

function report(title: string, problems: string[]): void {
  if (problems.length === 0) return;
  console.error(`\n${title} (${problems.length}):`);
  for (const problem of problems.slice(0, 40)) console.error(`  ✗ ${problem}`);
  if (problems.length > 40) console.error(`  … og ${problems.length - 40} til`);
}
report("Døde lenker", dead);
report("Interne ord som når leseren", leaks);

if (dead.length + leaks.length > 0) {
  console.error("\nEt notat i dataene kan rettes der, eller få en forklaring i packages/query/src/source-note.ts.");
  process.exit(1);
}
const links = new Set([...pages.values()].flatMap((page) => [...page.links]));
console.log(`${pages.size} sider og ${links.size} interne lenker er i orden.`);
