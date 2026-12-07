import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { stringify } from "yaml";
import { match as matchSchema } from "@aafkstats/schema";
import { crossValidate, loadArchive, repoRoot } from "@aafkstats/schema/load";
import type { Archive } from "@aafkstats/schema/load";
import type { MatchEvent } from "@aafkstats/schema";
import { fetchJson, fetchText } from "../http.js";
import { assertMayFetch, assertMayPublish } from "../policy.js";
import { joinLines, readPageText } from "../adapters/nb-pages.js";
import { aafkSide, canonicalNames, parseResultBoxes } from "../adapters/nb-result-box.js";
import type { ResultBox } from "../adapters/nb-result-box.js";
import { newEnrichmentReport, planEnrichment, sameNameWrittenDifferently, summarize, writeEnrichments } from "../enrich.js";
import type { ArchiveMatch, PlannedEnrichment } from "../enrich.js";

/**
 * Beriker én sesong fra resultatboksene i en åpen riksavis hos Nasjonalbiblioteket.
 *
 * For hver kamp arkivet har: finn avisutgaven de nærmeste dagene etter, finn
 * siden der AaFK står, les resultatboksen, og fyll det som står tomt — pause,
 * tilskuertall og målscorere. Samme regel som de andre berikelsene: ingenting
 * overskrives, og uenighet føres som konflikt.
 *
 * Bare utgaver Nasjonalbiblioteket slipper alle inn til blir lest. Det er
 * rettighetsgrensen arkivet allerede følger for aviser, og den avgjøres per
 * utgave av NBs egne opplysninger, ikke av avisnavnet.
 *
 * Kommandoen tar én sesong og én konkurranse, og kan stykkes opp med --limit
 * og --offset. Alt den henter, ligger i cachen, så en kjøring som avbrytes
 * fortsetter der den slapp.
 */
const NB_RESULT_BOX_ADAPTER = "nb-result-box@1";
const NB_ITEMS = "https://api.nb.no/catalog/v1/items";
/** NBs robots.txt ber om fire sekunder mellom kall. */
const NB_PAUSE_MS = 4000;
const AAFK = "Aalesund";

interface Args {
  season: number;
  competition: string;
  newspaper: string;
  limit?: number;
  offset: number;
  retrievedAt: string;
  refresh: boolean;
  write: boolean;
  /** Avgjør åpne konflikter om tilskuertall og dommer i stedet for å berike. */
  resolveConflicts: boolean;
  /** Fil planen for konfliktene skrives til, så unntakene kan lages før noe endres. */
  planOut?: string;
}

interface NbItem {
  id: string;
  metadata?: { originInfo?: { issued?: string } };
  accessInfo?: { viewability?: string; accessAllowedFrom?: string };
  _links?: { presentation?: { href?: string } };
}
interface NbSearch { _embedded?: { items?: NbItem[] } }
interface IiifCanvas { "@id": string; "@seeAlso"?: { "@id"?: string } | Array<{ "@id"?: string }> }
interface IiifManifest { sequences?: Array<{ canvases?: IiifCanvas[] }>; service?: { "@id"?: string } }
interface IiifSearch { resources?: Array<{ on?: string }> }

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Henter med cache, og venter etterpå bare når kallet faktisk gikk til NB. */
async function nb<T>(kind: "json" | "text", url: string, refresh: boolean): Promise<T> {
  let network = false;
  const options = { refresh, onNetworkRequest: () => { network = true; } };
  const value = kind === "json" ? await fetchJson<T>(url, options) : (await fetchText(url, options)) as T;
  if (network) await sleep(NB_PAUSE_MS);
  return value;
}

function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10).replaceAll("-", "");
}

