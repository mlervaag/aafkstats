#!/usr/bin/env node
/**
 * Holder kildepåstandene i `data/source-results/` opp mot OCR-teksten på siden
 * de viser til.
 *
 * Verktøyet avgjør ingenting. Det peker ut påstandene som ikke lar seg finne
 * på siden sin, så de kan leses i faksimile. Med `--whole-volume` leter det
 * også etter dem på de andre sidene i bindet, for å skille en feil
 * sidehenvisning fra en påstand kilden ikke har.
 *
 * Skriver bare under `.cache/`.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { dataDir, loadArchive, repoRoot } from "@aafkstats/schema/load";
import { fetchJson, fetchText } from "../http.js";
import { ocrSupport, readOcrLines, SUPPORTED, type OcrLine, type OcrSupport } from "../source-results/ocr-support.js";

const parsed = parseArgs({
  args: process.argv.slice(2).filter((argument, index) => argument !== "--" || index > 0),
  options: {
    source: { type: "string" },
    "whole-volume": { type: "boolean" },
  },
  strict: true,
});

/** Standard er medlemsbladene: det var der påstander uten dekning ble funnet. */
const filter = parsed.values.source ?? "medlemsblad";
const root = repoRoot();
const outDir = resolve(root, ".cache/source-results-ocr-check");

interface IiifManifest {
  sequences?: Array<{ canvases?: Array<{ label?: unknown; "@seeAlso"?: { "@id"?: string } | Array<{ "@id"?: string }> }> }>;
}

interface ClaimCheck {
  sourceId: string;
  claimId: string;
  year: number;
  no: number;
  page: number;
  opponent: string | null;
  score: [number, number] | null;
  matchId: string | null;
  support: OcrSupport | "no_score" | "no_page";
  /** Andre sider i bindet der motstanderen og resultatet står på samme linje. */
  foundOn?: string[];
}

const archive = await loadArchive(dataDir());
const collections = archive.sourceResults.filter((collection) => collection.sourceId.includes(filter));
if (collections.length === 0) throw new Error(`Ingen kilderesultater har «${filter}» i kilde-ID-en`);

const volumes = new Map<string, Map<string, string>>();
/** Sidene i bindet, med adressen til OCR-fila. Sidetallet er skann-nummeret, slik arkivet fører det. */
async function pagesOf(sourceId: string): Promise<Map<string, string>> {
  const known = volumes.get(sourceId);
  if (known) return known;
  const source = archive.sources.find((candidate) => candidate.id === sourceId);
  const urn = (source as { urn?: string } | undefined)?.urn;
  if (!urn) throw new Error(`Kilden ${sourceId} mangler URN`);
  const manifest = await fetchJson<IiifManifest>(`https://api.nb.no/catalog/v1/iiif/${urn}/manifest`);
  const pages = new Map<string, string>();
  for (const canvas of manifest.sequences?.[0]?.canvases ?? []) {
    const seeAlso = Array.isArray(canvas["@seeAlso"]) ? canvas["@seeAlso"][0] : canvas["@seeAlso"];
    if (seeAlso?.["@id"]) pages.set(String(canvas.label), seeAlso["@id"]);
  }
  volumes.set(sourceId, pages);
  return pages;
}

const lineCache = new Map<string, OcrLine[]>();
async function linesOf(url: string): Promise<OcrLine[]> {
  const known = lineCache.get(url);
  if (known) return known;
  const lines = readOcrLines(await fetchText(url));
  lineCache.set(url, lines);
  return lines;
}

const checks: ClaimCheck[] = [];
for (const collection of collections) {
  const pages = await pagesOf(collection.sourceId);
  for (const season of collection.seasons) {
    for (const result of season.results) {
      const page = result.page ?? season.page;
      const check: ClaimCheck = {
        sourceId: collection.sourceId,
        claimId: result.claimId,
        year: season.year,
        no: result.no,
        page,
        opponent: result.opponent,
        score: result.score,
        matchId: result.matchId,
        support: "no_score",
      };
      checks.push(check);
      if (!result.score || !result.opponent) continue;
      const url = pages.get(String(page));
      if (!url) {
        check.support = "no_page";
        continue;
      }
      const claim = { opponent: result.opponent, score: result.score };
      check.support = ocrSupport(await linesOf(url), claim);
      if (!parsed.values["whole-volume"] || SUPPORTED.has(check.support)) continue;
      check.foundOn = [];
      for (const [label, other] of pages) {
        if (label !== String(page) && SUPPORTED.has(ocrSupport(await linesOf(other), claim))) check.foundOn.push(label);
      }
    }
  }
}

const bySource = new Map<string, ClaimCheck[]>();
for (const check of checks) bySource.set(check.sourceId, [...(bySource.get(check.sourceId) ?? []), check]);
const unsupported = (check: ClaimCheck) => check.support !== "no_score" && !SUPPORTED.has(check.support as OcrSupport);
const rows = [...bySource].map(([sourceId, list]) => {
  const open = list.filter(unsupported);
  const elsewhere = open.filter((check) => (check.foundOn?.length ?? 0) > 0).length;
  return `| ${sourceId} | ${list.length} | ${list.length - open.length} | ${open.length} | ${parsed.values["whole-volume"] ? elsewhere : "–"} | ${open.filter((check) => check.matchId).length} |`;
});
const detail = checks.filter(unsupported).map((check) =>
  `| ${check.sourceId} | ${check.year} nr. ${check.no} | ${check.page} | ${check.opponent} ${check.score!.join("–")} | ${check.support} | ${check.foundOn?.join(", ") || "–"} | ${check.matchId ?? "–"} |`);
const markdown = [
  `# Kildepåstander mot OCR-teksten på siden de viser til`,
  "",
  `${checks.length} påstander i ${bySource.size} kilder. ${checks.filter(unsupported).length} står ikke med motstander og resultat på samme linje på siden sin.`,
  "OCR-teksten avgjør ingenting. Lista sier hvilke påstander som må leses i faksimile.",
  "",
  "| Kilde | Påstander | Støttet | Uten støtte | Funnet på annen side | Koblet til kamp |",
  "|---|---|---|---|---|---|",
  ...rows,
  "",
  "| Kilde | Påstand | Side | Sier | OCR-støtte | Står på side | Kamp |",
  "|---|---|---|---|---|---|---|",
  ...detail,
  "",
].join("\n");

await mkdir(outDir, { recursive: true });
await writeFile(resolve(outDir, "report.json"), `${JSON.stringify({ createdAt: new Date().toISOString(), filter, checks }, null, 2)}\n`, "utf8");
await writeFile(resolve(outDir, "report.md"), markdown, "utf8");
console.log(rows.join("\n"));
console.log(`\n${checks.filter(unsupported).length} av ${checks.length} påstander uten støtte. Rapport: ${resolve(outDir, "report.md")}`);
