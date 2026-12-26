import { hash } from "./hash";

/**
 * Dagens quiz: valget av spørsmål og resultatlinjen. Ren logikk uten
 * arkivet, så den kan brukes både i bygget og i nettleseren.
 *
 * Spørsmålene lages i `quiz-questions.ts`.
 */

export type QuizKind =
  | "opponent" | "topscorer" | "position" | "hattrick" | "debut" | "score" | "club" | "attendance" | "appearances";

export interface QuizQuestion {
  /** Fast for samme spørsmål, så rekkefølgen ikke avhenger av når arkivet ble bygget. */
  id: string;
  kind: QuizKind;
  question: string;
  options: string[];
  /** Plassen til det riktige svaret i `options`. */
  answer: number;
  /** Det arkivet sier, vist etter at noen har svart. */
  fact: string;
  /** Siden svaret kan etterprøves på. */
  href: string;
  link: string;
}

export interface QuizDay {
  date: string;
  questions: QuizQuestion[];
}

export const QUESTIONS_PER_DAY = 5;

/** Første dag med quiz. Tellingen starter her, så ingen spørsmål kommer to ganger før bunken er tom. */
export const QUIZ_START = "2026-12-27";

/**
 * Rekkefølgen typene kommer i. Fem på rad blir én dag, så naboene her skal
 * være ulike. Med ni typer og fem spørsmål er det aldri to like på en dag.
 */
export const KIND_ORDER: readonly QuizKind[] = [
  "opponent", "topscorer", "position", "hattrick", "debut", "score", "club", "attendance", "appearances",
];

/** Stokker lista likt for samme `seed`. */
export function shuffled<T>(items: readonly T[], seed: string, key: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, order: hash(`${seed}:${key(item)}`), key: key(item) }))
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))
    .map(({ item }) => item);
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Rest som aldri er negativ, for datoer før `QUIZ_START`. */
const wrap = (value: number, size: number) => ((value % size) + size) % size;

/**
 * Dagens fem spørsmål.
 *
 * Typene går på omgang, og hver type tar neste spørsmål fra sin egen stokkede
 * bunke. Trekning med tilfeldige tall ville gitt gjentakelser etter noen uker.
 * Her må hele bunken være brukt først.
 */
export function pickQuiz(pools: ReadonlyMap<QuizKind, readonly QuizQuestion[]>, date: string): QuizQuestion[] {
  const kinds = KIND_ORDER.filter((kind) => (pools.get(kind)?.length ?? 0) > 0);
  if (kinds.length === 0) return [];
  const count = Math.min(QUESTIONS_PER_DAY, kinds.length);
  const day = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${QUIZ_START}T00:00:00Z`)) / 86_400_000);
  return Array.from({ length: count }, (_, i) => {
    const slot = day * count + i;
    const pool = pools.get(kinds[wrap(slot, kinds.length)]!)!;
    return pool[wrap(Math.floor(slot / kinds.length), pool.length)]!;
  });
}

/** «4 av 5 på dagens AaFK-quiz 🟩🟩🟥🟩🟩» */
export function quizShareText(results: readonly boolean[]): string {
  const right = results.filter(Boolean).length;
  return `${right} av ${results.length} på dagens AaFK-quiz ${results.map((ok) => (ok ? "🟩" : "🟥")).join("")}`;
}

/** Svarene på dagens quiz, slik de ligger i nettleseren. */
export interface QuizProgress {
  date: string;
  /** Spørsmålene svarene gjelder. Et nytt bygg kan bytte dem midt på dagen. */
  ids: string[];
  picks: (number | null)[];
}

/** Leser det som er lagret, og gir null for alt som ikke gjelder akkurat denne quizen. */
export function parseProgress(raw: string | null, day: QuizDay): (number | null)[] | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { date, ids, picks } = value as Partial<QuizProgress>;
  if (date !== day.date || !Array.isArray(ids) || !Array.isArray(picks)) return null;
  if (ids.join() !== day.questions.map((q) => q.id).join() || picks.length !== ids.length) return null;
  const valid = picks.every((pick, i) => pick === null || (Number.isInteger(pick) && pick >= 0 && pick < day.questions[i]!.options.length));
  return valid ? picks : null;
}