/** AaFK-navn arkivet kjenner fra hendelser og oppstillinger rundt sesongen. */
function knownAafkNames(archive: Archive, season: number): Set<string> {
  const names = new Set<string>();
  for (const match of archive.matches) {
    if (Math.abs(match.competition.season - season) > 3) continue;
    const side = match.home.clubId === "aalesunds-fk" ? "home" : "away";
    for (const event of match.events) {
      if (event.player && event.team === side && event.type !== "own_goal") names.add(event.player);
    }
    for (const name of [...(match.lineups?.[side]?.starters ?? []), ...(match.lineups?.[side]?.subs ?? [])]) names.add(name);
  }
  return names;
}

interface Found { box: ResultBox; url: string; issued: string; page: number }

async function findBox(target: ArchiveMatch, args: Args, log: string[]): Promise<Found | undefined> {
  const home = target.home.clubId === "aalesunds-fk";
  const search = new URL(NB_ITEMS);
  search.searchParams.set("q", AAFK);
  search.searchParams.append("filter", "mediatype:aviser");
  search.searchParams.append("filter", `series:"${args.newspaper}"`);
  search.searchParams.append("filter", `date:[${shiftDate(target.date, 1)} TO ${shiftDate(target.date, 3)}]`);
  search.searchParams.set("size", "5");
  const items = ((await nb<NbSearch>("json", search.toString(), args.refresh))._embedded?.items ?? [])
    .filter((item) => item.metadata?.originInfo?.issued)
    .sort((a, b) => a.metadata!.originInfo!.issued!.localeCompare(b.metadata!.originInfo!.issued!));
  if (items.length === 0) { log.push("ingen utgave nevner Aalesund i dagene etter"); return undefined; }

  for (const item of items.slice(0, 3)) {
    const issued = item.metadata!.originInfo!.issued!;
    // Rettighetsgrensen: bare utgaver alle slipper inn til.
    if (item.accessInfo?.viewability !== "ALL" || item.accessInfo?.accessAllowedFrom !== "EVERYWHERE") {
      log.push(`${issued}: utgaven er ikke åpen`);
      continue;
    }
    const manifestUrl = item._links?.presentation?.href;
    if (!manifestUrl) continue;
    const manifest = await nb<IiifManifest>("json", manifestUrl, args.refresh);
    const canvases = manifest.sequences?.flatMap((sequence) => sequence.canvases ?? []) ?? [];
    const service = manifest.service?.["@id"];
    if (!service) continue;
    const hits = await nb<IiifSearch>("json", `${service}?q=${encodeURIComponent(AAFK)}`, args.refresh);
    const pages = [...new Set((hits.resources ?? []).map((resource) => String(resource.on ?? "").split("#")[0]))]
      .map((id) => canvases.findIndex((canvas) => canvas["@id"] === id))
      .filter((index) => index >= 0);

    // Samme kamp står ofte to steder i avisa: en kort boks ved referatet og den
    // fulle i resultatservicen. Alle sidene leses, og den rikeste boksen vinner.
    const worth = (box: ResultBox) =>
      (box.issues.length === 0 ? 8 : 0) + (box.goals.length > 0 ? 4 : 0) + (box.referee ? 2 : 0) + (box.attendance ? 1 : 0);
    let best: Found | undefined;
    for (const index of pages.slice(0, 8)) {
      const seeAlso = canvases[index]!["@seeAlso"];
      const altoUrl = Array.isArray(seeAlso) ? seeAlso.find((entry) => entry["@id"])?.["@id"] : seeAlso?.["@id"];
      if (!altoUrl) continue;
      const xml = await nb<string>("text", altoUrl, args.refresh);
      for (const box of parseResultBoxes(joinLines(readPageText(xml)))) {
        if (aafkSide(box.teams) !== (home ? "home" : "away")) continue;
        if (box.homeScore !== target.home.score || box.awayScore !== target.away.score) continue;
        if (!best || worth(box) > worth(best.box)) {
          best = { box, url: `https://www.nb.no/items/${item.id}?page=${index}`, issued, page: index + 1 };
        }
      }
    }
    if (best) return best;
    log.push(`${issued}: fant ingen boks med riktig side og resultat på ${pages.length} sider`);
  }
  return undefined;
}

