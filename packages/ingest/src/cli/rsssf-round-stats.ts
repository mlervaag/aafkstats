import { resolve } from "node:path";
import { clubKey, clubNameForms } from "@aafkstats/schema";
import { crossValidate, loadArchive, repoRoot } from "@aafkstats/schema/load";
import type { Archive } from "@aafkstats/schema/load";
import { fetchText } from "../http.js";
import { assertMayFetch, assertMayPublish } from "../policy.js";
import { AAFK_SOURCE_NAME, alias } from "../adapters/rsssf.js";
import { goalsToEvents, parseRoundStats } from "../adapters/rsssf-round-stats.js";
import type { RoundStatsMatch } from "../adapters/rsssf-round-stats.js";
import { newEnrichmentReport, planEnrichment, summarize, writeEnrichments } from "../enrich.js";
import type { MatchFacts, PlannedEnrichment } from "../enrich.js";

/**
 * Beriker én toppseriesesong med RSSSFs rundestatistikk.
 *
 * Kampene finnes i arkivet fra før. Denne kommandoen oppretter ingen, flytter
 * ingen og retter ingen: den fyller felt som står tomme — pauseresultat, bane,
 * tilskuertall, dommer og målscorere — og fører RSSSF som kilde for akkurat de
 * feltene. Står det noe der fra før, blir det stående. Sier RSSSF noe annet,
 * meldes det som avvik, og et menneske avgjør.
 *
 * Samme forsiktighet som de andre innhøsterne: sesong og konkurranse står i
 * kallet, tørrkjøring er standard, og en kjøring leser aldri mer enn rundene i
 * den ene sesongen.
 */
const BASE = "http://www.rsssf.no";
const RSSSF_ROUND_STATS_ADAPTER = "rsssf-round-stats@1";

interface Args {
  season: number;
  competition: string;
  rounds?: number;
  extraPages: string[];
  /** Eksplisitte sider i stedet for rundesidene. Cupen har ikke runder som serien. */
  pages?: string[];
  retrievedAt: string;
  refresh: boolean;
  write: boolean;
}

const isAafk = (name: string) => clubKey(alias(name)) === clubKey(alias(AAFK_SOURCE_NAME));

/** Klubben i arkivet RSSSF-navnet peker på, når det er entydig. */
function resolveClub(archive: Archive, name: string): string | undefined {
  const key = clubKey(alias(name));
  const byAlias = archive.clubs.filter((club) => String(club.aliases.rsssf ?? "") === key);
  if (byAlias.length === 1) return byAlias[0]!.id;
  const byName = archive.clubs.filter((club) => clubNameForms(club).some((form) => clubKey(form) === key));
  return byName.length === 1 ? byName[0]!.id : undefined;
}

/** Blokka fra rundesida som fakta i arkivets enheter. */
function factsFrom(block: RoundStatsMatch): MatchFacts {
  return {
    homeHalfTime: block.homeHalfTime,
    awayHalfTime: block.awayHalfTime,
    venue: block.venue,
    attendance: block.attendance,
    referee: block.referee,
    events: goalsToEvents(block.goals),
  };
}

