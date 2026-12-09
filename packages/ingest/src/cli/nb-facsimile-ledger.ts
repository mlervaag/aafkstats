import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { facsimileReadings, GOAL_EVENT_TYPES } from "@aafkstats/schema";
import { crossValidate, loadArchive, repoRoot } from "@aafkstats/schema/load";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";
import { assertMayPublish } from "../policy.js";
import { newEnrichmentReport, planEnrichment, summarize, writeEnrichments } from "../enrich.js";
import type { ArchiveMatch, PlannedEnrichment } from "../enrich.js";
import {
  accessPhrase,
  goalsHaveMinutes,
  printedScoreMismatch,
  readingFacts,
  readingLineups,
  readingProblems,
  readingRemarks,
  readingUrl,
  renamedPlayers,
  reviewEntry,
  upsertReviews,
} from "../facsimile/ledger.js";
import type { FacsimileReviewEntry } from "../facsimile/ledger.js";

/**
 * Fører lesinger gjort for hånd i faksimilen inn i kampfilene.
 *
 * Lesingene står i `data/discovery/facsimile-readings/`, én fil per avis og
 * sesong. Kommandoen henter ingenting: alt den vet, står i fila, og fila er
 * det som kan etterprøves. Den gjør tre ting:
 *
 * 1. holder hver lesing opp mot seg selv og mot arkivet — er resultatet det
 *    samme, og går målrekka opp i det?
 * 2. fyller tomme felt i kampfila med samme regel som de andre berikelsene,
 *    også laguttaket, og lenker referatet fra `externalReports`
 * 3. fører gjennomgangen i `newspaper-enrichment-reviews.yaml`, så statusen
 *    for avisløypa vet at kampen er lest
 *
 * Tørrkjøring er standard. `--write` skriver.
 */

const parsed = parseArgs({
  args: process.argv.slice(2).filter((argument, index) => argument !== "--" || index > 0),
  options: {
    ledger: { type: "string" },
    write: { type: "boolean", default: false },
  },
  strict: true,
});
if (!parsed.values.ledger) {
  throw new Error("bruk: --ledger data/discovery/facsimile-readings/<avis>-<år>.yaml [--write]");
}

const repo = repoRoot();
const root = resolve(repo, process.env.AAFK_DATA_DIR ?? "data");
const ledgerPath = resolve(repo, parsed.values.ledger);
const ledger = facsimileReadings.parse(parseArchiveYaml(await readFile(ledgerPath, "utf8")));
const archive = await loadArchive(root);
const before = [...archive.issues, ...crossValidate(archive)];
if (before.length > 0) throw new Error(`arkivet har ${before.length} valideringsfeil før berikelsen`);
if (parsed.values.write) assertMayPublish(archive, ledger.providerId);

const matches = new Map(archive.matches.map((match) => [match.id, match]));
const clubs = new Map(archive.clubs.map((club) => [club.id, club.name]));
const report = { ...newEnrichmentReport(), skipped: [] as string[], remarks: [] as string[] };
const planned: PlannedEnrichment[] = [];
const reviews: FacsimileReviewEntry[] = [];

console.log(`${ledger.newspaper}, ${ledger.readings.length} lesinger fra ${ledgerPath}${parsed.values.write ? " (skriv)" : " (tørrkjøring)"}`);