async function run(args: Args): Promise<void> {
  const root = resolve(repoRoot(), process.env.AAFK_DATA_DIR ?? "data");
  const archive = await loadArchive(root);
  const before = [...archive.issues, ...crossValidate(archive)];
  if (before.length > 0) throw new Error(`arkivet har ${before.length} valideringsfeil før høsting`);

  assertMayFetch(archive, "nasjonalbiblioteket");
  if (args.write) assertMayPublish(archive, "nasjonalbiblioteket");

  const all = archive.matches
    .filter((match) => match.competition.id === args.competition && match.competition.season === args.season && match.status === "played")
    .sort((a, b) => a.date.localeCompare(b.date));
  if (all.length === 0) throw new Error(`arkivet har ingen spilte kamper i ${args.competition} ${args.season}`);
  const targets = all.slice(args.offset, args.limit === undefined ? undefined : args.offset + args.limit);
  console.log(
    `${args.newspaper}, resultatbokser ${args.season} → ${args.competition}, ${targets.length} av ${all.length} kamper`
    + `${args.write ? " (skriv)" : " (tørrkjøring)"}`,
  );

  if (args.resolveConflicts) {
    await resolveConflicts(root, all, args);
    return;
  }

  const known = knownAafkNames(archive, args.season);
  const report = { ...newEnrichmentReport(), skipped: [] as string[], remarks: [] as string[] };
  const planned: PlannedEnrichment[] = [];
  let found = 0;
  let complete = 0;

  // Først finnes alle boksene. Navnene avgjøres etterpå, for sesongen under
  // ett: én boks kan ikke si om «Ytteriand» er en lesefeil, men ti kan.
  const hits: Array<{ target: ArchiveMatch; hit: Found }> = [];
  for (const target of targets) {
    // Ingenting å hente: da går vi ikke til kilden heller.
    if (target.events.length > 0 && target.attendance !== undefined && target.home.halfTimeScore !== null) {
      complete += 1;
      continue;
    }
    const log: string[] = [];
    let hit: Found | undefined;
    try {
      hit = await findBox(target, args, log);
    } catch (error) {
      log.push(error instanceof Error ? error.message : String(error));
    }
    if (!hit) { report.skipped.push(`${target.id}: ${log.join("; ") || "ingen boks funnet"}`); continue; }
    found += 1;
    hits.push({ target, hit });
  }

  const sideOf = (target: ArchiveMatch) => (target.home.clubId === "aalesunds-fk" ? "home" : "away");
  const readings = hits.flatMap(({ target, hit }) => hit.box.issues.length > 0 ? [] : hit.box.goals
    .filter((goal) => goal.team === sideOf(target) && goal.type !== "own_goal" && goal.player)
    .map((goal) => goal.player!));
  const names = canonicalNames(readings, known);
  for (const [read, used] of names) {
    if (read !== used) report.remarks.push(`navn: «${read}» føres som ${used}`);
    else if (!known.has(read)) report.remarks.push(`navn: ${read} er ny for arkivet (${readings.filter((name) => name === read).length} mål)`);
  }

  for (const { target, hit } of hits) {
    const { box } = hit;
    // Hele boksen på én linje, så planen kan kontrolleres mot faksimilen før noe skrives.
    console.log(
      `  ${target.id} ← ${hit.issued} s. ${hit.page}: «${box.teams}» ${box.homeScore}-${box.awayScore} (${box.homeHalfTime ?? "?"}-${box.awayHalfTime ?? "?"})`
      + ` · ${box.attendance ?? "?"} tilskuere${box.referee ? ` · dommer ${box.referee}` : ""}`
      + ` · ${box.goals.map((goal) => `${goal.minute}${goal.type === "penalty_goal" ? " str." : goal.type === "own_goal" ? " selvmål" : ""} ${goal.player ?? ""}`.trim()).join(", ") || "ingen mål lest"}`,
    );

    let events: MatchEvent[] | undefined;
    if (box.issues.length === 0) {
      const side = sideOf(target);
      events = box.goals.map((goal) =>
        goal.team === side && goal.type !== "own_goal" && goal.player
          ? { ...goal, player: names.get(goal.player) ?? goal.player }
          : goal);
    } else {
      report.remarks.push(`${target.id}: målene er ikke ført (${box.issues.join("; ")})`);
    }
    for (const remark of box.remarks) report.remarks.push(`${target.id}: ${remark}`);

    // Pausen føres bare når avisa er enig med seg selv om den.
    const halfTime = box.remarks.length === 0 && box.issues.length === 0;
    const plan = planEnrichment(
      archive,
      target,
      {
        homeHalfTime: halfTime ? box.homeHalfTime : undefined,
        awayHalfTime: halfTime ? box.awayHalfTime : undefined,
        venue: box.venue,
        attendance: box.attendance,
        referee: box.referee,
        events,
      },
      hit.url,
      args.newspaper,
      report,
      "nasjonalbiblioteket",
    );
    if (plan) {
      plan.note = `Lest med ${NB_RESULT_BOX_ADAPTER} fra resultatboksen i ${args.newspaper} ${hit.issued.slice(0, 4)}-${hit.issued.slice(4, 6)}-${hit.issued.slice(6, 8)}, side ${hit.page}. `
        + "Resultat og målrekke er kontrollert mot hverandre. Navnene er lest med OCR og ikke kontrollert mot faksimilen, som er åpen hos Nasjonalbiblioteket.";
      planned.push(plan);
    }
  }

  console.log(JSON.stringify({
    kamper: targets.length,
    haddeAltFraFør: complete,
    boksFunnet: found,
    ...summarize(planned),
    avvik: report.conflicts.length,
    ikkeFunnet: report.skipped.length,
  }, null, 2));
  for (const line of report.conflicts) console.error(`AVVIK: ${line}`);
  for (const line of report.spellings) console.error(`SKRIVEMÅTE: ${line}`);
  for (const line of report.skipped) console.error(`IKKE FUNNET: ${line}`);
  for (const line of report.remarks) console.error(`MERK: ${line}`);

  if (!args.write) {
    console.log("Ingen filer skrevet. Bruk --write etter å ha kontrollert planen.");
    return;
  }

  await writeEnrichments(root, planned, {
    providerId: "nasjonalbiblioteket",
    retrievedAt: args.retrievedAt,
    note: `Lest med ${NB_RESULT_BOX_ADAPTER}. Bare felt som sto tomme er fylt.`,
  });
  const after = await loadArchive(root);
  const issues = [...after.issues, ...crossValidate(after)];
  if (issues.length > 0) {
    throw new Error(`skrev ${planned.length} kamper, men arkivet har ${issues.length} feil; se pnpm validate`);
  }
  console.log(`Skrev ${planned.length} kampfiler.`);
}

