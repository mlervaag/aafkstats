import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { all, open } from "@aafkstats/db";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import { archivePathExists } from "../lib/archive-link";
import { playedSeasonSpan, totals } from "../lib/player-career";
import { addDays, KIND_ORDER, parseProgress, pickQuiz, QUIZ_START, quizShareText, type QuizDay, type QuizKind, type QuizQuestion } from "../lib/quiz";
import { loadQuizDays, loadQuizPools } from "../lib/quiz-questions";

const previousDbPath = process.env.AAFK_DB_PATH;
let pools: ReadonlyMap<QuizKind, readonly QuizQuestion[]>;

beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-quiz-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
  pools = loadQuizPools();
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

const right = (q: QuizQuestion) => q.options[q.answer]!;
const target = (q: QuizQuestion) => q.id.slice(q.id.indexOf(":") + 1);
const query = <T>(sql: string, ...values: (string | number)[]): T[] => {
  const db = open();
  try { return all<T>(db, sql, ...values); } finally { db.close(); }
};

describe("spørsmålene mot hele arkivet", () => {
  it("har nok spørsmål av hver type til flere uker uten gjentakelser", () => {
    for (const kind of KIND_ORDER) expect(pools.get(kind)!.length, kind).toBeGreaterThanOrEqual(25);
  });

  it("har fire ulike svar, og lenker til en side som finnes", () => {
    const db = open();
    try {
      for (const q of [...pools.values()].flat()) {
        expect(new Set(q.options).size, q.id).toBe(4);
        expect(right(q), q.id).toBeTruthy();
        expect(archivePathExists(db, q.href, resolve(import.meta.dirname, "../app")), q.href).toBe(true);
      }
    } finally { db.close(); }
  });

  it("har samme toppscorer som lista over målscorere", () => {
    for (const q of pools.get("topscorer")!) {
      const [top, second] = query<{ name: string; league_goals: number }>(
        "SELECT p.name, sum(g.league_goals) AS league_goals FROM goalscorers g JOIN core_people p ON p.id = g.person_id WHERE g.season = ? GROUP BY g.person_id ORDER BY 2 DESC LIMIT 2",
        Number(target(q)),
      );
      expect(right(q), q.id).toBe(top!.name);
      expect(top!.league_goals, q.id).toBeGreaterThan(second!.league_goals);
    }
  });

  it("spør bare etter motstandere som passer på ett av svarene", () => {
    for (const q of pools.get("opponent")!) {
      const [m] = query<{ season: number; aafk_score: number; opponent_score: number; opponent: string }>("SELECT * FROM matches WHERE match_id = ?", target(q));
      expect(right(q)).toBe(m!.opponent);
      const same = query<{ opponent: string }>(
        "SELECT opponent FROM matches WHERE season = ? AND aafk_score = ? AND opponent_score = ? AND competition_type <> 'friendly'",
        m!.season, m!.aafk_score, m!.opponent_score,
      ).map((row) => row.opponent);
      expect(q.options.filter((option) => same.includes(option)), q.id).toEqual([right(q)]);
    }
  });

  it("har året og kamptallet fra spillersiden", () => {
    for (const q of pools.get("debut")!.slice(0, 20)) {
      const matches = getPlayerMatches({ personId: target(q) });
      expect(q.fact, q.id).toContain(`${totals(matches).played} kamper`);
      expect(Number(right(q)), q.id).toBe(playedSeasonSpan(matches)!.first);
    }
  });

  it("har kampen med flest tilskuere av alle hjemmekampene i serien", () => {
    for (const q of pools.get("attendance")!) {
      const [top] = query<{ match_id: string }>(
        `SELECT match_id FROM matches WHERE season = ? AND is_home = 1 AND competition_type = 'league' AND stage = 'regular_season'
          ORDER BY attendance DESC LIMIT 1`,
        Number(target(q)),
      );
      expect(q.href, q.id).toBe(`/kamp/${top!.match_id}`);
    }
  });

  it("gir fem ulike typer hver dag, og ingen gjentakelser de første fem ukene", () => {
    const days = loadQuizDays(QUIZ_START, 35);
    const seen = new Set<string>();
    for (const day of days) {
      expect(day.questions, day.date).toHaveLength(5);
      expect(new Set(day.questions.map((q) => q.kind)).size, day.date).toBe(5);
      for (const q of day.questions) {
        expect(seen.has(q.id), `${day.date} ${q.id}`).toBe(false);
        seen.add(q.id);
      }
    }
  });

  it("gir samme quiz uansett hvilken dag siden ble laget", () => {
    const later = addDays(QUIZ_START, 2);
    expect(loadQuizDays(QUIZ_START, 3)[2]).toEqual(loadQuizDays(later, 1)[0]);
  });
});

const q = (kind: QuizKind, n: number): QuizQuestion => ({
  id: `${kind}:${n}`, kind, question: "?", options: ["a", "b", "c", "d"], answer: 1, fact: "", href: "/", link: "",
});

describe("valget av dagens spørsmål", () => {
  it("virker også før første dag og med typer som mangler", () => {
    const few = new Map<QuizKind, QuizQuestion[]>([["score", [q("score", 1)]], ["debut", [q("debut", 1), q("debut", 2)]], ["club", []]]);
    expect(pickQuiz(few, addDays(QUIZ_START, -3)).map((x) => x.kind).sort()).toEqual(["debut", "score"]);
    expect(pickQuiz(new Map(), QUIZ_START)).toEqual([]);
  });
});

describe("svarene i nettleseren", () => {
  const day: QuizDay = { date: "2027-01-01", questions: [q("score", 1), q("debut", 1)] };
  const ids = day.questions.map((x) => x.id);

  it("tar bare imot svar på akkurat denne quizen", () => {
    expect(parseProgress(JSON.stringify({ date: day.date, ids, picks: [1, null] }), day)).toEqual([1, null]);
    expect(parseProgress(JSON.stringify({ date: "2026-12-31", ids, picks: [1, null] }), day)).toBeNull();
    // Et nytt bygg kan ha byttet et spørsmål.
    expect(parseProgress(JSON.stringify({ date: day.date, ids: ["score:1", "debut:2"], picks: [1, 0] }), day)).toBeNull();
  });

  it("tåler ødelagt innhold", () => {
    for (const raw of [null, "", "null", "[]", "{", JSON.stringify({ date: day.date, ids, picks: [9, null] }), JSON.stringify({ date: day.date, ids, picks: ["1", null] })]) {
      expect(parseProgress(raw, day)).toBeNull();
    }
  });

  it("skriver resultatet som én linje", () => {
    expect(quizShareText([true, true, false, true, true])).toBe("4 av 5 på dagens AaFK-quiz 🟩🟩🟥🟩🟩");
  });
});
