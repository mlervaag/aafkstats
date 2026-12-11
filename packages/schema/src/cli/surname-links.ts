/**
 * Kobler etternavn i kampenes hendelser til personfiler der arkivet har et
 * holdepunkt for hvem det er. Regelen står i `surname-links.ts`.
 *
 * Uten argument: viser forslagene med begrunnelse og hva som ikke kobles.
 * `--write`: fører koblingene på personfilene som `matchEvents`. Kampfilene
 * røres ikke. Sluttkoden er alltid 0.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { dataDir, loadArchive } from "../load.js";
import { personPath } from "../person.js";
import { parseArchiveYaml } from "../yaml.js";
import { appendMatchEvents, proposeSurnameLinks } from "../surname-links.js";
import type { SurnameLink } from "../surname-links.js";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

const write = process.argv.includes("--write");
const root = dataDir();
const archive = await loadArchive(root);
const { links, skipped } = proposeSurnameLinks(archive);

console.log(`Etternavn i hendelser: ${links.length} kan kobles, ${skipped.length} kan ikke\n`);
for (const link of links) {
  console.log(`  ${link.matchId} ${link.name} → ${link.personName} ${DIM}(${link.basis})${RESET}`);
}
const reasons = new Map<string, number>();
for (const skip of skipped) reasons.set(skip.reason, (reasons.get(skip.reason) ?? 0) + 1);
console.log("\nIkke koblet:");
for (const [reason, count] of reasons) console.log(`  ${count} ${reason}`);

if (write) {
  const byPerson = new Map<string, SurnameLink[]>();
  for (const link of links) byPerson.set(link.personId, [...(byPerson.get(link.personId) ?? []), link]);
  for (const [personId, personLinks] of byPerson) {
    const path = resolve(root, personPath(personId));
    const text = appendMatchEvents(readFileSync(path, "utf8"), personLinks);
    const parsed = parseArchiveYaml(text) as { matchEvents?: { match: string; event: number }[] };
    const written = new Set((parsed.matchEvents ?? []).map((e) => `${e.match}|${e.event}`));
    for (const link of personLinks) {
      if (!written.has(`${link.matchId}|${link.eventIndex}`)) throw new Error(`${personId}: koblingen havnet feil`);
    }
    writeFileSync(path, text);
  }
  console.log(`\nSkrev ${links.length} koblinger på ${byPerson.size} personfiler.`);
}
