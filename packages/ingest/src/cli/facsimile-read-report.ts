#!/usr/bin/env node
/**
 * Leser sidene Jev-piloten valgte, rett fra faksimilen.
 *
 * Inndata er en rapport fra `jev-match-report-pilot`. For hver side piloten
 * leste, hentes bildet fra NB i ruter og sendes til en bildemodell sammen med
 * lagene og kampdatoen — ikke resultatet, og ikke noe Jev har svart. Svaret
 * holdes så opp mot både arkivet og piloten.
 *
 * Skriver bare under `.cache/`. Utkastet til fasit må leses over før det
 * legges i testmappa.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { parseArgs } from "node:util";
import { stringify as stringifyYaml } from "yaml";
import { dataDir, loadArchive, repoRoot } from "@aafkstats/schema/load";
import {
  labelScorers,
  pageTiles,
  parseReading,
  printedResult,
  readFacsimile,
  readingPrompt,
  tileUrl,
  type FacsimileReading,
  type PrintedResult,
} from "../facsimile/report-reading.js";
import { fetchBytes, fetchJson } from "../http.js";
import { compareWithLabel, type LabelComparison, type ReportDecision } from "../jev/match-report.js";

const parsed = parseArgs({
  args: process.argv.slice(2).filter((argument, index) => argument !== "--" || index > 0),
  options: {
    report: { type: "string" },
    match: { type: "string" },
    limit: { type: "string" },
    model: { type: "string" },
    "dry-run": { type: "boolean" },
    refresh: { type: "boolean" },
  },
  strict: true,
});

const root = repoRoot();
const reportPath = resolve(root, parsed.values.report ?? ".cache/jev-match-report/report-tidens-krav.json");
// Samme modell som chatten bruker som standard, så nøkkelen i miljøet rekker.
const model = parsed.values.model ?? "gpt-5.6-terra";
const limit = parsed.values.limit === undefined ? Number.MAX_SAFE_INTEGER : Number(parsed.values.limit);
if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit må være et positivt heltall");
const outDir = resolve(root, ".cache/facsimile-read");
const cachePath = resolve(outDir, "answers.json");
const partial = parsed.values.match !== undefined || parsed.values.limit !== undefined;
const outName = `${basename(reportPath, ".json")}${partial ? "-utvalg" : ""}`;
/** Samtidige kall til bildemodellen. NB hentes fortsatt én forespørsel om gangen. */
const IN_FLIGHT = 4;

interface PilotReport {
  matchId: string;
  date: string;
  opponent: string;
  result: string;
  access: string;
  issue: { newspaper: string; issued: string; page: string; issueId: string; url?: string };
  decision?: ReportDecision;
}

interface PageReading {
  matchId: string;
  opponent: string;
  /** Resultatet arkivet fører, sett fra Aalesund. */
  archive: { aafkGoals: number; opponentGoals: number };
  issue: PilotReport["issue"];
  reading?: FacsimileReading;
  printed?: PrintedResult;
  /** Pilotens målscorere mot faksimilens. */
  scorers?: LabelComparison;
  pilot?: { status: string; flags: string[]; otherResult: number; isReport: number };
  error?: string;
}

interface IiifManifest {
  sequences?: Array<{ canvases?: Array<{ label?: unknown; images?: Array<{ resource?: { service?: { "@id"?: string } } }> }> }>;
}

const pilot = JSON.parse(await readFile(reportPath, "utf8")) as { reports: PilotReport[] };
const archive = await loadArchive(dataDir());
const selected = pilot.reports
  .filter((report) => report.access === "full_page" && (!parsed.values.match || report.matchId === parsed.values.match))
  .slice(0, limit);

const tiles = pageTiles();
if (parsed.values["dry-run"]) {
  console.log(`${selected.length} sider, ${tiles.length} ruter per side, modell ${model}. Ingen kall gjort.`);
  process.exit(0);
}

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) throw new Error("OPENAI_API_KEY mangler i miljøet");

await mkdir(outDir, { recursive: true });
const cache: Record<string, { reading: FacsimileReading; inputTokens: number; outputTokens: number }> = existsSync(cachePath)
  ? (JSON.parse(await readFile(cachePath, "utf8")) as typeof cache)
  : {};
