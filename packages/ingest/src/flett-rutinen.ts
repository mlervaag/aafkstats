import { appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/**
 * Fletter pull requestene rutinen etter kamp åpner, når ingenting i dem trenger et
 * menneske.
 *
 * ## Hvorfor dette ligger i repoet
 *
 * Rutinen kjøres utenfra og åpner en PR hver kveld noe er nytt. Fram til nå måtte en
 * eier trykke på flett, også når PR-en bare førte inn et resultat og en tabell. Det
 * som avgjør om den er trygg, er kontrollene i CI og hvilke filer den endrer. Begge
 * deler står på GitHub, så avgjørelsen tas der.
 *
 * ## Hva som blir stående
 *
 * Alt rutinen ikke gjør til vanlig: kode, klubber, stadion, filer som forsvinner, og en
 * overgang der to skrivemåter er antatt å være samme person. Da får PR-en en kommentar
 * om hvorfor. Et utkast flettes aldri, så den som vil stoppe en PR, gjør den om til det.
 *
 * ## Hvorfor fila ikke importerer noe
 *
 * Jobben har lov til å skrive til main. Den kjøres rett av Node, uten `pnpm install`,
 * så ingen pakke fra npm får tak i den retten.
 */

/** Kontrollene som må være grønne. Navnene er jobbene i `.github/workflows/ci.yml`. */
const REQUIRED_CHECKS = ["test", "innhold"];

const BRANCH = /^claude\/etter-kamp-\d{4}-\d{2}-\d{2}/;

/** Det rutinen skriver etter en vanlig kamp. */
const ROUTINE_FILES = [
  /^data\/seasons\/\d{4}\/matches\/[^/]+\.yaml$/,
  /^data\/standings\/[^/]+\/\d{4}\.yaml$/,
  /^data\/observations\/fotmob\/[^/]+\.yaml$/,
  /^data\/people\/[^/]+\.yaml$/,
  /^apps\/web\/content\/nytt\/[^/]+\.yaml$/,
  /^README\.md$/,
];

const MARKER = "<!-- flett-etter-kamp -->";

export interface RoutinePull {
  number: number;
  draft: boolean;
  author: string;
  baseRef: string;
  headRef: string;
  /** Repoet grenen ligger i. `null` når kopien den kom fra, er slettet. */
  headRepo: string | null;
  headSha: string;
}

export interface PullFile {
  status: string;
  filename: string;
  previousFilename?: string;
  patch?: string;
}

export interface CheckRun {
  name: string;
  conclusion: string | null;
}

/**
 * Repoet er åpent, så en gren med riktig navn sier ingenting alene: den kan ligge i en
 * fremmed kopi. Grenen må ligge her, og PR-en må være åpnet av eieren.
 */
export function isRoutinePull(pull: RoutinePull, repo: string): boolean {
  return pull.headRepo === repo
    && pull.author === repo.split("/")[0]
    && pull.baseRef === "main"
    && BRANCH.test(pull.headRef);
}

/** Hvorfor PR-en skal bli stående. Tom liste betyr at den kan flettes. */
export function reasonsToHold(
  pull: RoutinePull,
  files: readonly PullFile[],
  checks: readonly CheckRun[],
): string[] {
  const reasons: string[] = [];
  if (pull.draft) reasons.push("PR-en er et utkast.");
  for (const name of REQUIRED_CHECKS) {
    const runs = checks.filter((check) => check.name === name);
    if (runs.length === 0 || runs.some((check) => check.conclusion !== "success")) {
      reasons.push(`Kontrollen «${name}» er ikke grønn.`);
    }
  }

  const added = new Set(files.filter((file) => file.status !== "removed").map((file) => matchKey(file.filename)));
  for (const file of files) {
    const gone = file.status === "removed" ? file.filename : file.previousFilename;
    if (gone !== undefined) {
      const key = matchKey(gone);
      if (key === undefined || !added.has(key)) reasons.push(`Fjerner \`${gone}\`.`);
      if (file.status === "removed") continue;
    }
    if (file.filename.startsWith("data/clubs/")) {
      reasons.push(`Legger til eller endrer en klubb: \`${file.filename}\`.`);
    } else if (file.filename.startsWith("data/venues/")) {
      reasons.push(`Legger til eller endrer et stadion: \`${file.filename}\`.`);
    } else if (!ROUTINE_FILES.some((pattern) => pattern.test(file.filename))) {
      reasons.push(`Endrer filer rutinen vanligvis ikke rører: \`${file.filename}\`.`);
    } else if (file.filename.startsWith("data/people/")) {
      if (file.patch === undefined) reasons.push(`Diffen til \`${file.filename}\` kunne ikke leses.`);
      else if (addsSpelling(file.patch)) {
        reasons.push(`Antar at to skrivemåter er samme person: \`${file.filename}\`.`);
      }
    }
  }
  return reasons;
}

/**
 * Sesongen og lagene i filnavnet, uten datoen. En kamp som flyttes, får ny fil, og da er
 * den gamle fila borte uten at kampen er det.
 */
function matchKey(path: string): string | undefined {
  const match = /^data\/seasons\/(\d{4})\/matches\/\d{4}-\d{2}-\d{2}-(.+)\.yaml$/.exec(path);
  return match === null ? undefined : `${match[1]}/${match[2]}`;
}

/**
 * Om en personfil får en ny skrivemåte i `names`.
 *
 * Det gjør rutinen bare når kamptroppen og overgangslista staver navnet ulikt, og den
 * antar at det er samme mann. Antakelsen står som `IDENTITET:` i loggen, men ikke alltid
 * i teksten på PR-en, så den leses av diffen.
 */
function addsSpelling(patch: string): boolean {
  let inNames = false;
  for (const line of patch.split("\n")) {
    const text = line.slice(1);
    if (/^\S/.test(text)) inNames = /^names:\s*$/.test(text);
    else if (inNames && line.startsWith("+") && /^\s+- /.test(text)) return true;
  }
  return false;
}

type Request = (method: string, path: string, body?: unknown) => Promise<unknown>;

export interface HandleOptions {
  repo: string;
  number: number;
  /** Svarer på hva som ville skjedd, uten å flette eller kommentere. */
  dryRun: boolean;
}

export interface HandleResult {
  outcome: "merged" | "would-merge" | "held" | "ignored";
  reasons: string[];
}

export async function handleRoutinePull(request: Request, options: HandleOptions): Promise<HandleResult> {
  const { repo, number, dryRun } = options;
  const raw = await request("GET", `/repos/${repo}/pulls/${number}`) as ApiPull;
  const pull: RoutinePull = {
    number: raw.number,
    draft: raw.draft,
    author: raw.user.login,
    baseRef: raw.base.ref,
    headRef: raw.head.ref,
    headRepo: raw.head.repo?.full_name ?? null,
    headSha: raw.head.sha,
  };
  if (!isRoutinePull(pull, repo)) return { outcome: "ignored", reasons: [] };

  const files = (await allPages<ApiFile>(request, `/repos/${repo}/pulls/${number}/files`)).map((file) => ({
    status: file.status,
    filename: file.filename,
    previousFilename: file.previous_filename,
    patch: file.patch,
  }));
  const { check_runs: checks } = await request(
    "GET", `/repos/${repo}/commits/${pull.headSha}/check-runs?per_page=100`,
  ) as { check_runs: CheckRun[] };

  const reasons = reasonsToHold(pull, files, checks);
  if (reasons.length > 0) {
    if (!dryRun) await explain(request, options, reasons);
    return { outcome: "held", reasons };
  }
  if (dryRun) return { outcome: "would-merge", reasons };

  // `sha` gjør at GitHub avviser flettingen hvis noen har pushet etter at vi leste PR-en.
  await request("PUT", `/repos/${repo}/pulls/${number}/merge`, { merge_method: "squash", sha: pull.headSha });
  return { outcome: "merged", reasons };
}

/** Én kommentar per PR, rettet når grunnene endrer seg. */
async function explain(request: Request, { repo, number }: HandleOptions, reasons: string[]): Promise<void> {
  const body = [
    MARKER,
    "PR-en er ikke flettet automatisk, for noe i den bør ses på først:",
    "",
    ...reasons.map((reason) => `- ${reason}`),
    "",
    "Ser det riktig ut, kan den flettes som vanlig.",
  ].join("\n");
  const comments = await allPages<{ id: number; body?: string }>(request, `/repos/${repo}/issues/${number}/comments`);
  const mine = comments.find((comment) => comment.body?.startsWith(MARKER));
  if (mine === undefined) await request("POST", `/repos/${repo}/issues/${number}/comments`, { body });
  else if (mine.body !== body) await request("PATCH", `/repos/${repo}/issues/comments/${mine.id}`, { body });
}

async function allPages<T>(request: Request, path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const batch = await request("GET", `${path}?per_page=100&page=${page}`) as T[];
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

interface ApiPull {
  number: number;
  draft: boolean;
  user: { login: string };
  base: { ref: string };
  head: { ref: string; sha: string; repo: { full_name: string } | null };
}

interface ApiFile {
  status: string;
  filename: string;
  previous_filename?: string;
  patch?: string;
}

function github(token: string): Request {
  return async (method, path, body) => {
    const response = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error(`${method} ${path} ga ${response.status}: ${await response.text()}`);
    return response.json();
  };
}

function env(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} mangler`);
  return value;
}

async function main(): Promise<void> {
  const repo = env("GITHUB_REPOSITORY");
  const request = github(env("GITHUB_TOKEN"));
  const dryRun = process.env.DRY_RUN === "true";

  // Fra CI kjenner vi grenen, fra en prøvekjøring nummeret.
  const numbers = process.env.PULL_NUMBER
    ? [Number(process.env.PULL_NUMBER)]
    : (await request(
      "GET", `/repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${repo.split("/")[0]}:${env("HEAD_BRANCH")}`)}`,
    ) as ApiPull[]).map((pull) => pull.number);
  if (numbers.length === 0) console.log("Ingen åpen PR på grenen.");

  for (const number of numbers) {
    const { outcome, reasons } = await handleRoutinePull(request, { repo, number, dryRun });
    const heading = {
      merged: `#${number} er flettet.`,
      "would-merge": `#${number} ville blitt flettet.`,
      held: `#${number} blir stående.`,
      ignored: `#${number} er ikke fra rutinen etter kamp, og røres ikke.`,
    }[outcome];
    const text = [heading, ...reasons.map((reason) => `- ${reason}`)].join("\n");
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
