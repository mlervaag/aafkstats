import { readFile } from "node:fs/promises";
import type { z } from "zod";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArchiveYaml as parseYaml } from "../yaml.js";
import { repoRoot } from "../load.js";
import { source } from "../source.js";
import { provider } from "../entities.js";
import { publicationExtraction } from "../extraction.js";
import { sourceResultCollection } from "../source-result.js";
import { person } from "../person.js";
import { organizationSnapshot } from "../organization.js";
import { historicalObservation } from "../historical-observation.js";
import { match } from "../match.js";
import { preservationExceptionKey, type PreservationException } from "../preservation-exceptions.js";
import { loadAuthorizedExceptions, loadExceptionsInHead } from "../historical/archive-load.js";
import { getDefaultBaseRevision, loadYamlMap, resolveGitSha } from "../historical/git.js";
import { harvestBatchManifest } from "../historical/harvest-manifest.js";
import { auditHarvestBatch, type HarvestAuditReport } from "../historical/harvest-audit-engine.js";

const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

export interface HarvestCheckCliOptions {
  batchId?: string;
  file?: string;
  /** Alle `--file` i rekkefølge. `file` er den første, for kall som sjekker én batch. */
  files?: string[];
  base?: string;
  head?: string;
  json?: boolean;
}

export function parseCheckCliArgs(args: string[]): HarvestCheckCliOptions {
  const options: HarvestCheckCliOptions = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--batch" && args[i + 1] !== undefined) {
      options.batchId = args[++i]!;
    } else if (arg === "--file" && args[i + 1] !== undefined) {
      const file = args[++i]!;
      options.file ??= file;
      (options.files ??= []).push(file);
    } else if (arg === "--base" && args[i + 1] !== undefined) {
      options.base = args[++i]!;
    } else if (arg === "--head" && args[i + 1] !== undefined) {
      options.head = args[++i]!;
    } else if (arg === "--json") {
      options.json = true;
    }
  }
  return options;
}

