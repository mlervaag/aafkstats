import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { all, open } from "@aafkstats/db";
import type { OpponentInsights } from "@aafkstats/query";
import { computePlayerIndex, type PlayerIndexEntry } from "@aafkstats/query/services/player-index";
import {
  PENDING_GOALS, PENDING_MATCHES, computePendingMilestones, type PendingMilestone, type PendingMilestones,
} from "@aafkstats/query/services/match-insights";
import { lineText } from "../lib/match-insights.js";
import { preMatchRows, preMatchScope, type PreMatchInput } from "../lib/pre-match.js";

const tally = (wins: number, draws: number, losses: number, goalsFor = 0, goalsAgainst = 0) =>
  ({ played: wins + draws + losses, wins, draws, losses, goalsFor, goalsAgainst });
const meeting = (date: string, aafkScore: number, opponentScore: number) => ({
  matchId: `${date}-x`, date, season: Number(date.slice(0, 4)), opponent: "Molde", isHome: true,
  aafkScore, opponentScore, competition: "Eliteserien", url: `/kamp/${date}-x`, shootout: null,
});
const insights = (over: Partial<OpponentInsights> = {}): OpponentInsights => ({
  counted: 10, firstMeeting: null, lastMeeting: null, byDecade: [],
  home: tally(3, 1, 1, 9, 5), away: tally(1, 1, 3, 4, 8), neutral: tally(0, 0, 0),
  biggestWin: meeting("2015-05-16", 4, 0), biggestDefeat: null, longestUnbeaten: null, longestWinless: null,
  currentRun: null, topScorers: [], goalsScored: 13, goalsWithScorer: 13, firstSeason: 1950, ...over,
});
const text = (over: Partial<PreMatchInput> = {}) =>
  Object.fromEntries(
    preMatchRows({ opponent: "Molde", isHome: true, neutralVenue: false, insights: insights(), milestones: [], ...over })
      .map((row) => [row.label, row.lines.map(lineText)]),
  );

describe("før kampen", () => {
  it("summerer oppgjørene og viser siden kampen spilles på", () => {
    const home = text();
    expect(home["Innbyrdes"]).toEqual(["4 seire, 2 uavgjort og 4 tap · mål 13–13"]);
    expect(home["Hjemme"]).toEqual(["3 seire, 1 uavgjort og 1 tap · mål 9–5"]);
    expect(home["Borte"]).toBeUndefined();
    expect(text({ isHome: false })["Borte"]).toEqual(["1 seier, 1 uavgjort og 3 tap · mål 4–8"]);
  });

  it("tier om hjemme og borte på nøytral bane", () => {
    const neutral = text({ neutralVenue: true });
    expect(neutral["Hjemme"]).toBeUndefined();
    expect(neutral["Borte"]).toBeUndefined();
  });

  it("nevner alle som deler toppen på målscorerlista", () => {
    const scorer = (name: string, goals: number) => ({ name, goals, url: null });
    expect(text({ insights: insights({ topScorers: [scorer("A", 4), scorer("B", 4), scorer("C", 1)] }) })["Flest mål"]).toEqual(["A og B, 4 hver mot Molde"]);
    expect(text({ insights: insights({ topScorers: [scorer("A", 4), scorer("C", 1)] }) })["Flest mål"]).toEqual(["A, 4 mot Molde"]);
  });

  it("lar være å snakke om største seier etter ett møte", () => {
    const one = text({ insights: insights({ counted: 1, home: tally(1, 0, 0, 4, 0), away: tally(0, 0, 0) }) });
    expect(Object.keys(one)).toEqual(["Innbyrdes"]);
  });

  it("sier fra når lagene aldri har møttes", () => {
    const none = insights({ counted: 0, home: tally(0, 0, 0), away: tally(0, 0, 0), biggestWin: null });
    expect(text({ insights: none })).toEqual({});
    expect(preMatchScope("Eidsvold Turn", 0)).toContain("ingen tidligere kamp");
  });

  it("sier at straffekampene er regnet som uavgjort, når det finnes noen", () => {
    expect(preMatchScope("Hamarkameratene", 33, true)).toContain("avgjort på straffer står som uavgjort");
    expect(preMatchScope("Hamarkameratene", 33)).not.toContain("straffer");
  });

  it("skriver hvor langt unna milepælen er", () => {
    const pending: PendingMilestone = { kind: "matches", player: { id: "ola-nordmann", name: "Ola Nordmann" }, count: 98, target: 100, exact: true };
    expect(text({ milestones: [pending] })["Milepæler i sikte"]).toEqual(["Ola Nordmann har 98 kamper i serie og cup, 2 unna 100."]);
    expect(text({ milestones: [{ ...pending, kind: "goals", count: 24, target: 25, exact: false }] })["Milepæler i sikte"])
      .toEqual(["Ola Nordmann har 24 registrerte mål i serie og cup, 1 unna 25."]);
  });
});

describe("milepæler i sikte, regnet fra arkivet", () => {
  let pending: PendingMilestones | null;
  let index: Map<string, PlayerIndexEntry>;
  let scheduled: string[];
  let left: Set<string>;
  beforeAll(async () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-pre-match-")), "archive.sqlite");
    await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
    const db = open(dbPath);
    try {
      pending = computePendingMilestones(db);
      index = new Map(computePlayerIndex(db).map((entry) => [entry.id, entry]));
      scheduled = all<{ match_id: string }>(db, "SELECT match_id FROM matches WHERE status = 'scheduled' AND competition_type <> 'friendly' ORDER BY date").map((row) => row.match_id);
      left = new Set(all<{ person_id: string }>(
        db,
        `SELECT person_id FROM core_transfers t WHERE direction = 'out'
           AND NOT EXISTS (SELECT 1 FROM core_transfers n WHERE n.person_id = t.person_id AND n.direction = 'in' AND coalesce(n.date, n.season) >= coalesce(t.date, t.season))`,
      ).map((row) => row.person_id));
    } finally {
      db.close();
    }
  }, 60_000);

  // Arkivet endrer seg etter hver kamp, så prøven gjelder reglene og ikke navnene.
  it("gjelder neste tellende kamp, og ingen andre", () => {
    expect(pending?.matchId).toBe(scheduled[0]);
  });

  it("teller likt med spillersidene, og nevner ingen som har forlatt klubben", () => {
    for (const m of pending?.milestones ?? []) {
      expect(m.target - m.count).toBeGreaterThan(0);
      expect(m.target - m.count).toBeLessThanOrEqual(m.kind === "matches" ? PENDING_MATCHES : PENDING_GOALS);
      if (!m.player.id) continue;
      const player = index.get(m.player.id)!;
      expect(m.count).toBe(m.kind === "matches" ? player.playedCounting : player.goalsCounting);
      expect(left.has(m.player.id), m.player.name).toBe(false);
    }
  });
});