const usage = { calls: 0, cached: 0, inputTokens: 0, outputTokens: 0 };
const options = { refresh: false };

let outOfQuota = false;
const readings: PageReading[] = [];
const running = new Set<Promise<void>>();
for (const report of selected) {
  const match = archive.matches.find((candidate) => candidate.id === report.matchId);
  if (!match || match.home.score === null || match.away.score === null) throw new Error(`Kampen ${report.matchId} mangler i arkivet eller har ikke resultat`);
  const isHome = match.home.clubId === "aalesunds-fk";
  const entry: PageReading = {
    matchId: report.matchId,
    opponent: report.opponent,
    archive: { aafkGoals: isHome ? match.home.score : match.away.score, opponentGoals: isHome ? match.away.score : match.home.score },
    issue: report.issue,
    ...(report.decision
      ? {
          pilot: {
            status: report.decision.status,
            flags: report.decision.flags,
            otherResult: report.decision.article.otherResult,
            isReport: report.decision.article.isReport,
          },
        }
      : {}),
  };
  readings.push(entry);

  // Bildene hentes i tur og orden med NBs fartsgrense; modellkallet venter ikke på neste side.
  let urls: string[];
  let images: Uint8Array[];
  try {
    const item = await fetchJson<{ metadata?: { identifiers?: { urn?: string } } }>(`https://api.nb.no/catalog/v1/items/${report.issue.issueId}`, options);
    const urn = item.metadata?.identifiers?.urn;
    if (!urn) throw new Error("utgaven har ingen URN");
    const manifest = await fetchJson<IiifManifest>(`https://api.nb.no/catalog/v1/iiif/${urn}/manifest`, options);
    const canvas = (manifest.sequences?.[0]?.canvases ?? []).find((candidate) => String(candidate.label) === report.issue.page);
    const service = canvas?.images?.[0]?.resource?.service?.["@id"];
    if (!service) throw new Error(`fant ikke bildet av side ${report.issue.page}`);
    urls = tiles.map((tile) => tileUrl(service, tile.region));
    images = [];
    for (const url of urls) images.push(await fetchBytes(url, options));
  } catch (error) {
    entry.error = error instanceof Error ? error.message : String(error);
    console.log(`${report.matchId}: ${entry.error}`);
    continue;
  }

  const prompt = readingPrompt({ date: report.date, opponent: report.opponent, ...report.issue }, tiles.length);
  const key = createHash("sha256").update(JSON.stringify([model, prompt, urls])).digest("hex").slice(0, 32);
  const task = (async () => {
    try {
      let answer = parsed.values.refresh ? undefined : cache[key];
      if (answer) {
        usage.cached += 1;
      } else {
        if (outOfQuota) throw new Error("ikke lest: kontoen hos OpenAI er tom eller sperret");
        answer = await readFacsimile({ apiKey, model, prompt, images });
        cache[key] = answer;
        usage.calls += 1;
        usage.inputTokens += answer.inputTokens;
        usage.outputTokens += answer.outputTokens;
        await writeFile(cachePath, JSON.stringify(cache, null, 1));
      }
      // Leses på nytt også fra cache, så en retting i tolkningen ikke krever nye kall.
      const reading = parseReading(answer.reading);
      entry.reading = reading;
      entry.printed = printedResult(reading, entry.archive);
      if (report.decision) {
        entry.scorers = compareWithLabel({ matchId: report.matchId, aafkScorers: labelScorers(reading) }, report.decision);
      }
      console.log(`${report.matchId}: ${summarise(entry)}`);
    } catch (error) {
      entry.error = error instanceof Error ? error.message : String(error);
      // Uten kreditt feiler hvert kall. Da er det ingen grunn til å prøve resten.
      if (/svarte 429/.test(entry.error)) outOfQuota = true;
      console.log(`${report.matchId}: ${entry.error}`);
    }
  })();
  running.add(task);
  void task.finally(() => running.delete(task));
  if (running.size >= IN_FLIGHT) await Promise.race(running);
}
await Promise.all(running);