interface ConflictProposal {
  matchId: string;
  file: string;
  conflictIndex: number;
  field: "attendance" | "referee";
  current: string | number | undefined;
  chosen: string | number;
  /** Det avisa selv trykket, som kan være en annen skrivemåte enn den valgte. */
  said: string | number;
  chosenProviderId: string;
  valueChange: boolean;
  issued: string;
  page: number;
  url: string;
}

/**
 * Avgjør åpne konflikter med avisa som tredje kilde.
 *
 * Berikelsene fører uenighet om tilskuertall og dommer som uavgjort: to kilder,
 * to verdier, ingen valgt. Resultatboksen er en tredje kilde, uavhengig av
 * begge. Sier den det samme som nøyaktig én av dem, er konflikten avgjort på
 * det grunnlaget, og det står i kampfila hvilken utgave og side som avgjorde.
 * Sier den noe tredje, eller ingenting, blir konflikten stående.
 *
 * Å avgjøre en konflikt endrer en eksisterende kamp, og det godtar ikke
 * bevaringsvernet uten unntak. Derfor skriver tørrkjøringen planen til fil
 * (`--plan-out`), slik at unntakene kan legges inn og godkjennes først.
 */
async function resolveConflicts(root: string, all: ArchiveMatch[], args: Args): Promise<void> {
  const isOpen = (entry: ArchiveMatch["conflicts"][number]) =>
    entry.decision === "unresolved" && (entry.field === "attendance" || entry.field === "referee");
  const targets = all.filter((match) => match.conflicts.some(isOpen));
  console.log(
    `${args.newspaper} som tredje kilde, ${args.season} → ${args.competition}: ${targets.length} kamper med åpen konflikt`
    + `${args.write ? " (skriv)" : " (tørrkjøring)"}`,
  );

  const proposals: ConflictProposal[] = [];
  for (const target of targets) {
    const log: string[] = [];
    let hit: Found | undefined;
    try {
      hit = await findBox(target, args, log);
    } catch (error) {
      log.push(error instanceof Error ? error.message : String(error));
    }
    if (!hit) { console.error(`IKKE FUNNET: ${target.id}: ${log.join("; ") || "ingen boks funnet"}`); continue; }

    for (const [conflictIndex, conflict] of target.conflicts.entries()) {
      if (!isOpen(conflict)) continue;
      const field = conflict.field as "attendance" | "referee";
      const said = field === "attendance" ? hit.box.attendance : hit.box.referee;
      const values = conflict.values.map((entry) => `${entry.value} (${entry.providerId})`).join(" mot ");
      if (said === undefined) { console.error(`UAVGJORT: ${target.id} ${field}: boksen oppgir ikke feltet. ${values}`); continue; }
      const agreeing = conflict.values.filter((entry) =>
        typeof said === "number"
          ? entry.value === said
          : typeof entry.value === "string" && (entry.value === said || sameNameWrittenDifferently(entry.value, said)));
      if (agreeing.length !== 1) {
        console.error(`UAVGJORT: ${target.id} ${field}: ${args.newspaper} sier ${said}. ${values}`);
        continue;
      }
      const chosen = agreeing[0]!.value as string | number;
      const current = field === "attendance" ? target.attendance : target.referee;
      proposals.push({
        matchId: target.id, file: target.file, conflictIndex, field, current, chosen, said,
        chosenProviderId: agreeing[0]!.providerId, valueChange: current !== chosen,
        issued: hit.issued, page: hit.page, url: hit.url,
      });
      console.log(`  ${target.id} ${field}: ${args.newspaper} ${hit.issued} s. ${hit.page} sier ${said} → ${chosen} (${agreeing[0]!.providerId})${current !== chosen ? `, arkivet har ${current}` : ""}. ${values}`);
    }
  }

  console.log(JSON.stringify({
    kamperMedÅpenKonflikt: targets.length,
    avgjøres: proposals.length,
    verdiEndres: proposals.filter((entry) => entry.valueChange).length,
  }, null, 2));
  if (args.planOut) await writeFile(resolve(args.planOut), `${JSON.stringify(proposals, null, 2)}\n`, "utf8");

  if (!args.write) {
    console.log("Ingen filer skrevet. Legg inn unntak for planen før --write.");
    return;
  }

  const byMatch = new Map<string, ConflictProposal[]>();
  for (const proposal of proposals) byMatch.set(proposal.matchId, [...(byMatch.get(proposal.matchId) ?? []), proposal]);
  for (const [matchId, entries] of byMatch) {
    const source = all.find((match) => match.id === matchId)!;
    const { file, ...value } = structuredClone(source);
    for (const entry of entries) {
      const conflict = value.conflicts[entry.conflictIndex]!;
      const date = `${entry.issued.slice(0, 4)}-${entry.issued.slice(4, 6)}-${entry.issued.slice(6, 8)}`;
      conflict.resolved = true;
      conflict.decision = "independent_source";
      conflict.chosen = entry.chosen;
      conflict.chosenProviderId = entry.chosenProviderId;
      conflict.decidedAt = args.retrievedAt;
      // Avisas egen verdi føres som en tredje verdi, så avgjørelsen kan
      // etterprøves mot det den bygger på og ikke bare mot begrunnelsen.
      conflict.values.push({
        value: entry.said,
        providerId: "nasjonalbiblioteket",
        note: `${args.newspaper} ${date}, side ${entry.page}, resultatboks lest med OCR: ${entry.url}`,
      });
      conflict.reason = `Resultatboksen i ${args.newspaper} ${date}, side ${entry.page}, oppgir ${entry.said}, `
        + "og er en tredje kilde, uavhengig av de to som var uenige. Avgjort maskinelt etter regelen "
        + "«en tredje kilde som er enig med nøyaktig én av verdiene»; boksen er lest med OCR, og ingen har "
        + "sett på faksimilen, som er åpen hos Nasjonalbiblioteket.";
      delete conflict.note;
      if (entry.field === "attendance") value.attendance = entry.chosen as number;
      else value.referee = entry.chosen as string;
    }
    value.providers.push({
      providerId: "nasjonalbiblioteket",
      url: entries[0]!.url,
      retrievedAt: args.retrievedAt,
      fields: [],
      note: `Lest med ${NB_RESULT_BOX_ADAPTER} som tredje kilde for å avgjøre konflikt om ${entries.map((entry) => entry.field === "attendance" ? "tilskuertall" : "dommer").join(" og ")}; se conflicts.`,
    });
    await writeFile(resolve(root, file), stringify(matchSchema.parse(value), { lineWidth: 0, defaultStringType: "PLAIN" }), "utf8");
  }
  const after = await loadArchive(root);
  const issues = [...after.issues, ...crossValidate(after)];
  if (issues.length > 0) throw new Error(`skrev ${byMatch.size} kamper, men arkivet har ${issues.length} feil; se pnpm validate`);
  console.log(`Avgjorde ${proposals.length} konflikter i ${byMatch.size} kampfiler.`);
}

