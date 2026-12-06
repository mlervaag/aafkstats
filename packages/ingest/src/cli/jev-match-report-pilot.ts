#!/usr/bin/env node
/**
 * Pilot: målscorerkandidater fra kampreferater som allerede er koblet til en kamp.
 *
 * Leser aldri annet enn avisutgaver den datoankrede løypa har koblet fra før, og
 * skriver aldri til `data/`. Resultatet er en rapport under `.cache/`.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parse as parseYaml } from "yaml";
import { dataDir, loadArchive, repoRoot } from "@aafkstats/schema/load";
import { readNewspaperBlocks, selectReportWindow, type NewspaperBlock } from "../adapters/nb-newspaper-blocks.js";
import { buildContentFragmentsUrl, stripSearchMarkup } from "../adapters/nb-newspaper-search.js";
import { fetchJson, fetchText } from "../http.js";
import { JevClient, readNoul, type JevQuestion, type JevRawResponse } from "../jev/newspaper-pilot.js";
import {
  askableBlocks,
  blockQuestions,
  compareWithLabel,
  decideReport,
  isBareHit,
  matchState,
  nameCandidates,
  opponentNameForms,
  relevantBlocks,
  reportQuestions,
  suggestPeople,
  type LabelComparison,
  type RegistryPerson,
  type ReportDecision,
  type ReportIssue,
  type ReportLabel,
  type ReportMatch,
} from "../jev/match-report.js";

const parsed = parseArgs({
  args: process.argv.slice(2).filter((argument, index) => argument !== "--" || index > 0),
  options: {
    from: { type: "string" },
    to: { type: "string" },
    match: { type: "string" },
    limit: { type: "string" },
    model: { type: "string" },
    "dry-run": { type: "boolean" },
    "dump-text": { type: "boolean" },
    refresh: { type: "boolean" },
  },
  strict: true,
});

const root = repoRoot();
const from = readYear(parsed.values.from, 1915, "--from");
const to = readYear(parsed.values.to, 1935, "--to");
const limit = parsed.values.limit === undefined ? Number.MAX_SAFE_INTEGER : readYear(parsed.values.limit, 0, "--limit", 1, 5000);
const model = parsed.values.model ?? "jev-latest";
const outDir = resolve(root, ".cache/jev-match-report");
const cachePath = resolve(outDir, "answers.json");
const labelPath = resolve(root, "packages/ingest/test/fixtures/jev-match-report-labels.yaml");

interface StatusEntry {
  matchId: string;
  season: number;
  opponent: string;
  opponentClubId?: string;
  review?: { issueId?: string; urn?: string; issued?: string | Date; page?: string | number; url?: string };
}

type TextAccess = "full_page" | "search_excerpts" | "closed" | "page_missing";

interface MatchReport {
  matchId: string;
  date: string;
  opponent: string;
  result: string;
  issue: ReportIssue & { issueId: string; url?: string };
  access: TextAccess;
  window: { anchors: number; blocks: number; kept: number; characters: number };
  names: number;
  decision?: ReportDecision;
  label?: LabelComparison;
  note?: string;
}

const archive = await loadArchive(dataDir());
const status = parseYaml(await readFile(resolve(root, "data/discovery/newspaper-enrichment-status.yaml"), "utf8")) as { entries: StatusEntry[] };
const entries = status.entries
  .filter((entry) => entry.season >= from && entry.season <= to && entry.review?.issueId && entry.review.urn && entry.review.page !== undefined)
  .filter((entry) => !parsed.values.match || entry.matchId === parsed.values.match)
  .slice(0, limit);

const registry: RegistryPerson[] = archive.people.map((person) => {
  const playing = person.roles.filter((role) => role.category === "player");
  const yearOf = (value: string) => Number(value.slice(0, 4));
  return {
    id: person.id,
    name: person.name,
    names: person.names,
    ...(playing.length > 0 ? { playerFrom: Math.min(...playing.map((role) => yearOf(role.from))) } : {}),
    // Sluttåret settes bare når hver spillerrolle har ett. En åpen rolle betyr at
    // kilden ikke sier når han sluttet, ikke at han sluttet samme år.
    ...(playing.length > 0 && playing.every((role) => role.to)
      ? { playerTo: Math.max(...playing.map((role) => yearOf(role.to!))) }
      : {}),
  };
});

const labels = existsSync(labelPath)
  ? new Map((parseYaml(await readFile(labelPath, "utf8")) as { labels: ReportLabel[] }).labels.map((label) => [label.matchId, label]))
  : new Map<string, ReportLabel>();

const apiKey = parsed.values["dry-run"] ? "" : await readApiKey();
const client = parsed.values["dry-run"] ? undefined : new JevClient({ apiKey, model, timeoutMs: 60_000 });
const answers: Record<string, JevRawResponse> = parsed.values.refresh || !existsSync(cachePath)
  ? {}
  : JSON.parse(await readFile(cachePath, "utf8")) as Record<string, JevRawResponse>;
const usage = { inputTokens: 0, outputTokens: 0, calls: 0, cached: 0 };
let servedModel = model;

console.log(`=== JEV / KAMPREFERAT-PILOT ${from}–${to} ===`);
console.log(`Kamper med koblet avisutgave: ${entries.length}${parsed.values["dry-run"] ? " (tørrkjøring, ingen Jev-kall)" : ""}`);

const reports: MatchReport[] = [];
for (const entry of entries) {
  const report = await processEntry(entry);
  reports.push(report);
  const decision = report.decision;
  const scorers = decision ? decision.goalscorers.map((candidate) => `${candidate.name} ${percent(candidate.scored)}`).join(", ") || "–" : "–";
  console.log(`${report.matchId} ${report.result} | ${report.access} | avsnitt ${report.window.kept}/${report.window.blocks} | navn ${report.names} | ${decision?.status ?? report.note ?? "ikke spurt"} | ${scorers}`);
}

await mkdir(outDir, { recursive: true });
if (!parsed.values["dry-run"]) {
  const result = { contract: "jev-match-report-pilot@1", createdAt: new Date().toISOString(), model: servedModel, from, to, usage, reports };
  await writeFile(resolve(outDir, "report.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  await writeFile(resolve(outDir, "report.md"), renderMarkdown(reports), "utf8");
  console.log(`\nModell: ${servedModel}. Kall: ${usage.calls} nye, ${usage.cached} fra cache. Tokens: ${usage.inputTokens} inn, ${usage.outputTokens} ut.`);
  console.log(`Rapport: ${resolve(outDir, "report.md")}`);
}

async function processEntry(entry: StatusEntry): Promise<MatchReport> {
  const match = archive.matches.find((candidate) => candidate.id === entry.matchId);
  if (!match) throw new Error(`Kampen ${entry.matchId} står i statusfila, men finnes ikke i arkivet`);
  const isHome = match.home.clubId === "aalesunds-fk";
  const club = archive.clubs.find((candidate) => candidate.id === (isHome ? match.away.clubId : match.home.clubId));
  const reportMatch: ReportMatch = {
    matchId: match.id,
    date: match.date,
    opponent: club?.shortName ?? club?.name ?? entry.opponent,
    opponentNames: opponentNameForms([entry.opponent, club?.name, club?.shortName, ...(club?.nameVariants ?? [])]),
    isHome,
    aafkGoals: (isHome ? match.home.score : match.away.score) ?? 0,
    opponentGoals: (isHome ? match.away.score : match.home.score) ?? 0,
  };
  const review = entry.review!;
  const issue = {
    newspaper: review.urn!.includes("soendmoersposten") ? "Søndmørsposten" : "Sunnmørsposten",
    issued: toIsoDate(review.issued),
    page: String(review.page),
    issueId: review.issueId!,
    ...(review.url ? { url: review.url } : {}),
  };
  const base: MatchReport = {
    matchId: match.id,
    date: match.date,
    opponent: reportMatch.opponent,
    result: `${match.home.score ?? "?"}-${match.away.score ?? "?"}`,
    issue,
    access: "full_page",
    window: { anchors: 0, blocks: 0, kept: 0, characters: 0 },
    names: 0,
  };

  const page = await readPage(review.urn!, issue.issueId, issue.page, reportMatch);
  base.access = page.access;
  if (page.blocks.length === 0) return { ...base, note: page.note };

  // Vinduet rundt motstanderens navn brukes bare til tørrkjøring og tekstdump.
  // I en ekte kjøring avgjør Jev avsnitt for avsnitt; se `blockQuestions`.
  const window = selectReportWindow(page.blocks, { opponentNames: reportMatch.opponentNames });
  const asked = askableBlocks(page.blocks);
  base.window = { anchors: window.anchors.length, blocks: asked.length, kept: window.blocks.length, characters: 0 };

  if (parsed.values["dump-text"]) {
    await mkdir(resolve(outDir, "text"), { recursive: true });
    await writeFile(
      resolve(outDir, "text", `${match.id}.txt`),
      `${match.id} ${base.result} ${issue.newspaper} ${issue.issued} s. ${issue.page}\n\n${window.blocks.map((block) => `[${block.index}] ${block.text}`).join("\n\n")}\n`,
      "utf8",
    );
  }

  const state = matchState(reportMatch, issue);
  let kept = window.blocks;
  if (client) {
    const relevance = new Map<string, number>();
    for (const batch of batches(asked)) {
      for (const [name, noul] of await ask(state, blockQuestions(reportMatch, batch))) relevance.set(name, noul);
    }
    kept = relevantBlocks(asked, relevance);
  }
  const text = kept.map((block) => block.text).join("\n\n");
  const names = nameCandidates(text, ["Aalesund", ...reportMatch.opponentNames]);
  base.window.kept = kept.length;
  base.window.characters = text.length;
  base.names = names.length;
  if (!client) return { ...base, note: "tørrkjøring" };
  if (kept.length === 0) return { ...base, note: "ingen avsnitt handler om kampen" };

  const nouls = await ask({ ...state, referat: text }, reportQuestions(reportMatch, names));
  const year = Number(match.date.slice(0, 4));
  const decision = decideReport(reportMatch, names, nouls, (name) => suggestPeople(name, year, registry));
  const label = labels.get(match.id);
  return { ...base, decision, ...(label ? { label: compareWithLabel(label, decision) } : {}) };
}

/**
 * Teksten på den koblede siden, på den måten NB tillater for årgangen.
 *
 * Til og med 1935 er hele siden åpen. Fra 1936 er sideteksten stengt, og det
 * eneste NB gir er utdrag rundt søketreff. Fra utlandet er også utdragene
 * strippet ned til selve treffordet; da finnes det ingen tekst å lese, og det
 * skal sies rett ut i stedet for å sende tre prikker og et ord til modellen.
 */
