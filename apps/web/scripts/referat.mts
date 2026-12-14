/**
 * Henter de publiserte avisreferatene inn i bygget.
 *
 * Avskriftene ligger i det private repoet `mlervaag/aafkstats-referat`. Dette
 * skriptet kjører før `next build` og skriver de som skal vises til
 * `.data/referat.json`, som bare kampsiden leser. Fila er ignorert av git og
 * kommer aldri inn i arkivfila, nedlastingene, API-et eller MCP.
 *
 * Kilden velges slik:
 *   1. `REFERAT_DIR` — en lokal utsjekk av det private repoet (utvikling, tester).
 *   2. `REFERAT_REPO_TOKEN` — en GitHub-nøkkel med lesetilgang til repoet. Satt i
 *      Vercel for produksjon og forhåndsvisninger.
 *   3. Ingen av dem — bygget fortsetter uten referat. Forks og bidragsytere
 *      bygger dermed som før.
 *
 * Loggen sier bare hvor mange referat som kom med, aldri noe av teksten.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkReferat, collectReferat } from "../lib/referat-collect";

const REPO = "mlervaag/aafkstats-referat";
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = join(webRoot, ".data", "referat.json");

async function downloadRepo(token: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "referat-"));
  const response = await fetch(`https://api.github.com/repos/${REPO}/tarball/main`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
  });
  if (!response.ok) {
    // Bygget stopper heller enn å fjerne alle referat i stillhet. Utløpt eller
    // feil nøkkel er den vanlige grunnen: lag en ny og bytt REFERAT_REPO_TOKEN i Vercel.
    throw new Error(`Referat: GitHub svarte ${response.status} for ${REPO}. Sjekk REFERAT_REPO_TOKEN i Vercel.`);
  }
  const archive = join(dir, "repo.tar.gz");
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
  execFileSync("tar", ["-xzf", archive, "-C", dir, "--strip-components=1"]);
  rmSync(archive);
  return dir;
}

/** Alle kamp-id-er i arkivet: filnavnene i data/seasons/<år>/matches. */
function archiveMatchIds(): Set<string> {
  const seasons = resolve(webRoot, "../../data/seasons");
  const ids = new Set<string>();
  for (const year of readdirSync(seasons)) {
    let files: string[] = [];
    try {
      files = readdirSync(join(seasons, year, "matches"));
    } catch {
      continue;
    }
    for (const file of files) if (file.endsWith(".yaml")) ids.add(file.slice(0, -5));
  }
  return ids;
}

/** `--check`: den strenge kontrollen det private repoet kjører i CI. */
function check(root: string): void {
  const errors = checkReferat(root, archiveMatchIds());
  for (const error of errors) console.error(error);
  if (errors.length > 0) process.exit(1);
  console.log("Referat: kontrollen fant ingen feil.");
}

async function main(): Promise<void> {
  if (process.argv.includes("--check")) {
    if (!process.env.REFERAT_DIR) throw new Error("--check trenger REFERAT_DIR");
    check(resolve(process.env.REFERAT_DIR));
    return;
  }
  mkdirSync(dirname(outFile), { recursive: true });
  const localDir = process.env.REFERAT_DIR;
  const token = process.env.REFERAT_REPO_TOKEN;

  let root: string | null = null;
  let cleanup = false;
  if (localDir) {
    root = resolve(localDir);
  } else if (token) {
    root = await downloadRepo(token);
    cleanup = true;
  }

  if (!root) {
    writeFileSync(outFile, "[]\n");
    console.log("Referat: ingen kilde satt (REFERAT_DIR eller REFERAT_REPO_TOKEN). Bygger uten referat.");
    return;
  }

  try {
    const { referat, skipped, invalid } = collectReferat(root);
    if (invalid.length > 0) {
      // Det private repoets kontroll skal ha stoppet dette. Bygget feiler i
      // stedet for å publisere halvveis, så feilen blir sett.
      throw new Error(`Referat: ${invalid.length} fil(er) følger ikke formatet: ${invalid.join(", ")}`);
    }
    writeFileSync(outFile, `${JSON.stringify(referat)}\n`);
    console.log(`Referat: ${referat.length} publisert, ${skipped} ikke publisert.`);
  } finally {
    if (cleanup) rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