function parseArgs(argv: string[]): Args {
  const values = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) flags.add(arg);
    else { values.set(arg, next); i++; }
  }

  const season = Number(values.get("--season"));
  const competition = values.get("--competition");
  if (!Number.isInteger(season) || !competition) {
    throw new Error(
      "bruk: --season ÅR --competition ARKIV-ID [--newspaper Dagsavisen] [--limit N] [--offset N] "
      + "[--resolve-conflicts [--plan-out FIL]] [--retrieved-at ÅÅÅÅ-MM-DD] [--refresh] [--write]",
    );
  }
  const newspaper = values.get("--newspaper") ?? "Dagsavisen";
  if (!/^[\p{L}0-9 .'-]{2,60}$/u.test(newspaper)) throw new Error("--newspaper må være et avisnavn");
  const number = (flag: string): number | undefined => {
    if (!values.has(flag)) return undefined;
    const value = Number(values.get(flag));
    if (!Number.isInteger(value) || value < 0) throw new Error(`${flag} må være et heltall`);
    return value;
  };
  const retrievedAt = values.get("--retrieved-at");
  if (flags.has("--write") && !retrievedAt) {
    throw new Error("--write krever --retrieved-at ÅÅÅÅ-MM-DD, så differ kan gjenskapes");
  }

  return {
    season,
    competition,
    newspaper,
    limit: number("--limit"),
    offset: number("--offset") ?? 0,
    retrievedAt: retrievedAt ?? new Date().toISOString().slice(0, 10),
    refresh: flags.has("--refresh"),
    write: flags.has("--write"),
    resolveConflicts: flags.has("--resolve-conflicts"),
    planOut: values.get("--plan-out"),
  };
}

await run(parseArgs(process.argv.slice(2)));
