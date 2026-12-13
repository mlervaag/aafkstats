import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild, type Db } from "@aafkstats/db";
import { loadArchive } from "@aafkstats/schema/load";
import { computeReportedGap } from "../src/services/reported-gaps.js";

async function fixtureDb(): Promise<Db> {
  const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-gaps-")), "archive.sqlite");
  buildArchive(archive, dbPath);
  return openForBuild(dbPath);
}

describe("computeReportedGap", () => {
  it("skiller det hullene i kampene kan forklare fra resten", async () => {
    const db = await fixtureDb();
    try {
      // Testdataene har ingen personfiler; den flittigste målscoreren får en id her.
      const top = db.prepare(
        `SELECT person_key FROM core_event_people WHERE field = 'player'
          GROUP BY person_key ORDER BY count(*) DESC LIMIT 1`,
      ).get() as { person_key: string } | undefined;
      expect(top).toBeDefined();
      db.exec("PRAGMA foreign_keys = OFF");
      db.prepare("UPDATE core_event_people SET person_id = 'testspiller' WHERE person_key = ?").run(top!.person_key);
      const base = { personId: "testspiller", metric: "goals" as const, scope: "all_matches" as const, yearFrom: null, yearTo: null };
      const same = computeReportedGap(db, { ...base, value: 10, archiveValue: 10 });
      expect(same.gap).toBe(0);
      expect(same.unexplained).toBe(0);
      expect(same.seasons.length).toBeGreaterThan(0);

      const big = computeReportedGap(db, { ...base, value: 1000, archiveValue: 10 });
      expect(big.gap).toBe(990);
      expect(big.unexplained).toBe(990 - big.explainable);
      expect(big.explainable).toBe(big.seasons.reduce((n, s) => n + s.anonymousGoals, 0));

      const fewer = computeReportedGap(db, { ...base, value: 5, archiveValue: 10 });
      expect(fewer.gap).toBe(-5);
      expect(fewer.unexplained).toBe(0);
    } finally {
      db.close();
    }
  });

  it("gir hele forskjellen som åpen for en person uten kamper", async () => {
    const db = await fixtureDb();
    try {
      const gap = computeReportedGap(db, {
        personId: "finnes-ikke", metric: "appearances", scope: "eliteserien", yearFrom: 2003, yearTo: 2012, value: 7, archiveValue: 0,
      });
      expect(gap).toEqual({ gap: 7, explainable: 0, unexplained: 7, seasons: [], seasonsWithoutFriendlies: [] });
    } finally {
      db.close();
    }
  });
});
