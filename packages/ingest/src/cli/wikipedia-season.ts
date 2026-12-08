import { resolve } from "node:path";
import { crossValidate, loadArchive, repoRoot } from "@aafkstats/schema/load";
import type { MatchEvent } from "@aafkstats/schema";
import { fetchJson } from "../http.js";
import { assertMayFetch, assertMayPublish } from "../policy.js";
import {
  expandFromSquad,
  parseSeasonMatches,
  parseSquadNames,
} from "../adapters/wikipedia-season-matches.js";
import type { WikipediaSeasonMatch } from "../adapters/wikipedia-season-matches.js";
import { newEnrichmentReport, planEnrichment, summarize, writeEnrichments } from "../enrich.js";
import type { ArchiveMatch, PlannedEnrichment } from "../enrich.js";

/**
 * Beriker én sesong fra sesongartikkelen på italiensk Wikipedia.
 *
 * Samme regel som for RSSSFs kampstatistikk: kampene finnes fra før, tomme
 * felt fylles, ingenting overskrives, og avvik meldes. Det artikkelen har og
 * RSSSF mangler, er dommer før 2007, de to første cuprundene, og sesongene
 * utenfor toppserien.
 *
 * Kampen finnes på dato, hjemme/borte og resultat. Lagnavnene i artikkelen
 * brukes ikke til oppslag: de er skrevet på italiensk vis og skifter form
 * mellom årgangene, mens dato og resultat er entydige innenfor én sesong.
 */
const WIKIPEDIA_SEASON_ADAPTER = "wikipedia-season@1";

interface Args {
  season: number;
  lang: string;
  title: string;
  retrievedAt: string;
  refresh: boolean;
  write: boolean;
}

interface RestPage {
  title: string;
  latest: { id: number; timestamp: string };
  source: string;
}

const isAafk = (name: string) => /aalesund/i.test(name);

function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Kampen i arkivet artikkelens kamp er, når akkurat én passer. */
function findTarget(targets: ArchiveMatch[], entry: WikipediaSeasonMatch): ArchiveMatch | undefined {
  const home = isAafk(entry.home);
  if (home === isAafk(entry.away)) return undefined;
  const fits = (match: ArchiveMatch, date: string) =>
    match.date === date
    && (home ? match.home.clubId : match.away.clubId) === "aalesunds-fk"
    && match.home.score === entry.homeScore
    && match.away.score === entry.awayScore;
  const exact = targets.filter((match) => fits(match, entry.date));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return undefined;
  // Kilder er av og til en dag uenige om datoen, særlig for kveldskamper. Med
  // samme side og samme resultat dagen før eller etter er det samme kamp.
  const near = targets.filter((match) => fits(match, shiftDate(entry.date, -1)) || fits(match, shiftDate(entry.date, 1)));
  return near.length === 1 ? near[0] : undefined;
}