async function readPage(urn: string, issueId: string, page: string, match: ReportMatch): Promise<{ access: TextAccess; blocks: NewspaperBlock[]; note?: string }> {
  const options = { refresh: parsed.values.refresh ?? false };
  try {
    const manifest = await fetchJson<IiifManifest>(`https://api.nb.no/catalog/v1/iiif/${urn}/manifest`, options);
    const canvas = (manifest.sequences?.[0]?.canvases ?? []).find((candidate) => String(candidate.label) === page);
    const seeAlso = canvas?.["@seeAlso"];
    const altoUrl = Array.isArray(seeAlso) ? seeAlso[0]?.["@id"] : seeAlso?.["@id"];
    if (!altoUrl) return { access: "page_missing", blocks: [], note: `fant ikke side ${page} i utgaven` };
    return { access: "full_page", blocks: readNewspaperBlocks(await fetchText(altoUrl, options)) };
  } catch (error) {
    if (!(error instanceof Error) || !/^40[13] /.test(error.message)) throw error;
  }

  const excerpts: string[] = [];
  for (const query of [match.opponent, "mål", "scoret"]) {
    const response = await fetchJson<{ contentFragments?: Array<{ pageNumber?: string; text?: string }> }>(buildContentFragmentsUrl(issueId, query), options);
    for (const fragment of response.contentFragments ?? []) {
      if (fragment.pageNumber === page && fragment.text) excerpts.push(stripSearchMarkup(fragment.text));
    }
  }
  const readable = [...new Set(excerpts)].filter((excerpt) => !isBareHit(excerpt));
  if (readable.length === 0) {
    return { access: "closed", blocks: [], note: "NB gir bare selve treffordet for denne utgaven herfra, ingen tekst rundt" };
  }
  return {
    access: "search_excerpts",
    blocks: readable.map((text, index) => ({ index, x: 0, y: 0, width: 0, height: 0, text })),
  };
}

