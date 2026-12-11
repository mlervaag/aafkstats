/**
 * Rapport over AaFK-målscorere som ikke er koblet til noen personfil.
 *
 * Samme rolle som `new-players` og `duplicates`: den sier fra om det bare et
 * menneske kan avgjøre. Et navn uten personfil teller fortsatt i
 * målscorerstatistikken under sin egen nøkkel, men det får ingen personside, og
 * målene havner ikke på riktig person hvis kilden har stavet navnet annerledes
 * eller bare gir etternavnet.
 *
 * Rett opp ved å legge skrivemåten i `names` på riktig personfil, eller ved å
 * opprette en personfil med en kilde. Et etternavn alene kobles bare når kilden
 * for den enkelte kampen sier hvem det var: «Nedregård» kan være to brødre.
 *
 * `--min 5` viser bare navn med minst fem mål (standard 3). `--alle` viser alle.
 * Sluttkoden er alltid 0.
 */

import { dataDir, loadArchive } from "../load.js";
import { unlinkedScorers } from "../event-people.js";

const DIM = "\x1b[2m";
const YELLOW = "\x1b[33m";
const RESET = "\x1b[0m";

const argv = process.argv.slice(2);
const minIndex = argv.indexOf("--min");
const min = argv.includes("--alle") ? 1 : minIndex === -1 ? 3 : Number(argv[minIndex + 1]);
if (!Number.isInteger(min) || min < 1) throw new Error("--min må være et positivt heltall");

const archive = await loadArchive(dataDir());
const report = unlinkedScorers(archive);
const shown = report.unlinked.filter((scorer) => scorer.goals >= min);
const unlinkedGoals = report.namedGoals - report.linkedGoals;
const pct = (n: number) => `${Math.round((100 * n) / Math.max(report.namedGoals, 1))} %`;

console.log("Målscorere uten personfil\n");
console.log(`  ${report.namedGoals} AaFK-mål med navngitt målscorer`);
console.log(`  ${report.linkedGoals} koblet til en personfil (${pct(report.linkedGoals)})`);
console.log(`  ${unlinkedGoals} uten kobling, fordelt på ${report.unlinked.length} navn`);
console.log(`  ${report.anonymousGoals} mål der kilden ikke oppgir målscorer\n`);

for (const scorer of shown) {
  const years = scorer.firstSeason === scorer.lastSeason ? `${scorer.firstSeason}` : `${scorer.firstSeason}–${scorer.lastSeason}`;
  const flag = scorer.surnameOnly ? ` ${YELLOW}bare etternavn${RESET}` : "";
  console.log(`  ${scorer.goals.toString().padStart(3)}  ${scorer.name} ${DIM}${years}${RESET}${flag}`);
  if (scorer.spellings.length > 1) console.log(`       ${DIM}skrivemåter: ${scorer.spellings.join(", ")}${RESET}`);
  if (scorer.candidates.length > 0) {
    console.log(`       ${DIM}mulige personfiler: ${scorer.candidates.map((c) => `${c.id}`).join(", ")}${RESET}`);
  }
  if (scorer.relatedNames.length > 0) {
    console.log(`       ${DIM}beslektede navn uten fil: ${scorer.relatedNames.join(", ")}${RESET}`);
  }
  console.log(`       ${DIM}første kamp: ${scorer.matchIds[0]}${RESET}`);
}

if (shown.length < report.unlinked.length) {
  console.log(`\n${DIM}${report.unlinked.length - shown.length} navn med færre enn ${min} mål er ikke vist. Bruk --alle.${RESET}`);
}
