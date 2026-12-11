import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild } from "@aafkstats/db";
import { person } from "@aafkstats/schema";
import { loadArchive } from "@aafkstats/schema/load";
import { computeRecords, longestCoveredRun, longestRun, sustainedFrom, topWithTies } from "../src/services/records.js";

describe("topWithTies", () => {
  const value = (n: number) => n;

  it("tar med like verdier på siste plass når lista bare vokser litt", () => {
    expect(topWithTies([9, 8, 7, 6, 5, 5, 4], value, 5)).toEqual([9, 8, 7, 6, 5, 5]);
  });

  it("kutter hele gruppen heller enn å velge tilfeldig blant mange like", () => {
    expect(topWithTies([13, 11, 11, 11, 8, 8, 8, 8, 8, 7], value, 5)).toEqual([13, 11, 11, 11]);
  });

  it("fyller aldri på med en dårligere verdi etter en kuttet gruppe", () => {
    expect(topWithTies([10, 8, 8, 8, 8, 8, 8, 7, 7], value, 3)).toEqual([10]);
  });
});

describe("longestRun", () => {
  it("finner den lengste rekka, og den første ved likhet", () => {
    expect(longestRun(["S", "S", "T", "S", "S"], (r) => r === "S")).toEqual({ from: 0, to: 1 });
    expect(longestRun(["T", "S", "U", "S", "T"], (r) => r !== "T")).toEqual({ from: 1, to: 3 });
    expect(longestRun(["T", "T"], (r) => r === "S")).toBeNull();
  });
});

describe("longestCoveredRun", () => {
  it("velger den lengste perioden uten hull", () => {
    expect(longestCoveredRun([1920, 1950, 1951, 1952, 1954, 1955])).toMatchObject({ fromSeason: 1950, toSeason: 1952 });
  });
});

describe("sustainedFrom", () => {
  it("lar ikke én tidlig sesong med god dekning bli starten", () => {
    expect(sustainedFrom([
      { season: 1922, share: 1 },
      { season: 1923, share: 0 },
      { season: 1981, share: 0.4 },
      { season: 1982, share: 0.9 },
      { season: 1983, share: 1 },
    ])).toBe(1982);
  });
});

describe("computeRecords på et bygget arkiv", () => {
  it("holder treningskamper, nøytral bane og etternavn alene utenfor der de ikke hører hjemme", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const league = archive.matches.find((m) => m.id === "1998-05-24-aalesunds-fk-molde-fk")!;
    const friendlyId = "1998-06-01-aalesunds-fk-raufoss-il";
    archive.matches = archive.matches.map((m) =>
      m.id === league.id
        ? {
            ...m,
            lineups: undefined,
            events: [
              { type: "goal" as const, team: "home" as const, player: "Gammel Scorer" },
              { type: "goal" as const, team: "home" as const, player: "Gammel Scorer" },
              { type: "goal" as const, team: "home" as const, player: "Nedregård" },
            ],
          }
        : m,
    );
    archive.matches.push({
      ...league,
      id: friendlyId,
      date: "1998-06-01",
      file: `seasons/1998/matches/${friendlyId}.yaml`,
      competition: { ...league.competition, id: "treningskamp", round: undefined },
      away: { ...league.away, clubId: "raufoss-il", score: 0 },
      home: { ...league.home, score: 20 },
      events: [],
      attendance: 99999,
      neutralVenue: true,
    });
    archive.people = [...archive.people, person.parse({ id: "gammel-scorer", name: "Gammel Scorer" })];

    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-records-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const records = computeRecords(db);
      expect(records.biggestWins.map((m) => m.matchId)).not.toContain(friendlyId);
      expect(records.biggestFriendlyWin?.matchId).toBe(friendlyId);
      expect(records.attendanceHome?.matchId).not.toBe(friendlyId);
      expect(records.attendanceAny?.matchId).toBe(friendlyId);
      expect(records.topScorers.find((p) => p.name === "Gammel Scorer")).toMatchObject({
        value: 2,
        url: "/personer/gammel-scorer",
      });
      expect(records.topScorers.some((p) => p.name === "Nedregård")).toBe(false);
    } finally {
      db.close();
    }
  });
});