/** Avsnittene delt i kall som holder seg godt innenfor kontekstgrensen. */
function batches(blocks: NewspaperBlock[], maxCharacters = 40_000, maxQuestions = 60): NewspaperBlock[][] {
  const result: NewspaperBlock[][] = [[]];
  let characters = 0;
  for (const block of blocks) {
    const current = result.at(-1)!;
    if (current.length >= maxQuestions || (current.length > 0 && characters + block.text.length > maxCharacters)) {
      result.push([]);
      characters = 0;
    }
    result.at(-1)!.push(block);
    characters += block.text.length;
  }
  return result.filter((batch) => batch.length > 0);
}

async function ask(state: unknown, questions: Record<string, JevQuestion>): Promise<Map<string, number>> {
  const key = createHash("sha256").update(JSON.stringify({ model, state, questions })).digest("hex").slice(0, 32);
  let response = answers[key];
  if (response) usage.cached += 1;
  else {
    response = await client!.ask(state, questions);
    answers[key] = response;
    usage.calls += 1;
    usage.inputTokens += typeof response.usage?.input_tokens === "number" ? response.usage.input_tokens : 0;
    usage.outputTokens += typeof response.usage?.output_tokens === "number" ? response.usage.output_tokens : 0;
    // Skrives etter hvert kall, så en avbrutt kjøring ikke betaler to ganger.
    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(cachePath, `${JSON.stringify(answers)}\n`, "utf8");
  }
  if (typeof response.model === "string") servedModel = response.model;
  return new Map(Object.keys(questions).map((name) => [name, readNoul(response.answers?.[name], name)]));
}

