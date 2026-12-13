import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild } from "@aafkstats/db";
import { loadArchive } from "@aafkstats/schema/load";
import { computeOpponentInsights, currentRunOf, streakResult } from "../src/services/opponent-insights.js";

describe("currentRunOf", () => {
  it("velger det mest presise vilkåret som gir minst tre kamper", () => {
    expect(currentRunOf(["T", "S", "S", "S"])).toEqual({ kind: "wins", length: 3 });
    expect(currentRunOf(["T", "S", "U", "S"])).toEqual({ kind: "unbeaten", length: 3 });
    expect(currentRunOf(["S", "T", "U", "T", "T"])).toEqual({ kind: "winless", length: 4 });
  });

  it("lar en straffeseier avbryte en rekke uten seier, og et straffetap en rekke uten tap", () => {
    // Brann: tap, tap, slått ut av NM på straffer, tap, tap. Ikke fem uten seier.
    expect(currentRunOf(["T", "T", "SP", "T", "T"])).toBeNull();
    expect(currentRunOf(["T", "T", "T", "SP", "T", "T", "T"])).toEqual({ kind: "losses", length: 3 });
    expect(currentRunOf(["S", "TP", "U", "S"])).toBeNull();
    // Den forlenger ingen rekke med seire på rad, men holder en rekke uten tap.
    expect(currentRunOf(["S", "S", "SP", "S"])).toEqual({ kind: "unbeaten", length: 4 });
  });

  it("leser straffeutfallet bare på uavgjorte kamper", () => {
    expect(streakResult("U", "won")).toBe("SP");
    expect(streakResult("U", "lost")).toBe("TP");
    expect(streakResult("U", null)).toBe("U");
    expect(streakResult("S", null)).toBe("S");
  });

  it("sier ingenting om en rekke under tre kamper", () => {
    expect(currentRunOf(["S", "T", "T"])).toBeNull();
    expect(currentRunOf([])).toBeNull();
  });
});

describe("computeOpponentInsights", () => {
  it("teller bare tellende kamper og deler dem på tiår og bane", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-opponent-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const expected = db.prepare(
        `SELECT count(*) AS n FROM matches
          WHERE opponent_club_id = 'molde-fk' AND status IN ('played', 'awarded')
            AND competition_type <> 'friendly' AND result IS NOT NULL`,
      ).get() as { n: number };
      const insights = computeOpponentInsights(db, "molde-fk");
      expect(insights.counted).toBe(expected.n);
      const decadeTotal = insights.byDecade.reduce((n, d) => n + d.played, 0);
      expect(decadeTotal).toBe(expected.n);
      expect(insights.home.played + insights.away.played + insights.neutral.played).toBe(expected.n);
      for (const d of insights.byDecade) expect(d.wins + d.draws + d.losses).toBe(d.played);
    } finally {
      db.close();
    }
  });
});
