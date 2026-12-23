import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild } from "@aafkstats/db";
import { loadArchive } from "@aafkstats/schema/load";
import { computeSeasonJourney, continuousRun, spellsOf, type JourneySeason } from "../src/services/season-journey.js";

function season(year: number, tier: number, position = 5, competition = `Nivå ${tier}`): JourneySeason {
  return {
    season: year, tier, competition, position, teams: 12,
    promoted: false, relegated: false, inProgress: false, url: `/sesong/${year}`,
  };
}

describe("continuousRun", () => {
  it("går bakover fra nyeste sesong til første hull eller ubrukelige sesong", () => {
    const rows = [1948, 1950, 1951, 1952, 1953].map((s) => ({ season: s, ok: s !== 1951 }));
    expect(continuousRun(rows, (r) => r.ok).map((r) => r.season)).toEqual([1952, 1953]);
    const gap = [1948, 1950, 1951].map((s) => ({ season: s }));
    expect(continuousRun(gap, () => true).map((r) => r.season)).toEqual([1950, 1951]);
  });
});

describe("spellsOf", () => {
  it("deler sesongene i perioder per nivå og sier hvordan hver endte", () => {
    const spells = spellsOf([
      season(2000, 2, 3), season(2001, 2, 1, "1. divisjon"), season(2002, 1, 13),
      season(2003, 2, 2), season(2004, 3, 1), season(2005, 3, 1),
    ]);
    expect(spells.map((s) => [s.from, s.to, s.tier, s.ended, s.bestPosition])).toEqual([
      [2000, 2001, 2, "promoted", 1],
      [2002, 2002, 1, "relegated", 13],
      [2003, 2003, 2, "relegated", 2],
      [2004, 2005, 3, "ongoing", 1],
    ]);
    expect(spells[0]!.competitions).toEqual(["Nivå 2", "1. divisjon"]);
  });

  it("lar siste periode slutte når opp- eller nedrykket er avgjort", () => {
    const last = { ...season(2026, 1, 15), relegated: true, inProgress: true };
    const spells = spellsOf([season(2025, 2, 4), last]);
    expect(spells.at(-1)!.ended).toBe("relegated");
    expect(spellsOf([season(2025, 2, 4), season(2026, 1, 15)]).at(-1)!.ended).toBe("ongoing");
  });
});

describe("computeSeasonJourney", () => {
  it("gir sammenhengende sesonger og fasit som går opp", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-journey-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const journey = computeSeasonJourney(db);
      for (let i = 1; i < journey.seasons.length; i += 1) {
        expect(journey.seasons[i]!.season).toBe(journey.seasons[i - 1]!.season + 1);
      }
      const inSpells = journey.spells.reduce((n, s) => n + s.seasons, 0);
      expect(inSpells).toBe(journey.seasons.length);
      for (const tier of journey.tiers) {
        expect(tier.wins + tier.draws + tier.losses).toBe(tier.played);
        expect(tier.attendanceMatches).toBeLessThanOrEqual(tier.homeMatches);
      }
    } finally {
      db.close();
    }
  });

  it("tar ikke med en sesong som bare har terminliste", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const journeyOf = (name: string) => {
      const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-journey-")), name);
      buildArchive(archive, dbPath);
      const db = openForBuild(dbPath);
      try {
        return computeSeasonJourney(db);
      } finally {
        db.close();
      }
    };
    const before = journeyOf("for.sqlite");
    const last = before.seasons.at(-1)!.season;
    // Terminlista for året etter legges inn. Den nyeste sesongen er der rekka
    // begynner, så en rad uten spilte kamper ville tømt hele grafen.
    const template = archive.matches.find((m) => m.competition.season === last && m.competition.stage === "regular_season")!;
    archive.matches.push({
      ...template,
      id: `${last + 1}-04-04-${template.home.clubId}-${template.away.clubId}`,
      date: `${last + 1}-04-04`,
      status: "scheduled",
      competition: { ...template.competition, season: last + 1, round: 1 },
      home: { clubId: template.home.clubId, score: null, halfTimeScore: null },
      away: { clubId: template.away.clubId, score: null, halfTimeScore: null },
      events: [],
      lineups: undefined,
      report: undefined,
      aliases: {},
    });
    expect(before.seasons.length).toBeGreaterThan(0);
    expect(journeyOf("etter.sqlite").seasons).toEqual(before.seasons);
  });
});