async function run(args: Args): Promise<void> {
  const root = resolve(repoRoot(), process.env.AAFK_DATA_DIR ?? "data");
  const archive = await loadArchive(root);
  const before = [...archive.issues, ...crossValidate(archive)];
  if (before.length > 0) throw new Error(`arkivet har ${before.length} valideringsfeil før høsting`);

  assertMayFetch(archive, "wikipedia");
  if (args.write) assertMayPublish(archive, "wikipedia");

  const api = `https://${args.lang}.wikipedia.org/w/rest.php/v1/page/${encodeURIComponent(args.title.replace(/ /g, "_"))}`;
  console.log(`Wikipedia (${args.lang}) «${args.title}» → sesongen ${args.season}${args.write ? " (skriv)" : " (tørrkjøring)"}`);
  const page = await fetchJson<RestPage>(api, { refresh: args.refresh });
  // Lenken peker på revisjonen som ble lest, ikke på artikkelen slik den er i dag.
  const url = `https://${args.lang}.wikipedia.org/w/index.php?title=${encodeURIComponent(page.title.replace(/ /g, "_"))}&oldid=${page.latest.id}`;

  const entries = parseSeasonMatches(page.source);
  const squad = parseSquadNames(page.source);
  const targets = archive.matches.filter((match) =>
    match.status === "played" && (match.competition.season === args.season || match.date.startsWith(`${args.season}-`)),
  );

  const report = { ...newEnrichmentReport(), skipped: [] as string[], remarks: [] as string[] };
  const planned: PlannedEnrichment[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const what = `${entry.date} ${entry.home} - ${entry.away} ${entry.homeScore}-${entry.awayScore}`;
    const target = findTarget(targets, entry);
    if (!target) { report.skipped.push(`${what}: fant ikke kampen i arkivet på dato, side og resultat`); continue; }
    if (seen.has(target.id)) { report.skipped.push(`${what}: samme kamp står to ganger i artikkelen`); continue; }
    seen.add(target.id);

    // Målene brukes bare når de gir resultatet. Tilskuertall, dommer og bane
    // står i egne felt og er like gode selv om målscorerlista har en feil.
    let events: MatchEvent[] | undefined;
    if (entry.issues.length === 0) {
      const aafkSide = isAafk(entry.home) ? "home" : "away";
      events = entry.goals.map((goal) => {
        if (goal.team !== aafkSide || goal.type === "own_goal" || !goal.player || !entry.shortNames.includes(goal.player)) return goal;
        const full = expandFromSquad(goal.player, squad);
        return full ? { ...goal, player: full } : goal;
      });
      const stillShort = events.filter((goal) => goal.player && entry.shortNames.includes(goal.player)).map((goal) => goal.player);
      if (target.events.length === 0 && stillShort.length > 0) {
        report.remarks.push(`${target.id}: målscorere bare med etternavn: ${[...new Set(stillShort)].join(", ")}`);
      }
    } else if (target.events.length === 0) {
      report.remarks.push(`${target.id}: målene er ikke ført (${entry.issues.join("; ")})`);
    }

    const plan = planEnrichment(
      archive,
      target,
      { venue: entry.venue, attendance: entry.attendance, referee: entry.referee, events },
      url,
      "Wikipedia",
      report,
      "wikipedia",
    );
    if (plan) planned.push(plan);
  }

  console.log(JSON.stringify({
    kamperIArtikkelen: entries.length,
    kamperIArkivet: targets.length,
    funnet: seen.size,
    ...summarize(planned),
    avvik: report.conflicts.length,
    hoppetOver: report.skipped.length,
  }, null, 2));
  for (const line of report.conflicts) console.error(`AVVIK: ${line}`);
  for (const line of report.spellings) console.error(`SKRIVEMÅTE: ${line}`);
  for (const line of report.skipped) console.error(`HOPPET OVER: ${line}`);
  for (const [name, hits] of report.unknownVenues) console.error(`UKJENT BANE: «${name}» (${hits} kamper)`);
  for (const line of report.remarks) console.error(`MERK: ${line}`);

  if (!args.write) {
    console.log("Ingen filer skrevet. Bruk --write etter å ha kontrollert planen.");
    return;
  }

  await writeEnrichments(root, planned, {
    providerId: "wikipedia",
    retrievedAt: args.retrievedAt,
    note: `Lest med ${WIKIPEDIA_SEASON_ADAPTER} fra kampmalene i sesongartikkelen. Bare felt som sto tomme er fylt.`,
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
  if (!Number.isInteger(season) || season < 1900 || season > 2100) {
    throw new Error("bruk: --season ÅR [--lang it] [--title ARTIKKEL] [--retrieved-at ÅÅÅÅ-MM-DD] [--refresh] [--write]");
  }
  const lang = values.get("--lang") ?? "it";
  if (!/^[a-z]{2,3}$/.test(lang)) throw new Error("--lang må være en språkkode, f.eks. it");
  const retrievedAt = values.get("--retrieved-at");
  if (flags.has("--write") && !retrievedAt) {
    throw new Error("--write krever --retrieved-at ÅÅÅÅ-MM-DD, så differ kan gjenskapes");
  }

  return {
    season,
    lang,
    // Artiklene heter det samme hvert år. En annen tittel er for årgangen der
    // noen har valgt et annet navn, ikke for å peke kommandoen et annet sted.
    title: values.get("--title") ?? `Aalesunds Fotballklubb ${season}`,
    retrievedAt: retrievedAt ?? new Date().toISOString().slice(0, 10),
    refresh: flags.has("--refresh"),
    write: flags.has("--write"),
  };
}

await run(parseArgs(process.argv.slice(2)));