for (const reading of ledger.readings) {
  const target = matches.get(reading.matchId);
  if (!target) {
    report.skipped.push(`${reading.matchId}: finnes ikke i arkivet`);
    continue;
  }
  const problems = readingProblems(reading);
  const mismatch = printedScoreMismatch(reading, target);
  if (mismatch) problems.push(mismatch);
  if (problems.length > 0) {
    report.skipped.push(`${reading.matchId}: ${problems.join("; ")}`);
    continue;
  }

  const url = readingUrl(reading);
  const label = `${clubs.get(target.home.clubId) ?? target.home.clubId}–${clubs.get(target.away.clubId) ?? target.away.clubId}`;
  const facts = readingFacts(reading, ledger.names);
  let plan = planEnrichment(archive, target, facts, url, ledger.newspaper, report, ledger.providerId);
  // Det enrich.ts ikke kjenner — laguttak og referatlenken — legges på samme plan,
  // med samme regel: bare det som står tomt.
  const extend = (field: string, step: (match: ArchiveMatch) => void) => {
    if (!plan) plan = { match: target, url, fields: [], conflictFields: [], apply: () => {} };
    const apply = plan.apply;
    plan.fields.push(field);
    plan.apply = (match) => { apply(match); step(match); };
  };
  for (const lineup of readingLineups(reading, ledger.names)) {
    const existing = target.lineups?.[lineup.team];
    if (existing && (existing.starters.length > 0 || existing.subs.length > 0)) {
      report.remarks.push(`${reading.matchId}: har laguttak for ${lineup.team} fra før, avisas er ikke ført`);
      continue;
    }
    extend(`lineups.${lineup.team}`, (match) => {
      const { team, ...entry } = lineup;
      match.lineups = { ...match.lineups, [team]: entry };
    });
  }
  // Referatet lenkes selv når faktaboksen ikke hadde noe nytt å fylle.
  if (!target.externalReports.some((entry) => entry.url === url)) {
    const externalReport = { publisher: ledger.newspaper, url, date: reading.issued };
    extend("externalReports", (match) => { match.externalReports.push(externalReport); });
  }
  if (reading.attendanceApprox !== undefined) {
    report.remarks.push(`${reading.matchId}: omtrent ${reading.attendanceApprox} tilskuere, ikke ført som tilskuertall`);
  }
  if (!reading.eventsWithheld && !goalsHaveMinutes(reading)) {
    report.remarks.push(`${reading.matchId}: mål uten minutt, så målene står i lesingens rekkefølge og ikke sortert på minutt`);
  }
  if (reading.eventsWithheld) {
    report.remarks.push(`${reading.matchId}: mål og kort er holdt tilbake (${reading.eventsWithheld})`);
  }
  for (const remark of readingRemarks(reading, ledger.names)) report.remarks.push(`${reading.matchId}: ${remark}`);
  const unplacedCards = reading.events.filter((event) => event.minute === undefined && !GOAL_EVENT_TYPES.has(event.type)).length;
  if (plan) {
    const page = reading.page;
    plan.note = `Lest i faksimile av ${ledger.newspaper} ${reading.issued}, side ${page}, ${ledger.openAccess ? accessPhrase(true) : "med innlogget forsknings- og dokumentasjonstilgang hos Nasjonalbiblioteket"}. `
      + "Resultat, pause og målrekke er kontrollert mot hverandre. Ingen avistekst er lagret.";
    planned.push(plan);
  }
  const fieldsAdded = plan?.fields ?? [];
  const newEvents = fieldsAdded.includes("events") ? (facts.events?.length ?? 0) : 0;
  const newPlayers = reading.lineups.reduce((total, lineup) => total + (fieldsAdded.includes(`lineups.${lineup.team}`) ? lineup.starters.length + lineup.substitutes.length : 0), 0);
  reviews.push(reviewEntry(reading, ledger.newspaper, label, fieldsAdded, newEvents, newPlayers, ledger.openAccess, {
    reader: ledger.reader ?? "assistant",
    checkedByHuman: ledger.checkedByHuman,
  }));

  const shown = facts.events?.map((event) => `${event.minute ?? "–"}${event.stoppage ? `+${event.stoppage}` : ""}${event.type === "own_goal" ? " selvmål" : event.type === "penalty_goal" ? " str." : event.type === "red_card" ? " rødt" : ""} ${event.player ?? ""}`.trim());
  console.log(
    `  ${reading.matchId} ← ${reading.issued} s. ${reading.page}: ${reading.printed.home}-${reading.printed.away}`
    + ` (${reading.halfTime ? `${reading.halfTime.home}-${reading.halfTime.away}` : "?"})`
    + ` · ${reading.attendance ?? (reading.attendanceApprox ? `ca. ${reading.attendanceApprox}` : "?")} tilskuere`
    + ` · dommer ${reading.referee ?? "?"} · ${shown?.join(", ") || "ingen mål"}`
    + (unplacedCards > 0 ? ` · ${unplacedCards} kort uten minutt` : "")
    + (reading.lineups.length > 0 ? ` · laguttak ${reading.lineups.map((lineup) => `${lineup.team} ${lineup.starters.length}+${lineup.substitutes.length}`).join(", ")}` : "")
    + ` → ${fieldsAdded.join(", ") || "ingenting nytt"}`,
  );
}

for (const [printed, count] of renamedPlayers(ledger.readings, ledger.names)) {
  report.remarks.push(`navn: «${printed}» føres som ${ledger.names[printed]} (${count} ganger)`);
}

console.log(JSON.stringify({
  lesinger: ledger.readings.length,
  ...summarize(planned),
  laguttak: planned.filter((entry) => entry.fields.some((field) => field.startsWith("lineups."))).length,
  referatLenket: planned.filter((entry) => entry.fields.includes("externalReports")).length,
  avvik: report.conflicts.length,
  ukjenteBaner: report.unknownVenues.size,
  ikkeFørt: report.skipped.length,
}, null, 2));
for (const line of report.conflicts) console.error(`AVVIK: ${line}`);
for (const line of report.spellings) console.error(`SKRIVEMÅTE: ${line}`);
for (const line of report.minutes) console.error(`MINUTT: ${line}`);
for (const [venue, count] of report.unknownVenues) console.error(`UKJENT BANE: «${venue}» (${count})`);
for (const line of report.skipped) console.error(`IKKE FØRT: ${line}`);
for (const line of report.remarks) console.error(`MERK: ${line}`);

if (!parsed.values.write) {
  console.log("Ingen filer skrevet. Bruk --write etter å ha kontrollert planen.");
} else {
  await writeEnrichments(root, planned, {
    providerId: ledger.providerId,
    retrievedAt: ledger.readAt,
    note: `Lest i faksimile av ${ledger.newspaper}. Bare felt som sto tomme er fylt.`,
  });
  if (ledger.reviewLog) {
    const reviewPath = resolve(root, "discovery", "newspaper-enrichment-reviews.yaml");
    const current = (await readFile(reviewPath, "utf8")).split("\r\n").join("\n");
    const temporary = `${reviewPath}.tmp`;
    await writeFile(temporary, upsertReviews(current, reviews), "utf8");
    await rename(temporary, reviewPath);
  }

  const after = await loadArchive(root);
  const issues = [...after.issues, ...crossValidate(after)];
  if (issues.length > 0) {
    throw new Error(`skrev ${planned.length} kamper, men arkivet har ${issues.length} feil; se pnpm validate`);
  }
  console.log(`Skrev ${planned.length} kampfiler og ${ledger.reviewLog ? reviews.length : 0} gjennomganger.`);
}