async function run(args: Args): Promise<void> {
  const root = resolve(repoRoot(), process.env.AAFK_DATA_DIR ?? "data");
  const archive = await loadArchive(root);
  const before = [...archive.issues, ...crossValidate(archive)];
  if (before.length > 0) throw new Error(`arkivet har ${before.length} valideringsfeil før høsting`);

  assertMayFetch(archive, "rsssf");
  if (args.write) assertMayPublish(archive, "rsssf");

  const competition = archive.competitions.find((entry) => entry.id === args.competition);
  if (!competition) throw new Error(`ukjent konkurranse: ${args.competition}`);
  const league = competition.type === "league";

  // I serien er det bare seriekampene som står på rundesidene; kvalifiseringen
  // gjør det ikke. I cupen er alle kampene cupkamper, uansett stadium.
  const targets = archive.matches.filter((match) =>
    match.competition.id === args.competition
    && match.competition.season === args.season
    && (!league || match.competition.stage === "regular_season")
    && match.status === "played",
  );
  if (targets.length === 0) {
    throw new Error(`arkivet har ingen spilte kamper i ${args.competition} ${args.season}`);
  }

  let pages: string[];
  if (args.pages) {
    pages = args.pages;
  } else {
    if (!league) {
      throw new Error("cupen har ikke rundesider som serien; oppgi --pages 3cup,4cup,qcup,scup,fcup");
    }
    const rounds = args.rounds ?? Math.max(...targets.map((match) => match.competition.round ?? 0));
    if (rounds < 1) throw new Error("kampene mangler rundenummer; oppgi --rounds N");
    pages = [...Array.from({ length: rounds }, (_, index) => `${index + 1}s`), ...args.extraPages];
  }

  console.log(
    `RSSSF kampstatistikk ${args.season} → ${args.competition}, ${pages.length} sider`
    + `${args.write ? " (skriv)" : " (tørrkjøring)"}`,
  );
  const report = { ...newEnrichmentReport(), skipped: [] as string[], remarks: [] as string[] };
  const planned: PlannedEnrichment[] = [];
  const seen = new Set<string>();
  let blocksOnPages = 0;

  for (const page of pages) {
    const url = `${BASE}/${args.season}/${encodeURIComponent(page)}`;
    let text: string;
    try {
      text = await fetchText(url, { refresh: args.refresh });
    } catch (error) {
      report.skipped.push(`${page}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    const blocks = parseRoundStats(text);
    blocksOnPages += blocks.length;

    for (const block of blocks.filter((entry) => isAafk(entry.home) || isAafk(entry.away))) {
      const home = isAafk(block.home);
      const opponentName = home ? block.away : block.home;
      const opponentId = resolveClub(archive, opponentName);
      const target = opponentId === undefined ? undefined : targets.find((match) =>
        (home ? match.away.clubId : match.home.clubId) === opponentId
        && (home ? match.home.clubId : match.away.clubId) === "aalesunds-fk",
      );
      const what = `${page}: ${block.home} - ${block.away} ${block.homeScore}-${block.awayScore}`;
      if (!target) { report.skipped.push(`${what}: fant ikke kampen i arkivet`); continue; }
      if (seen.has(target.id)) { report.skipped.push(`${what}: kampen sto også på en tidligere side`); continue; }
      seen.add(target.id);

      if (target.home.score !== block.homeScore || target.away.score !== block.awayScore) {
        report.conflicts.push(
          `${target.id}: resultat ${target.home.score}-${target.away.score} i arkivet, ${block.homeScore}-${block.awayScore} hos RSSSF`,
        );
        continue;
      }
      if (block.issues.length > 0) {
        report.skipped.push(`${what}: ${block.issues.join("; ")}`);
        continue;
      }
      for (const remark of block.remarks) report.remarks.push(`${target.id}: ${remark}`);

      const entry = planEnrichment(archive, target, factsFrom(block), url, "RSSSF", report, "rsssf");
      if (entry) planned.push(entry);
    }
  }

  const missing = targets.filter((match) => !seen.has(match.id)).map((match) => match.id);
  console.log(JSON.stringify({
    kamperPåSidene: blocksOnPages,
    kamperIArkivet: targets.length,
    funnetHosRsssf: seen.size,
    ...summarize(planned),
    avvik: report.conflicts.length,
    hoppetOver: report.skipped.length,
  }, null, 2));
  for (const line of report.conflicts) console.error(`AVVIK: ${line}`);
  for (const line of report.spellings) console.error(`SKRIVEMÅTE: ${line}`);
  for (const line of report.skipped) console.error(`HOPPET OVER: ${line}`);
  for (const id of missing) console.error(`IKKE FUNNET: ${id} står ikke på sidene som ble lest`);
  for (const [name, hits] of report.unknownVenues) console.error(`UKJENT BANE: «${name}» (${hits} kamper)`);
  for (const line of report.remarks) console.error(`MERK: ${line}`);

  if (!args.write) {
    console.log("Ingen filer skrevet. Bruk --write etter å ha kontrollert planen.");
    return;
  }

  await writeEnrichments(root, planned, {
    providerId: "rsssf",
    retrievedAt: args.retrievedAt,
    note: `Lest med ${RSSSF_ROUND_STATS_ADAPTER}. Bare felt som sto tomme er fylt.`,
  });

  const after = await loadArchive(root);
  const issues = [...after.issues, ...crossValidate(after)];
  if (issues.length > 0) {
    throw new Error(`skrev ${planned.length} kamper, men arkivet har ${issues.length} feil; se pnpm validate`);
  }
  console.log(`Skrev ${planned.length} kampfiler.`);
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
      "bruk: --season ÅR --competition ARKIV-ID [--rounds N] [--extra-pages 9s+,17s+] "
      + "[--pages 3cup,4cup,qcup,scup,fcup] [--retrieved-at ÅÅÅÅ-MM-DD] [--refresh] [--write]",
    );
  }
  const rounds = values.has("--rounds") ? Number(values.get("--rounds")) : undefined;
  if (rounds !== undefined && (!Number.isInteger(rounds) || rounds < 1 || rounds > 40)) {
    throw new Error("--rounds må være et heltall mellom 1 og 40");
  }
  const extraPages = (values.get("--extra-pages") ?? "").split(",").map((page) => page.trim()).filter(Boolean);
  const pages = values.has("--pages")
    ? (values.get("--pages") ?? "").split(",").map((page) => page.trim()).filter(Boolean)
    : undefined;
  if (pages && pages.length === 0) throw new Error("--pages trenger minst ett sidenavn");
  for (const page of [...extraPages, ...(pages ?? [])]) {
    // Bare sidenavn slik RSSSF lenker dem fra sesongsiden: «9s+», «11s».
    if (!/^[A-Za-z0-9+-]+$/.test(page)) throw new Error(`«${page}» er ikke et sidenavn`);
  }
  const retrievedAt = values.get("--retrieved-at");
  if (flags.has("--write") && !retrievedAt) {
    throw new Error("--write krever --retrieved-at ÅÅÅÅ-MM-DD, så differ kan gjenskapes");
  }

  return {
    season,
    competition,
    rounds,
    extraPages,
    pages,
    retrievedAt: retrievedAt ?? new Date().toISOString().slice(0, 10),
    refresh: flags.has("--refresh"),
    write: flags.has("--write"),
  };
}

await run(parseArgs(process.argv.slice(2)));
