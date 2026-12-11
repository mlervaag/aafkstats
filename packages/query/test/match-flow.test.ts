import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild } from "@aafkstats/db";
import { loadArchive } from "@aafkstats/schema/load";
import {
  computeMatchFlow,
  periodOf,
  summarizeFlow,
  type FlowGoal,
  type FlowMatchInput,
} from "../src/services/match-flow.js";

let n = 0;
/** En konstruert kamp. Målene skrives som [minutt, side], side 1 er AaFK. */
function match(date: string, goals: [number, 1 | -1][]): FlowMatchInput {
  const aafk = goals.filter(([, s]) => s === 1).length;
  const opp = goals.length - aafk;
  n += 1;
  return {
    match: {
      matchId: `m${n}`,
      date,
      season: Number(date.slice(0, 4)),
      opponent: "Motstander",
      isHome: true,
      aafkScore: aafk,
      opponentScore: opp,
      competition: "Serie",
      url: `/kamp/m${n}`,
      result: aafk > opp ? "S" : aafk < opp ? "T" : "U",
    },
    goals: goals.map(([minute, side]): FlowGoal => ({ minute, stoppage: 0, side })),
  };
}

describe("periodOf", () => {
  it("legger tilleggstid i omgangen den hører til og forlengelse for seg", () => {
    expect(periodOf(1)).toBe("1–15");
    expect(periodOf(15)).toBe("1–15");
    expect(periodOf(16)).toBe("16–30");
    expect(periodOf(45)).toBe("31–45");
    expect(periodOf(46)).toBe("46–60");
    expect(periodOf(90)).toBe("76–90");
    expect(periodOf(91)).toBe("Ekstraomganger");
  });
});

describe("summarizeFlow", () => {
  it("teller hvem som scoret først og hvordan det endte", () => {
    const flow = summarizeFlow(
      [
        match("2020-04-01", [[10, 1], [50, 1]]),
        match("2020-04-08", [[10, 1], [50, -1]]),
        match("2020-04-15", [[10, -1], [50, -1]]),
        match("2020-04-22", []),
      ],
      5,
    );
    expect(flow.played).toBe(5);
    expect(flow.analysed).toBe(4);
    expect(flow.scoredFirst).toEqual({ played: 2, wins: 1, draws: 1, losses: 0 });
    expect(flow.concededFirst).toEqual({ played: 1, wins: 0, draws: 0, losses: 1 });
    expect(flow.goalless).toBe(1);
    expect(flow.drewFromAhead).toBe(1);
  });

  it("finner vendinger og sorterer dem etter underskudd og dato", () => {
    const flow = summarizeFlow(
      [
        match("2001-05-01", [[5, -1], [20, -1], [60, 1], [70, 1], [80, 1]]),
        match("2010-05-01", [[5, -1], [20, -1], [30, -1], [50, 1], [60, 1], [70, 1], [80, 1]]),
        match("2015-05-01", [[5, -1], [20, -1], [60, 1], [70, 1], [80, 1]]),
        match("2016-05-01", [[5, -1], [60, 1], [70, 1]]),
        match("2017-05-01", [[5, 1], [60, -1], [70, -1]]),
        match("2018-05-01", [[5, -1], [60, 1]]),
      ],
      6,
    );
    expect(flow.wonFromBehind).toBe(4);
    expect(flow.drewFromBehind).toBe(1);
    expect(flow.lostFromAhead).toBe(1);
    // Bare seire fra minst to mål under, størst underskudd først, så nyest.
    expect(flow.comebacks.map((c) => [c.match.date, c.deficit])).toEqual([
      ["2010-05-01", 3],
      ["2015-05-01", 2],
      ["2001-05-01", 2],
    ]);
  });

  it("teller sene mål bare når de endret utfallet og ble stående", () => {
    const flow = summarizeFlow(
      [
        // Vinnermål i 88.: telles.
        match("2020-01-01", [[10, 1], [30, -1], [88, 1]]),
        // Utligning i 87., men motstanderen svarte i 90.: telles ikke for AaFK, men for motstanderen.
        match("2020-01-02", [[10, -1], [87, 1], [90, -1]]),
        // Sent mål i en kamp som alt var avgjort: telles ikke.
        match("2020-01-03", [[10, 1], [20, 1], [89, 1]]),
        // Mål i forlengelsen regnes ikke som sene.
        match("2020-01-04", [[10, 1], [30, -1], [105, 1]]),
      ],
      4,
    );
    expect(flow.lateGainers).toBe(1);
    expect(flow.lateLosers).toBe(1);
    expect(flow.periods.at(-1)).toEqual({ label: "Ekstraomganger", for: 1, against: 0 });
  });

  it("dropper raden for forlengelse når ingen mål falt der", () => {
    const flow = summarizeFlow([match("2020-01-01", [[10, 1], [80, -1]])], 1);
    expect(flow.periods.map((p) => p.label)).not.toContain("Ekstraomganger");
    expect(flow.periods.find((p) => p.label === "1–15")).toEqual({ label: "1–15", for: 1, against: 0 });
    expect(flow.periods.find((p) => p.label === "76–90")).toEqual({ label: "76–90", for: 0, against: 1 });
  });
});

describe("computeMatchFlow", () => {
  it("analyserer bare kamper der målrekkefølgen stemmer med resultatet", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-flow-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const flow = computeMatchFlow(db);
      expect(flow.analysed).toBeLessThanOrEqual(flow.played);
      const withGoals = flow.scoredFirst.played + flow.concededFirst.played;
      expect(withGoals + flow.goalless).toBe(flow.analysed);
      const goals = flow.periods.reduce((sum, p) => sum + p.for + p.against, 0);
      const scored = flow.periods.reduce((sum, p) => sum + p.for, 0);
      expect(scored).toBeLessThanOrEqual(goals);
      for (const record of [flow.scoredFirst, flow.concededFirst]) {
        expect(record.wins + record.draws + record.losses).toBe(record.played);
      }
    } finally {
      db.close();
    }
  });
});
