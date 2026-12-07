#!/usr/bin/env node
/**
 * Pilot: målscorerkandidater og kampfakta fra avisreferater.
 *
 * Uten `--newspaper` leses utgavene den datoankrede løypa alt har koblet til en
 * kamp. Med `--newspaper` letes det i en annen avis, som regel motstanderens,
 * dagene etter kampen. Ingen av delene skriver til `data/`. Resultatet er en
 * rapport under `.cache/`.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parse as parseYaml } from "yaml";
import { dataDir, loadArchive, repoRoot } from "@aafkstats/schema/load";
import { readNewspaperBlocks, selectReportWindow, type NewspaperBlock } from "../adapters/nb-newspaper-blocks.js";
import { compareFacts, factBoxAgainstMatch, readFactBox, type FactBoxAgainstMatch, type FactComparison } from "../adapters/nb-newspaper-fact-box.js";
import { findOpenIssues, findOpponentNewspaper, findReportPages, OPPONENT_NEWSPAPERS, readIssuePage } from "../adapters/nb-newspaper-issues.js";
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
  verdict,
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
    newspaper: { type: "string" },
    opponent: { type: "string" },
    "dry-run": { type: "boolean" },
    "dump-text": { type: "boolean" },
    refresh: { type: "boolean" },
  },
  strict: true,
});

const root = repoRoot();
const newspaper = parsed.values.newspaper ? findOpponentNewspaper(parsed.values.newspaper) : undefined;
if (parsed.values.newspaper && !newspaper) {
  throw new Error(`Ukjent avis «${parsed.values.newspaper}». Kjente: ${OPPONENT_NEWSPAPERS.map((entry) => entry.title).join(", ")}`);
}
const from = readYear(parsed.values.from, newspaper?.years[0] ?? 1915, "--from");
const to = readYear(parsed.values.to, newspaper?.years[1] ?? 1935, "--to");
const limit = parsed.values.limit === undefined ? Number.MAX_SAFE_INTEGER : readYear(parsed.values.limit, 0, "--limit", 1, 5000);
const model = parsed.values.model ?? "jev-latest";
const outDir = resolve(root, ".cache/jev-match-report");
const cachePath = resolve(outDir, "answers.json");
const slug = newspaper?.title.toLowerCase().replace(/[^a-zæøå0-9]+/g, "-");
// Hver avis har sin egen fasit, fordi den gjelder siden som ble lest i akkurat den avisa.
const labelPath = resolve(root, `packages/ingest/test/fixtures/jev-match-report-labels${slug ? `-${slug}` : ""}.yaml`);
/**
 * Hver avis får sin egen rapport, og en kjøring av noen få kamper får sin egen
 * fil. Uten det skriver `--match` over rapporten fra en hel kjøring.
 */
const partial = parsed.values.match !== undefined || parsed.values.limit !== undefined;
const reportName = `${slug ? `report-${slug}` : "report"}${partial ? "-utvalg" : ""}`;

/** Sider som leses per kamp før letingen gis opp. */
const MAX_PAGES_TRIED = 3;
const FIELD_LABEL = { halfTime: "pause", attendance: "tilskuere", referee: "dommer" } as const;
const OUTCOME_LABEL = { confirms: "bekrefter", new: "nytt", differs: "arkivet har" } as const;

interface StatusEntry {
  matchId: string;
  season: number;
  opponent: string;
  opponentClubId?: string;
  review?: { issueId?: string; urn?: string; issued?: string | Date; page?: string | number; url?: string };
}

type TextAccess = "full_page" | "search_excerpts" | "closed" | "page_missing" | "no_open_issue" | "no_mention";

interface MatchReport {
  matchId: string;
  date: string;
  opponent: string;
  result: string;
  issue: ReportIssue & { issueId: string; url?: string };
  /** Sidene som ble lest før denne ble valgt, når avisa er funnet ved søk. */
  pagesTried?: string[];
  /** Faktaboksen lest av kode, holdt opp mot arkivet. */
  facts?: { box: FactBoxAgainstMatch; comparison: FactComparison[] };
  access: TextAccess;
  window: { anchors: number; blocks: number; kept: number; characters: number };
  names: number;
  decision?: ReportDecision;
  label?: LabelComparison;
  note?: string;
}

const archive = await loadArchive(dataDir());
type ArchiveMatch = (typeof archive.matches)[number];