await writeFile(resolve(outDir, `${outName}.json`), JSON.stringify({ contract: "facsimile-read-report@1", createdAt: new Date().toISOString(), model, source: reportPath, usage, readings }, null, 1));
await writeFile(resolve(outDir, `${outName}.md`), markdown(readings));
await writeFile(resolve(outDir, `${outName}.labels-utkast.yaml`), stringifyYaml({ labels: readings.filter((entry) => entry.reading).map(draftLabel) }));
console.log(`\n${usage.calls} kall, ${usage.cached} fra cache, ${usage.inputTokens} tokens inn og ${usage.outputTokens} ut.`);
console.log(`Skrev ${resolve(outDir, outName)}.{json,md,labels-utkast.yaml}`);

function score(aafk: number | null, opponent: number | null): string {
  return aafk === null || opponent === null ? "ikke oppgitt" : `${aafk}–${opponent}`;
}

function summarise(entry: PageReading): string {
  const reading = entry.reading!;
  if (!reading.reportFound) return "ingen omtale av kampen på siden";
  const scorers = labelScorers(reading).join(", ") || "ingen navngitt";
  return `trykt ${score(reading.aalesundGoals, reading.opponentGoals)}, arkivet ${score(entry.archive.aafkGoals, entry.archive.opponentGoals)}; målscorere: ${scorers}`;
}

/** Fasitutkastet: navn og tall, og leserens egen merknad. Ingen avistekst. */
function draftLabel(entry: PageReading): Record<string, unknown> {
  const reading = entry.reading!;
  return {
    matchId: entry.matchId,
    issued: entry.issue.issued,
    page: entry.issue.page,
    report: reading.reportFound,
    ...(reading.aalesundGoals !== null && reading.opponentGoals !== null ? { result: [reading.aalesundGoals, reading.opponentGoals] } : {}),
    aafkScorers: reading.reportFound ? labelScorers(reading) : [],
    note: reading.note,
  };
}

function markdown(entries: PageReading[]): string {
  const read = entries.filter((entry) => entry.reading);
  const count = (outcome: PrintedResult) => read.filter((entry) => entry.printed === outcome).length;
  const compared = read.filter((entry) => entry.scorers);
  const sum = (pick: (comparison: LabelComparison) => number) => compared.reduce((total, entry) => total + pick(entry.scorers!), 0);
  const rows = entries.map((entry) => {
    if (!entry.reading) return `| ${entry.matchId} | ${entry.issue.issued} s. ${entry.issue.page} | – | – | – | ${entry.error ?? "ikke lest"} |`;
    const reading = entry.reading;
    const scorers = entry.scorers
      ? `${entry.scorers.found.join(", ") || "ingen"}${entry.scorers.missed.length + entry.scorers.extra.length === 0 ? " ✓" : ` ✗ mangler: ${entry.scorers.missed.join(", ") || "–"}; for mye: ${entry.scorers.extra.join(", ") || "–"}`}`
      : "–";
    return [
      "",
      entry.issue.url ? `[${entry.matchId}](${entry.issue.url})` : entry.matchId,
      `${entry.issue.issued} s. ${entry.issue.page}, rute ${reading.tiles.join(", ") || "–"}`,
      `${score(entry.archive.aafkGoals, entry.archive.opponentGoals)} / ${reading.reportFound ? score(reading.aalesundGoals, reading.opponentGoals) : "ingen omtale"}${entry.printed === "differs" ? " ✗" : ""}`,
      labelScorers(reading).join(", ") || "–",
      scorers,
      `${entry.pilot ? `${entry.pilot.status}; ${entry.pilot.flags.join(", ") || "–"}` : "–"}`,
      "",
    ].join(" | ").trim();
  });
  return [
    `# Faksimilelesing av ${basename(reportPath)}`,
    "",
    `Modell: ${model}. ${read.length} av ${entries.length} sider lest.`,
    "",
    `Resultat på trykk mot arkivet: ${count("agrees")} like, ${count("differs")} ulike, ${count("not_stated")} uten resultat eller uten omtale.`,
    `Pilotens målscorere mot faksimilen i ${compared.length} referater: ${sum((c) => c.expected.length - c.missed.length)} av ${sum((c) => c.expected.length)} funnet, ${sum((c) => c.extra.length)} av ${sum((c) => c.found.length)} kandidater står ikke i faksimilelesingen.`,
    "",
    "| Kamp | Side | Arkiv / trykt (sett fra AaFK) | Målscorere i faksimilen | Pilotens kandidater | Pilotens status |",
    "|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
}
