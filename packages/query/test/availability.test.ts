import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import { atClub, computeAvailability, type SeasonAvailability } from "../src/services/availability.js";
import { computePlayerIndex } from "../src/services/player-index.js";

const previousDbPath = process.env.AAFK_DB_PATH;
let seasons = new Map<number, SeasonAvailability>();
let index: ReturnType<typeof computePlayerIndex> = [];

beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-availability-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../fixtures/data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
  const db = open();
  try {
    seasons = computeAvailability(db);
    index = computePlayerIndex(db);
  } finally {
    db.close();
  }
});

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

describe("atClub", () => {
  const moves = [
    { person_id: "x", direction: "in" as const, date: "2026-01-12" },
    { person_id: "x", direction: "out" as const, date: "2026-08-28" },
  ];
  it("regner spilleren som borte før han kom og etter at han gikk", () => {
    expect(atClub(moves, "2026-01-01")).toBe(false);
    expect(atClub(moves, "2026-03-15")).toBe(true);
    expect(atClub(moves, "2026-09-19")).toBe(false);
  });
  it("lar kampdagen tilhøre klubben i begge ender", () => {
    expect(atClub(moves, "2026-01-12")).toBe(true);
    expect(atClub(moves, "2026-08-28")).toBe(true);
  });
  it("gjetter ikke på overganger uten full dato", () => {
    expect(atClub([{ person_id: "x", direction: "in", date: "2026" }], "2026-03-15")).toBe(true);
  });
  it("følger et lån ut og tilbake", () => {
    const loan = [
      { person_id: "x", direction: "out" as const, date: "2026-03-30" },
      { person_id: "x", direction: "in" as const, date: "2026-07-01" },
    ];
    expect(atClub(loan, "2026-03-15")).toBe(true);
    expect(atClub(loan, "2026-05-01")).toBe(false);
    expect(atClub(loan, "2026-07-05")).toBe(true);
  });
});

describe("computeAvailability", () => {
  it("har én rute per kamp for hver spiller", () => {
    expect(seasons.size).toBeGreaterThan(0);
    for (const season of seasons.values()) {
      for (const player of season.players) expect(player.cells).toHaveLength(season.matches.length);
    }
  });

  // Stripa og spillersidene skal ikke kunne være uenige om hvem som spilte:
  // samme regel, og ingen spiller kan ha spilt flere tellende kamper i stripa
  // enn i indeksen.
  it("teller ikke flere spilte kamper enn spillerindeksen", () => {
    const played = new Map<string, number>();
    for (const season of seasons.values()) {
      for (const player of season.players) {
        const key = player.personId ? `id:${player.personId}` : `key:${player.personKey}`;
        played.set(key, (played.get(key) ?? 0) + player.played);
      }
    }
    for (const entry of index) {
      const key = entry.personId ? `id:${entry.personId}` : `key:${entry.personKey}`;
      expect(played.get(key) ?? 0).toBeLessThanOrEqual(entry.playedCounting);
    }
  });

  it("regner startspillere og brukte spillere fra rutene", () => {
    for (const season of seasons.values()) {
      expect(season.distinctStarters).toBe(season.players.filter((player) => player.cells.includes("start")).length);
      expect(season.playersUsed).toBeGreaterThanOrEqual(season.distinctStarters);
    }
  });
});