/** Kampene som skal leses: enten de med koblet utgave, eller de mot avisas egne klubber. */
const targets: Array<{ match: ArchiveMatch; entry?: StatusEntry }> = [];
if (newspaper) {
  const clubIds = new Set(parsed.values.opponent ? parsed.values.opponent.split(",").map((id) => id.trim()) : newspaper.clubIds);
  for (const match of archive.matches) {
    const year = Number(match.date.slice(0, 4));
    const opponentId = match.home.clubId === "aalesunds-fk" ? match.away.clubId : match.home.clubId;
    // Uten eksakt dato er det ingen utgave å lete i, og uten resultat ingenting å regne mot.
    if (match.status !== "played" || match.dateConfidence !== "exact" || match.home.score === null || match.away.score === null) continue;
    if (year >= from && year <= to && clubIds.has(opponentId)) targets.push({ match });
  }
  targets.sort((left, right) => left.match.date.localeCompare(right.match.date));
} else {
  const status = parseYaml(await readFile(resolve(root, "data/discovery/newspaper-enrichment-status.yaml"), "utf8")) as { entries: StatusEntry[] };
  for (const entry of status.entries) {
    if (entry.season < from || entry.season > to || !entry.review?.issueId || !entry.review.urn || entry.review.page === undefined) continue;
    const match = archive.matches.find((candidate) => candidate.id === entry.matchId);
    if (!match) throw new Error(`Kampen ${entry.matchId} står i statusfila, men finnes ikke i arkivet`);
    targets.push({ match, entry });
  }
}
const selected = targets.filter((target) => !parsed.values.match || target.match.id === parsed.values.match).slice(0, limit);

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

console.log(`=== JEV / KAMPREFERAT-PILOT ${from}–${to}${newspaper ? ` · ${newspaper.title} (${newspaper.town})` : ""} ===`);
console.log(`Kamper: ${selected.length}${parsed.values["dry-run"] ? " (tørrkjøring, ingen Jev-kall)" : ""}`);

const reports: MatchReport[] = [];
for (const target of selected) {
  const report = target.entry ? await readLinkedIssue(target.match, target.entry) : await searchNewspaper(target.match);
  reports.push(report);
  const decision = report.decision;
  const scorers = decision ? decision.goalscorers.map((candidate) => `${candidate.name} ${percent(candidate.scored)}`).join(", ") || "–" : "–";
  const where = newspaper && report.issue.issued ? ` | ${report.issue.issued} s. ${report.issue.page}` : "";
  console.log(`${report.matchId} ${report.result}${where} | ${report.access} | avsnitt ${report.window.kept}/${report.window.blocks} | navn ${report.names} | ${decision?.status ?? report.note ?? "ikke spurt"} | ${scorers}${decision?.flags.length ? ` | ${decision.flags.join(",")}` : ""}`);
}