async function readApiKey(): Promise<string> {
  const fromEnv = process.env.TYPESAFE_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  const envPath = resolve(root, ".env.jev.local");
  if (existsSync(envPath)) {
    const line = (await readFile(envPath, "utf8")).split(/\r?\n/).find((candidate) => candidate.trim().startsWith("TYPESAFE_API_KEY="));
    const value = line?.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
    if (value) return value;
  }
  throw new Error(`TYPESAFE_API_KEY mangler. Lag ${envPath} med linjen TYPESAFE_API_KEY=din_nøkkel, eller sett miljøvariabelen.`);
}

function renderMarkdown(all: MatchReport[]): string {
  const asked = all.filter((report) => report.decision);
  const labelled = asked.filter((report) => report.label);
  const expected = labelled.reduce((sum, report) => sum + report.label!.expected.length, 0);
  const missed = labelled.reduce((sum, report) => sum + report.label!.missed.length, 0);
  const extra = labelled.reduce((sum, report) => sum + report.label!.extra.length, 0);
  const found = labelled.reduce((sum, report) => sum + report.label!.found.length, 0);
  const rows = all.map((report) => {
    const decision = report.decision;
    const scorers = decision?.goalscorers.map((candidate) => `${candidate.name} (${percent(candidate.scored)})`).join(", ") || "–";
    const label = report.label ? `${report.label.expected.join(", ") || "ingen"}${report.label.missed.length + report.label.extra.length === 0 ? " ✓" : ` ✗ mangler: ${report.label.missed.join(", ") || "–"}; for mye: ${report.label.extra.join(", ") || "–"}`}` : "–";
    return `| ${report.matchId} | ${report.result} | ${decision?.status ?? report.note ?? report.access} | ${scorers} | ${decision?.flags.join(", ") || "–"} | ${label} |`;
  });
  const summary = labelled.length === 0
    ? "Ingen fasit funnet; tallene under er ikke kontrollert."
    : `Mot fasit for ${labelled.length} referater: ${expected - missed} av ${expected} navngitte målscorere funnet, ${extra} av ${found} kandidater var feil.`;
  return `# Jev-pilot: målscorere fra kampreferater ${from}–${to}\n\nModell: \`${servedModel}\`. ${all.length} kamper med koblet avisutgave, ${asked.length} lest.\n\n${summary}\n\n| Kamp | Resultat | Utfall | Målscorerkandidater | Flagg | Fasit |\n|---|---|---|---|---|---|\n${rows.join("\n")}\n\nTokens: ${usage.inputTokens} inn, ${usage.outputTokens} ut, ${usage.calls} nye kall.\n`;
}

interface IiifManifest {
  sequences?: Array<{ canvases?: Array<{ label?: string | number; "@seeAlso"?: { "@id"?: string } | Array<{ "@id"?: string }> }> }>;
}

function toIsoDate(value: string | Date | undefined): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "");
}

function percent(value: number): string {
  return `${Math.round(100 * value)} %`;
}

function readYear(value: string | undefined, fallback: number, name: string, min = 1900, max = 2100): number {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new Error(`${name} må være et heltall mellom ${min} og ${max}`);
  return number;
}
