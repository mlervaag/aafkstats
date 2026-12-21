import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { all, open, type Db } from "@aafkstats/db";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { CHECK_QUESTIONS, judgeAnswer } from "../lib/chat-check.js";

let dir: string;
let db: Db;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "aafk-chat-check-"));
  const dbPath = join(dir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  db = open(dbPath);
}, 60_000);

afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const facts = (id: string) => {
  const check = CHECK_QUESTIONS.find((entry) => entry.id === id)!;
  return all<{ fasit: string | number }>(db, check.sql!).map((row) => String(row.fasit));
};

describe("de faste spørsmålene til språkmodellen", () => {
  it("har en fasit i arkivet for hvert spørsmål", () => {
    for (const check of CHECK_QUESTIONS) {
      expect(check.sql ?? check.matches, check.id).toBeDefined();
      if (check.sql) expect(facts(check.id).length, check.id).toBeGreaterThan(0);
    }
  });

  it("kjenner alle tre stillingene i cupfinalen 2009", () => {
    expect(facts("cupfinalen-2009")).toEqual(["1–1", "2–2", "5–4"]);
  });

  it("godtar et riktig svar og sier hva som mangler i et galt", () => {
    const check = CHECK_QUESTIONS.find((entry) => entry.id === "cupfinalen-2009")!;
    const good = "Det sto 1–1 etter ordinær tid og 2-2 etter ekstraomganger. AaFK vant 5–4 på straffer.";
    expect(judgeAnswer(check, good, ["1–1", "2–2", "5–4"])).toEqual([]);
    expect(judgeAnswer(check, "Det sto 2–2, og AaFK vant 5–4 på straffer.", ["1–1", "2–2", "5–4"]))
      .toEqual(["mangler «1–1»"]);
  });

  it("finner et tall bare når det står for seg selv", () => {
    const check = CHECK_QUESTIONS.find((entry) => entry.id === "brann-totalt")!;
    expect(judgeAnswer(check, "I 2012 møttes lagene to ganger.", ["12"])).toEqual(["mangler «12»"]);
    expect(judgeAnswer(check, "AaFK har vunnet 12 av dem.", ["12"])).toEqual([]);
  });

  it("sier fra om ord fra datasettet, men ikke om adresser", () => {
    const check = { id: "x", question: "x" };
    expect(judgeAnswer(check, "Dette er en kanonisk kamp.", [])).toEqual(["bruker det interne ordet «kanonisk»"]);
    expect(judgeAnswer(check, "Se [kampen](https://aafkarkivet.no/kamp/probable).", [])).toEqual([]);
  });
});
