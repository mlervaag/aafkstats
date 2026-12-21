/**
 * Stiller det faste settet spørsmål til en kjørende side og dømmer svarene.
 *
 *   pnpm chat:check                              (http://localhost:3000)
 *   pnpm chat:check --url https://aafkarkivet.no
 *   pnpm chat:check --only cupfinalen-2009
 *
 * Fasiten leses fra databasen bygget lokalt. Kjør mot samme commit som siden, ellers
 * kan et riktig svar bli dømt etter et eldre arkiv. Hvert spørsmål koster ett kall
 * hos modelleverandøren.
 */
import { all, open } from "@aafkstats/db";
import { CHECK_QUESTIONS, judgeAnswer } from "../lib/chat-check.js";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const value = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const base = (value("--url") ?? "http://localhost:3000").replace(/\/+$/, "");
const only = value("--only");
const questions = CHECK_QUESTIONS.filter((check) => only === undefined || check.id === only);
if (questions.length === 0) {
  console.error(`Fant ikke spørsmålet «${only}». Gyldige: ${CHECK_QUESTIONS.map((check) => check.id).join(", ")}`);
  process.exit(1);
}

/** Leser strømmen fra /api/chat til den er ferdig, og gir tilbake svarteksten. */
async function ask(question: string, history: unknown): Promise<string> {
  const response = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ question, history }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
  let answer = "";
  for (const frame of (await response.text()).split("\n\n")) {
    const event = /^event: (.+)$/m.exec(frame)?.[1]?.trim();
    const data = /^data: (.+)$/m.exec(frame)?.[1];
    if (!event || !data) continue;
    const parsed = JSON.parse(data) as { text?: string; message?: string };
    if (event === "text") answer += parsed.text ?? "";
    if (event === "error") throw new Error(parsed.message ?? "Ukjent feil i svaret");
  }
  return answer;
}

const db = open();
let failed = 0;
for (const check of questions) {
  const expected = check.sql ? all<{ fasit: string | number }>(db, check.sql).map((row) => String(row.fasit)) : [];
  const started = Date.now();
  let problems: string[];
  let answer = "";
  try {
    answer = await ask(check.question, check.history ?? []);
    problems = judgeAnswer(check, answer, expected);
  } catch (error) {
    problems = [error instanceof Error ? error.message : String(error)];
  }
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`${problems.length === 0 ? "✓" : "✗"} ${check.id} (${seconds} s)`);
  if (problems.length > 0) {
    failed += 1;
    for (const problem of problems) console.log(`    ${problem}`);
    if (answer !== "") console.log(`    Svaret: ${answer.replace(/\s+/g, " ").slice(0, 600)}`);
  }
}
db.close();
console.log(`\n${questions.length - failed} av ${questions.length} svar holdt.`);
process.exit(failed === 0 ? 0 : 1);