export function formatHarvestConsoleReport(report: HarvestAuditReport): string {
  const lines: string[] = [];

  lines.push(`${BOLD}Historical Harvest Batch${RESET}`);
  lines.push(`${DIM}────────────────────────────────────────${RESET}`);
  lines.push("");
  lines.push(`${BOLD}Batch:${RESET}      ${CYAN}${report.manifest.id}${RESET}`);
  lines.push(`${BOLD}Profile:${RESET}    ${report.manifest.profile} (${report.profileName})`);
  lines.push(`${BOLD}Mode:${RESET}       ${report.mode}`);
  lines.push(`${BOLD}Status:${RESET}     ${report.status === "complete" ? GREEN : YELLOW}${report.status}${RESET}`);
  lines.push("");

  const pad = (label: string, count: string | number, color = RESET) =>
    `${label.padEnd(28)} ${color}${String(count).padStart(6)}${RESET}`;

  lines.push(`${BOLD}Sources${RESET}`);
  lines.push(`${DIM}────────────────────────────────────────${RESET}`);
  lines.push(pad("In scope:", report.sourcesSummary.inScope));
  lines.push(pad("Reviewed:", report.sourcesSummary.reviewed, report.sourcesSummary.reviewed > 0 ? GREEN : RESET));
  lines.push(pad("Reprints:", report.sourcesSummary.reprints));
  lines.push(pad("Unavailable:", report.sourcesSummary.unavailable));
  if (report.sourcesSummary.outOfScope > 0) {
    lines.push(pad("Out of scope:", report.sourcesSummary.outOfScope));
  }
  if (report.sourcesSummary.unknown > 0) {
    lines.push(pad("Unknown review status:", report.sourcesSummary.unknown, YELLOW));
  }
  lines.push("");

  lines.push(`${BOLD}Pages${RESET}`);
  lines.push(`${DIM}────────────────────────────────────────${RESET}`);
  lines.push(pad("Available pages:", report.pagesSummary.expected));
  lines.push(pad("Reviewed:", report.pagesSummary.reviewed, report.pagesSummary.isFull ? GREEN : YELLOW));
  lines.push(pad("Coverage:", `${report.pagesSummary.coveragePct}%`, report.pagesSummary.isFull ? GREEN : YELLOW));
  lines.push("");

  lines.push(`${BOLD}Findings${RESET}`);
  lines.push(`${DIM}────────────────────────────────────────${RESET}`);
  lines.push(pad("Total findings:", report.findingsSummary.total));
  lines.push(pad("Normalized:", report.findingsSummary.normalized, report.findingsSummary.normalized > 0 ? GREEN : RESET));
  lines.push(pad("Unresolved:", report.findingsSummary.unresolved, report.findingsSummary.unresolved > 0 ? YELLOW : RESET));
  lines.push(pad("Missing disposition:", report.findingsSummary.missingDisposition, report.findingsSummary.missingDisposition > 0 ? RED : GREEN));
  lines.push("");

  lines.push(`${BOLD}Targets${RESET}`);
  lines.push(`${DIM}────────────────────────────────────────${RESET}`);
  lines.push(pad("Person targets:", report.targetsSummary.personTargets));
  lines.push(pad("Roles:", report.targetsSummary.roles));
  lines.push(pad("Source-results:", report.targetsSummary.sourceResults));
  lines.push(pad("Canonical matches:", report.targetsSummary.canonicalMatches));
  lines.push(pad("Observations:", report.targetsSummary.observations));
  lines.push(pad("Snapshots:", report.targetsSummary.snapshots));
  lines.push("");

  lines.push(`${BOLD}Preservation${RESET}`);
  lines.push(`${DIM}────────────────────────────────────────${RESET}`);
  lines.push(pad("Destructive changes:", report.preservation.destructiveChanges, report.preservation.destructiveChanges > 0 ? RED : GREEN));
  lines.push(pad("Approved exceptions:", report.preservation.approvedExceptions));
  lines.push("");

  if (report.issues.length > 0) {
    lines.push(`${BOLD}Audit Issues:${RESET}`);
    for (const issue of report.issues) {
      const icon = issue.type === "error" ? `${RED}✗${RESET}` : `${YELLOW}!${RESET}`;
      lines.push(`  ${icon} [${issue.category}] ${issue.message}`);
    }
    lines.push("");
  }

  if (report.passed) {
    lines.push(`${GREEN}✓ PASS${RESET}`);
  } else {
    lines.push(`${RED}✗ FAIL${RESET}`);
  }

  return lines.join("\n");
}

/**
 * Om sjekken ser bakover fra revisjonen batchen ble høstet fra, i stedet for å avgjøre en
 * ny endring. Det gjelder når `--base` mangler og manifestet har `baseRevision`, slik CI
 * kjører alle batchene etter hver push til main. En PR får alltid `--base`.
 */
export function checksSinceHarvest(options: HarvestCheckCliOptions, baseRevision: string | undefined): boolean {
  return options.base === undefined && Boolean(baseRevision);
}

/**
 * Unntakene batch-sjekken godtar.
 *
 * For en ny endring (`--base`) leses de slik bevaringskontrollen leser dem: bare det som
 * sto i BASE, er godkjent. Leste sjekken bare HEAD, ville et unntak som endringen har
 * brukt og flyttet til arkivfila, ikke lenger gjelde, mens et unntak lagt inn i samme
 * endring ville godkjent sin egen sletting.
 *
 * Ser sjekken bakover fra revisjonen batchen ble høstet fra (`sinceHarvest`), dekker
 * spennet alt som er slått sammen på main siden. Da gjelder også unntakene som er brukt i
 * mellomtiden og flyttet til arkivfila, og de som venter i unntaksfila: hvert av dem kom
 * inn i en egen PR og ble godkjent der. Uten dem ble main rød etter hver godkjent endring
 * som en eldre batch berører, slik den var fra #327 til denne rettelsen.
 */
