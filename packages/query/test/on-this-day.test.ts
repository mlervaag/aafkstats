import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild } from "@aafkstats/db";
import { loadArchive } from "@aafkstats/schema/load";
import { computeOnThisDay, monthDaysAround, notability } from "../src/services/on-this-day.js";

describe("monthDaysAround", () => {
  it("gir datoen alene uten spredning", () => {
    expect(monthDaysAround("2026-08-22")).toEqual(["08-22"]);
  });

  it("går over månedsskifte og årsskifte", () => {
    expect(monthDaysAround("2026-12-30", 3)).toEqual(["12-27", "12-28", "12-29", "12-30", "12-31", "01-01", "01-02"]);
    expect(monthDaysAround("2026-03-01", 1)).toEqual(["02-28", "03-01", "03-02"]);
    expect(monthDaysAround("2028-03-01", 1)).toEqual(["02-29", "03-01", "03-02"]);
  });
});

describe("notability", () => {
  const base = { aafk_score: 1, opponent_score: 0, stage: null };
  it("setter konkurransekamper foran treningskamper", () => {
    expect(notability({ ...base, competition_type: "league" })).toBeGreaterThan(
      notability({ ...base, competition_type: "friendly", aafk_score: 5 }),
    );
  });

  it("løfter en cupfinale, men ikke en finale i en treningsturnering", () => {
    expect(notability({ ...base, competition_type: "national_cup", stage: "final" })).toBeGreaterThan(
      notability({ ...base, competition_type: "league", aafk_score: 4 }),
    );
    expect(notability({ ...base, competition_type: "friendly", stage: "final" })).toBe(
      notability({ ...base, competition_type: "friendly" }),
    );
  });
});

describe("computeOnThisDay", () => {
  it("finner kampene fra datoen i tidligere år og teller dem", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-day-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const sample = db.prepare(
        `SELECT date FROM matches WHERE status = 'played' AND aafk_score IS NOT NULL ORDER BY date LIMIT 1`,
      ).get() as { date: string };
      const later = `${Number(sample.date.slice(0, 4)) + 10}${sample.date.slice(4)}`;
      const day = computeOnThisDay(db, later);
      expect(day).not.toBeNull();
      expect(day!.scope).toBe("day");
      expect(day!.highlights.some((m) => m.date === sample.date)).toBe(true);
      for (const m of day!.highlights) {
        expect(m.date.slice(5)).toBe(sample.date.slice(5));
        expect(m.date < later).toBe(true);
      }
      const c = day!.counting;
      expect(c.wins + c.draws + c.losses).toBe(c.played);
      expect(c.played).toBeLessThanOrEqual(day!.total);

      // En kamp på selve dagen er ikke historie ennå.
      const same = computeOnThisDay(db, sample.date);
      expect(same?.highlights.some((m) => m.date === sample.date) ?? false).toBe(false);
    } finally {
      db.close();
    }
  });
});