await mkdir(outDir, { recursive: true });
if (!parsed.values["dry-run"]) {
  const result = { contract: "jev-match-report-pilot@2", createdAt: new Date().toISOString(), model: servedModel, from, to, ...(newspaper ? { newspaper: newspaper.title } : {}), usage, reports };
  await writeFile(resolve(outDir, `${reportName}.json`), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  await writeFile(resolve(outDir, `${reportName}.md`), renderMarkdown(reports), "utf8");
  console.log(`\nModell: ${servedModel}. Kall: ${usage.calls} nye, ${usage.cached} fra cache. Tokens: ${usage.inputTokens} inn, ${usage.outputTokens} ut.`);
  console.log(`Rapport: ${resolve(outDir, `${reportName}.md`)}`);
}

/** Kampen slik spørsmålene og regnestykkene trenger den. */
function describeMatch(match: ArchiveMatch, printedOpponent?: string): { reportMatch: ReportMatch; base: MatchReport } {
  const isHome = match.home.clubId === "aalesunds-fk";
  const club = archive.clubs.find((candidate) => candidate.id === (isHome ? match.away.clubId : match.home.clubId));
  const reportMatch: ReportMatch = {
    matchId: match.id,
    date: match.date,
    opponent: club?.shortName ?? club?.name ?? printedOpponent ?? "motstanderen",
    opponentNames: opponentNameForms([printedOpponent, club?.name, club?.shortName, ...(club?.nameVariants ?? [])]),
    isHome,
    aafkGoals: (isHome ? match.home.score : match.away.score) ?? 0,
    opponentGoals: (isHome ? match.away.score : match.home.score) ?? 0,
  };
  return {
    reportMatch,
    base: {
      matchId: match.id,
      date: match.date,
      opponent: reportMatch.opponent,
      result: `${match.home.score ?? "?"}-${match.away.score ?? "?"}`,
      issue: { newspaper: "", issued: "", page: "", issueId: "" },
      access: "full_page",
      window: { anchors: 0, blocks: 0, kept: 0, characters: 0 },
      names: 0,
    },
  };
}

async function readLinkedIssue(match: ArchiveMatch, entry: StatusEntry): Promise<MatchReport> {
  const { reportMatch, base } = describeMatch(match, entry.opponent);
  const review = entry.review!;
  base.issue = {
    newspaper: review.urn!.includes("soendmoersposten") ? "Søndmørsposten" : "Sunnmørsposten",
    issued: toIsoDate(review.issued),
    page: String(review.page),
    issueId: review.issueId!,
    ...(review.url ? { url: review.url } : {}),
  };
  const page = await readPage(review.urn!, base.issue.issueId, base.issue.page, reportMatch);
  base.access = page.access;
  if (page.blocks.length === 0) return { ...base, note: page.note };
  return readReport(match, reportMatch, base, page.blocks);
}

/**
 * Leter etter referatet i en avis arkivet ikke har lest for kampen.
 *
 * De tre første sidene i rekkefølgen fra `rankPages` leses. Av dem modellen
 * sier er et referat fra kampen, brukes den med mest tekst om kampen. Det
 * trengs fordi siden med flest treff ikke alltid er referatet: forsiden har en
 * henvisning på fem linjer, og 10. august 1967 trykket Tidens Krav et intervju
 * med Clausenengens trener som nevnte Aalesund oftere enn noen annen side den
 * uka.
 */
async function searchNewspaper(match: ArchiveMatch): Promise<MatchReport> {
  const { reportMatch, base } = describeMatch(match);
  const options = { refresh: parsed.values.refresh ?? false };
  base.issue.newspaper = newspaper!.title;
  const issues = await findOpenIssues(newspaper!.title, match.date, options);
  if (issues.length === 0) return { ...base, access: "no_open_issue", note: "ingen åpen utgave dagene etter kampen" };
  const pages = (await findReportPages(issues, options)).slice(0, MAX_PAGES_TRIED);
  if (pages.length === 0) return { ...base, access: "no_mention", note: `${issues.length} åpne utgaver, ingen nevner Aalesund` };

  const read: MatchReport[] = [];
  const tried: string[] = [];
  for (const page of pages) {
    const blocks = await readIssuePage(page.issue.urn, page.page, options);
    tried.push(`${page.issue.issued} s. ${page.page} (${page.hits} treff)`);
    if (!blocks || blocks.length === 0) continue;
    read.push(await readReport(match, reportMatch, {
      ...base,
      issue: { newspaper: newspaper!.title, issued: page.issue.issued, page: page.page, issueId: page.issue.id, url: `https://www.nb.no/items/${page.issue.id}?page=${Number(page.page) - 1}` },
    }, blocks));
    if (!client) break;
  }
  const isReport = (report: MatchReport) => report.decision !== undefined && verdict(report.decision.article.isReport) === "yes";
  const best = read.filter(isReport).sort((left, right) => right.window.characters - left.window.characters)[0] ?? read[0];
  return { ...(best ?? { ...base, note: "ingen av sidene kunne leses" }), pagesTried: tried };
}

async function readReport(match: ArchiveMatch, reportMatch: ReportMatch, base: MatchReport, blocks: NewspaperBlock[]): Promise<MatchReport> {
  const issue = base.issue;
  // Vinduet rundt motstanderens navn brukes bare til tørrkjøring og tekstdump.
  // I en ekte kjøring avgjør Jev avsnitt for avsnitt; se `blockQuestions`.
  const window = selectReportWindow(blocks, { opponentNames: reportMatch.opponentNames });
  const asked = askableBlocks(blocks);
  base.window = { anchors: window.anchors.length, blocks: asked.length, kept: window.blocks.length, characters: 0 };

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

  if (parsed.values["dump-text"]) {
    await mkdir(resolve(outDir, "text"), { recursive: true });
    await writeFile(
      // Med søk leses flere sider per kamp. Hver får sin fil, så teksten bak
      // den valgte siden ikke skrives over av den neste.
      resolve(outDir, "text", `${match.id}${newspaper ? `.${issue.newspaper.toLowerCase().replace(/\s+/g, "-")}.${issue.issued}-s${issue.page}` : ""}.txt`),
      `${match.id} ${base.result} ${issue.newspaper} ${issue.issued} s. ${issue.page}\n\n${kept.map((block) => `[${block.index}] ${block.text}`).join("\n\n")}\n`,
      "utf8",
    );
  }

  const names = nameCandidates(text, ["Aalesund", ...reportMatch.opponentNames]);
  base.window.kept = kept.length;
  base.window.characters = text.length;
  base.names = names.length;

  // Faktaboksen leses av avsnittene som hører til kampen, ikke av hele siden:
  // en side fra 1988 har bokser for fire kamper.
  const box = readFactBox(text);
  const facts = box ? factBoxAgainstMatch(box, reportMatch) : undefined;
  if (facts) {
    const side = (score: number | null | undefined, other: number | null | undefined) =>
      (score !== null && score !== undefined && other !== null && other !== undefined ? { aafk: reportMatch.isHome ? score : other, opponent: reportMatch.isHome ? other : score } : undefined);
    const halfTime = side(match.home.halfTimeScore, match.away.halfTimeScore);
    base.facts = {
      box: facts,
      comparison: compareFacts(facts, {
        ...(halfTime ? { halfTime } : {}),
        ...(match.attendance !== undefined ? { attendance: match.attendance } : {}),
        ...(match.referee ? { referee: match.referee } : {}),
      }),
    };
  }

  if (!client) return { ...base, note: "tørrkjøring" };
  const label = labels.get(match.id);
  // En fasit lest fra en bestemt side sier ingenting om en annen side.
  const samePage = label !== undefined && (label.issued === undefined || (label.issued === base.issue.issued && String(label.page) === base.issue.page));
  const compared = (decision?: ReportDecision) => (label && samePage ? { label: compareWithLabel(label, decision, reportMatch) } : {});
  if (kept.length === 0) return { ...base, note: "ingen avsnitt handler om kampen", ...compared() };

  const nouls = await ask({ ...state, referat: text }, reportQuestions(reportMatch, names));
  const year = Number(match.date.slice(0, 4));
  const decision = decideReport(reportMatch, names, nouls, (name) => suggestPeople(name, year, registry), facts);
  return { ...base, decision, ...compared(decision) };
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
  const usageLine = `Tokens: ${usage.inputTokens} inn, ${usage.outputTokens} ut, ${usage.calls} nye kall.`;
  if (newspaper) return renderNewspaperMarkdown(all, asked, usageLine);

  const labelled = all.filter((report) => report.label);
  const rows = all.map((report) => {
    const decision = report.decision;
    const scorers = decision?.goalscorers.map((candidate) => `${candidate.name} (${percent(candidate.scored)})`).join(", ") || "–";
    return `| ${report.matchId} | ${report.result} | ${decision?.status ?? report.note ?? report.access} | ${scorers} | ${decision?.flags.join(", ") || "–"} | ${labelCell(report)} |`;
  });
  const summary = labelled.length === 0 ? "Ingen fasit funnet; tallene under er ikke kontrollert." : labelSummary(labelled);
  return `# Jev-pilot: målscorere fra kampreferater ${from}–${to}\n\nModell: \`${servedModel}\`. ${all.length} kamper med koblet avisutgave, ${asked.length} lest.\n\n${summary}\n\n| Kamp | Resultat | Utfall | Målscorerkandidater | Flagg | Fasit |\n|---|---|---|---|---|---|\n${rows.join("\n")}\n\n${usageLine}\n`;
}

/** Fasiten for én kamp, med hva piloten manglet eller fant for mye. */
function labelCell(report: MatchReport): string {
  const label = report.label;
  if (!label) return "–";
  if (label.report?.expected === false) return label.report.found ? "ikke referat ✗" : "ikke referat ✓";
  const wrong = label.missed.length + label.extra.length > 0;
  // OCR-formene er til sammenligningen, ikke til visning.
  const expected = label.expected.map((entry) => entry.split("|").filter((form) => !form.startsWith("~")).join("|"));
  return `${expected.join(", ") || "ingen"}${wrong ? ` ✗ mangler: ${label.missed.join(", ") || "–"}; for mye: ${label.extra.join(", ") || "–"}` : " ✓"}`;
}

/** Tallene mot fasit: målscorere, og der fasiten har dem, referat og resultat. */
function labelSummary(labelled: MatchReport[]): string {
  const sum = (pick: (label: LabelComparison) => number) => labelled.reduce((total, report) => total + pick(report.label!), 0);
  const expected = sum((label) => label.expected.length);
  const lines = [
    `Mot fasit for ${labelled.length} sider: ${expected - sum((label) => label.missed.length)} av ${expected} navngitte målscorere funnet, ${sum((label) => label.extra.length)} av ${sum((label) => label.found.length)} kandidater var feil.`,
  ];
  const misspelled = sum((label) => label.misspelled?.length ?? 0);
  if (misspelled > 0) lines.push(`${misspelled} av de riktige kandidatene er stavet slik OCR-en feilleste navnet.`);
  const reports = labelled.filter((report) => report.label!.report);
  if (reports.length > 0) {
    const real = reports.filter((report) => report.label!.report!.expected);
    lines.push(
      `Referat eller ikke: ${real.filter((report) => report.label!.report!.found).length} av ${real.length} referater gjenkjent, ${reports.filter((report) => !report.label!.report!.expected && report.label!.report!.found).length} av ${reports.length - real.length} sider uten referat tatt for referat.`,
    );
  }
  const results = labelled.filter((report) => report.label!.resultConflict);
  if (results.length > 0) {
    const conflicts = results.filter((report) => report.label!.resultConflict!.expected);
    lines.push(
      `Annet resultat enn arkivet: ${conflicts.filter((report) => report.label!.resultConflict!.flagged).length} av ${conflicts.length} fanget, ${results.filter((report) => !report.label!.resultConflict!.expected && report.label!.resultConflict!.flagged).length} av ${results.length - conflicts.length} flagget uten grunn.`,
    );
  }
  return lines.join(" ");
}

/** Rapporten for en avis funnet ved søk: hvor referatet sto, og hva det sier mot arkivet. */
function renderNewspaperMarkdown(all: MatchReport[], asked: MatchReport[], usageLine: string): string {
  const isReport = (report: MatchReport) => report.decision !== undefined && verdict(report.decision.article.isReport) === "yes";
  const found = asked.filter(isReport);
  const count = (predicate: (report: MatchReport) => boolean) => all.filter(predicate).length;
  const rows = all.map((report) => {
    const decision = report.decision;
    const where = report.issue.url ? `[${report.issue.issued} s. ${report.issue.page}](${report.issue.url})` : "–";
    const scorers = decision?.goalscorers.map((candidate) => `${candidate.name} (${percent(candidate.scored)})`).join(", ") || "–";
    const box = report.facts?.box;
    const boxed = !box ? "–" : !box.agreesWithArchive ? "annet resultat" : [
      box.complete ? `mål: ${box.aafkGoals.map((goal) => `${goal.scorer}${goal.minute !== undefined ? ` ${goal.minute}'` : ""}`).join(", ") || "ingen for Aalesund"}` : "målrekke ufullstendig",
      ...report.facts!.comparison.map((row) => `${FIELD_LABEL[row.field]} ${row.printed} (${OUTCOME_LABEL[row.outcome]}${row.archive ? ` ${row.archive}` : ""})`),
    ].join("; ");
    return `| ${report.matchId} | ${report.result} | ${where} | ${decision ? (isReport(report) ? decision.status : "ikke referat") : report.note ?? report.access} | ${scorers} | ${boxed} | ${decision?.flags.join(", ") || "–"} | ${labelCell(report)} |`;
  });
  const summary = [
    `${all.length} kamper mot klubber fra avisas område.`,
    `${found.length} har referat i avisa.`,
    `${count((report) => isReport(report) && report.decision!.goalscorers.length > 0)} navngir målscorer for Aalesund.`,
    `${count((report) => report.facts?.box.complete === true)} har hel faktaboks.`,
    `${count((report) => isReport(report) && report.decision!.flags.includes("result_conflict"))} sier et annet resultat enn arkivet.`,
  ].join(" ");
  // En side piloten ikke fant noe på, har også et svar som måles mot fasiten.
  const labelled = all.filter((report) => report.label);
  const measured = labelled.length === 0 ? "Ingen fasit funnet; tallene under er ikke kontrollert." : labelSummary(labelled);
  return `# Jev-pilot: ${newspaper!.title} (${newspaper!.town}) ${from}–${to}\n\nModell: \`${servedModel}\`. ${summary}\n\n${measured}\n\nIngenting her er kontrollert av et menneske. Lenkene går til siden hos Nasjonalbiblioteket.\n\n| Kamp | Arkivet | Side | Utfall | Målscorerkandidater | Faktaboks | Flagg | Fasit |\n|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n\n${usageLine}\n`;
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