export async function loadHarvestExceptions(
  baseSha: string,
  headSha: string | "working-tree",
  root: string,
  { sinceHarvest = false }: { sinceHarvest?: boolean } = {},
): Promise<PreservationException[]> {
  const { authorized } = await loadAuthorizedExceptions(baseSha, headSha, root);
  if (!sinceHarvest) return authorized;

  const seen = new Set(authorized.map(preservationExceptionKey));
  const merged = (await loadExceptionsInHead(headSha, root)).filter((ex) => {
    const key = preservationExceptionKey(ex);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...authorized, ...merged];
}

/**
 * Innlest data delt mellom batchene i én kjøring.
 *
 * Hver batch leser hele arkivet på nytt, både slik det er nå og ved
 * revisjonen den sammenlignes med. De fleste batchene sammenlignes med samme
 * revisjon, så CI brukte rundt 100 sekunder på å lese de samme filene 26
 * ganger. Innlesingen avhenger bare av revisjon og mappe, og resultatene
 * leses uten å endres, så de kan deles.
 */
export type HarvestLoadCache = Map<string, Promise<unknown>>;

function cached<T>(cache: HarvestLoadCache, key: string, load: () => Promise<T>): Promise<T> {
  let hit = cache.get(key) as Promise<T> | undefined;
  if (!hit) {
    hit = load();
    cache.set(key, hit);
  }
  return hit;
}

export async function runHarvestCheck(
  options: HarvestCheckCliOptions,
  root = repoRoot(),
  cache: HarvestLoadCache = new Map(),
): Promise<HarvestAuditReport> {
  let manifestFilePath: string;
  if (options.file) {
    manifestFilePath = resolve(root, options.file);
  } else if (options.batchId) {
    manifestFilePath = resolve(root, `data/harvests/${options.batchId}.yaml`);
  } else {
    throw new Error("Må oppgi enten --batch <batch-id> eller --file <sti-til-manifest>");
  }

  if (!existsSync(manifestFilePath)) {
    throw new Error(`Batchmanifest «${manifestFilePath}» finnes ikke`);
  }

  const rawContent = await readFile(manifestFilePath, "utf8");
  const rawParsed = parseYaml(rawContent);
  const parseRes = harvestBatchManifest.safeParse(rawParsed);

  if (!parseRes.success) {
    throw new Error(`Ugyldig batchmanifest-skjema:\n${parseRes.error.issues.map((e) => `  ${e.path.join(".")}: ${e.message}`).join("\n")}`);
  }

  const manifest = parseRes.data;

  let baseRef = options.base ?? manifest.baseRevision;
  const headRef = options.head ?? "working-tree";

  if (!baseRef) {
    baseRef = await getDefaultBaseRevision(root);
  }

  const baseSha = await resolveGitSha(baseRef, root);
  const headSha = headRef === "working-tree" ? "working-tree" : await resolveGitSha(headRef, root);

  // Hver mappe leses alltid med samme filter og id-funksjon her, så revisjon og
  // mappe er nok som nøkkel.
  const loadShared = <TSchema extends z.ZodTypeAny>(
    ref: string | null,
    relativeDir: string,
    schema: TSchema,
    getId?: (item: z.output<TSchema>, file: string) => string,
    filterFile?: (file: string) => boolean,
  ) =>
    cached(cache, `${root}|${ref ?? "working-tree"}|${relativeDir}`, () =>
      loadYamlMap(ref, relativeDir, schema, root, getId, filterFile));

  // Last kilder og providers
  const sourcesLoad = await loadShared(null, "data/sources", source);
  const providersLoad = await loadShared(null, "data/providers", provider);
  const extractionsLoad = await loadShared(null, "data/extractions", publicationExtraction);
  const sourceResultsLoad = await loadShared(null, "data/source-results", sourceResultCollection);

  const basePeopleLoad = await loadShared(baseSha, "data/people", person);
  const headPeopleLoad = await loadShared(headRef === "working-tree" ? null : headSha, "data/people", person);

  const baseSourceResultsLoad = await loadShared(baseSha, "data/source-results", sourceResultCollection);
  const headSourceResultsLoad = await loadShared(headRef === "working-tree" ? null : headSha, "data/source-results", sourceResultCollection);

  const baseSnapshotsLoad = await loadShared(baseSha, "data/organization/snapshots", organizationSnapshot);
  const headSnapshotsLoad = await loadShared(headRef === "working-tree" ? null : headSha, "data/organization/snapshots", organizationSnapshot);

  const isTopLevelObservation = (f: string) => !f.replace(/^data\/observations\//, "").includes("/");
  const baseObservationsLoad = await loadShared(baseSha, "data/observations", historicalObservation, undefined, isTopLevelObservation);
  const headObservationsLoad = await loadShared(headRef === "working-tree" ? null : headSha, "data/observations", historicalObservation, undefined, isTopLevelObservation);

  const baseManifestsLoad = await loadShared(baseSha, "data/harvests", harvestBatchManifest);

  const isMatchFile = (f: string) => f.includes("/matches/");
  const baseMatchesLoad = await loadShared(baseSha, "data/seasons", match, (m) => m.id, isMatchFile);
  const headMatchesLoad = await loadShared(headRef === "working-tree" ? null : headSha, "data/seasons", match, (m) => m.id, isMatchFile);

  const allLoadErrors = [
    ...sourcesLoad.errors,
    ...providersLoad.errors,
    ...extractionsLoad.errors,
    ...sourceResultsLoad.errors,
    ...basePeopleLoad.errors,
    ...headPeopleLoad.errors,
    ...baseSourceResultsLoad.errors,
    ...headSourceResultsLoad.errors,
    ...baseSnapshotsLoad.errors,
    ...headSnapshotsLoad.errors,
    ...baseObservationsLoad.errors,
    ...headObservationsLoad.errors,
    ...baseMatchesLoad.errors,
    ...headMatchesLoad.errors,
    // Et BASE-manifest som ikke lastes, gjør created/enriched-kontrollen blind
    // uten å si det. Da skal kjøringen stoppe, ikke gå videre med tom kunnskap.
    ...baseManifestsLoad.errors,
  ];

  if (allLoadErrors.length > 0) {
    throw new Error(
      `Skjema-/lastefeil under innlesing av data:\n${allLoadErrors.map((e) => `  ${e.file}: ${e.message}`).join("\n")}`,
    );
  }

  const exceptions = await loadHarvestExceptions(baseSha, headSha, root, {
    sinceHarvest: checksSinceHarvest(options, manifest.baseRevision),
  });

  const report = auditHarvestBatch({
    manifest,
    allSources: sourcesLoad.items,
    allProviders: providersLoad.items,
    allExtractions: extractionsLoad.items,
    allSourceResults: sourceResultsLoad.items,
    basePeople: basePeopleLoad.items,
    headPeople: headPeopleLoad.items,
    baseSourceResults: baseSourceResultsLoad.items,
    headSourceResults: headSourceResultsLoad.items,
    baseSnapshots: baseSnapshotsLoad.items,
    headSnapshots: headSnapshotsLoad.items,
    baseObservations: baseObservationsLoad.items,
    headObservations: headObservationsLoad.items,
    baseMatches: baseMatchesLoad.items,
    headMatches: headMatchesLoad.items,
    exceptions,
    baseManifests: baseManifestsLoad.items,
    baseSha,
    headSha,
  });

  return report;
}

/**
 * Sjekker én batch, eller flere med `--file a --file b`. Flere batcher i samme
 * kjøring deler innlesingen (se `HarvestLoadCache`). Alle sjekkes og skrives ut
 * før kjøringen feiler, så én ødelagt batch ikke skjuler de andre.
 */
export async function main() {
  const options = parseCheckCliArgs(process.argv.slice(2));
  const runs: HarvestCheckCliOptions[] = options.files && options.files.length > 1
    ? options.files.map((file) => ({ ...options, file, files: [file] }))
    : [options];
  const cache: HarvestLoadCache = new Map();
  let failed = false;
  for (const run of runs) {
    try {
      const report = await runHarvestCheck(run, repoRoot(), cache);
      if (runs.length > 1 && !run.json) console.log(`\n${BOLD}${run.file}${RESET}`);
      console.log(run.json ? JSON.stringify(report, null, 2) : formatHarvestConsoleReport(report));
      if (!report.passed) failed = true;
    } catch (err) {
      console.error(`${RED}HARVEST_CHECK_ERROR:${RESET} ${run.file ?? run.batchId ?? ""} ${String(err)}`);
      failed = true;
    }
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1]?.includes("historical-harvest-check")) {
  await main();
}
