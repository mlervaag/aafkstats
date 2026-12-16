import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import { atClub, computeAvailability, coveredMatches, movesInSeason, rotationOf, type SeasonAvailability } from "../src/services/availability.js";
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

describe("coveredMatches", () => {
  const dates = ["2026-03-01", "2026-03-08", "2026-03-15", "2026-03-22", "2026-03-29"];
  it("dekker hullet bakover og framover når kilden ikke sier når det begynte", () => {
    const cells = ["start", "out", "out", "out", "start"] as const;
    expect(coveredMatches({ from_date: "2026-03-14", until_date: null, onset_match_id: null }, dates, [...cells])).toEqual([1, 2, 3]);
  });
  it("går ikke bakover fra kampen skaden skjedde i", () => {
    const cells = ["out", "start", "out", "out", "start"] as const;
    expect(coveredMatches({ from_date: "2026-03-08", until_date: null, onset_match_id: "x" }, dates, [...cells])).toEqual([2, 3]);
  });
  it("holder en karantene til datoene kilden oppgir", () => {
    const cells = ["out", "out", "out", "start", "start"] as const;
    expect(coveredMatches({ from_date: "2026-03-08", until_date: "2026-03-08", onset_match_id: null }, dates, [...cells])).toEqual([1]);
  });
  it("lar ikke et åpent fravær fra i fjor forklare en ny sesong", () => {
    const cells = ["out", "out", "start", "start", "start"] as const;
    expect(coveredMatches({ from_date: "2025-04-21", until_date: null, onset_match_id: "x" }, dates, [...cells])).toEqual([]);
  });
  it("rører aldri kamper spilleren var i troppen", () => {
    const cells = ["start", "bench", "sub", "start", "start"] as const;
    expect(coveredMatches({ from_date: "2026-03-01", until_date: "2026-03-29", onset_match_id: null }, dates, [...cells])).toEqual([]);
  });
});

describe("rotationOf", () => {
  it("teller ikke kamper før spilleren kom til klubben", () => {
    const matches = [{ competitionType: "league" }, { competitionType: "league" }];
    const regulars = Array.from({ length: 10 }, () => ({ cells: ["start", "start"] as ("start" | "away" | "out")[] }));
    const signing = { cells: ["away", "start"] as ("start" | "away" | "out")[] };
    expect(rotationOf([...regulars, signing], matches)).toBe(0);
    const injured = { cells: ["start", "out"] as ("start" | "away" | "out")[] };
    expect(rotationOf([...regulars, injured], matches)).toBe(0.5);
  });
  it("regner bare seriekamper", () => {
    const matches = [{ competitionType: "league" }, { competitionType: "national_cup" }];
    const players = Array.from({ length: 11 }, () => ({ cells: ["start", "bench"] as ("start" | "bench")[] }));
    expect(rotationOf(players, matches)).toBe(0);
  });
});

describe("movesInSeason", () => {
  const dates = ["2026-03-15", "2026-04-01", "2026-08-01", "2026-08-09"];
  const row = (direction: "in" | "out", date: string, kind = "transfer") => ({ person_id: "x", direction, date, kind, club: "Molde" });

  it("plasserer en overgang inn foran kampen samme dag, og en ut foran kampen etter", () => {
    expect(movesInSeason([row("in", "2026-08-01")], dates).map((move) => move.index)).toEqual([2]);
    expect(movesInSeason([row("out", "2026-08-01")], dates).map((move) => move.index)).toEqual([3]);
  });

  it("lar overganger før første og etter siste kamp ligge, og dem uten full dato", () => {
    expect(movesInSeason([row("in", "2026-01-10"), row("out", "2026-12-01"), row("in", "2026")], dates)).toEqual([]);
  });

  it("tar med lån og klubb", () => {
    expect(movesInSeason([row("out", "2026-04-20", "loan")], dates)).toEqual([
      { index: 2, direction: "out", kind: "loan", club: "Molde", date: "2026-04-20" },
    ]);
  });
});
