import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildArchive } from "@aafkstats/db/build";
import { openForBuild, type Db } from "@aafkstats/db";
import { loadArchive } from "@aafkstats/schema/load";
import { computeGoalPartners, computeTeammates } from "../src/services/partners.js";

async function fixtureDb(): Promise<Db> {
  const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-partners-")), "archive.sqlite");
  buildArchive(archive, dbPath);
  return openForBuild(dbPath);
}

describe("computeTeammates", () => {
  it("teller felles kamper der begge spilte, uten spilleren selv", async () => {
    const db = await fixtureDb();
    try {
      const top = db.prepare(
        `SELECT person_id, person_key FROM core_appearances WHERE role = 'start'
          GROUP BY coalesce(person_id, person_key) ORDER BY count(*) DESC LIMIT 1`,
      ).get() as { person_id: string | null; person_key: string } | undefined;
      expect(top).toBeDefined();
      const who = top!.person_id ? { personId: top!.person_id } : { personKey: top!.person_key };
      const { teammates, matchesWithLineup } = computeTeammates(db, who, { includeFriendlies: true });
      expect(matchesWithLineup).toBeGreaterThan(0);
      expect(teammates.length).toBeGreaterThan(0);
      for (const t of teammates) {
        expect(t.starts).toBeLessThanOrEqual(t.matches);
        expect(t.matches).toBeLessThanOrEqual(matchesWithLineup);
        expect(t.firstSeason).toBeLessThanOrEqual(t.lastSeason);
        if (top!.person_id) expect(t.personId).not.toBe(top!.person_id);
      }
      for (let i = 1; i < teammates.length; i += 1) {
        expect(teammates[i]!.matches).toBeLessThanOrEqual(teammates[i - 1]!.matches);
      }
      const limited = computeTeammates(db, who, { includeFriendlies: true, limit: 2 });
      expect(limited.teammates).toEqual(teammates.slice(0, 2));
      expect(limited.matchesWithLineup).toBe(matchesWithLineup);
    } finally {
      db.close();
    }
  });

  it("gir tomt svar for en ukjent spiller", async () => {
    const db = await fixtureDb();
    try {
      expect(computeTeammates(db, { personId: "finnes-ikke" })).toEqual({ teammates: [], matchesWithLineup: 0 });
    } finally {
      db.close();
    }
  });
});

describe("computeGoalPartners", () => {
  it("speiler målgivende: A til B hos A er B fra A hos B", async () => {
    const db = await fixtureDb();
    try {
      const pair = db.prepare(
        `SELECT s.person_id AS sid, s.person_key AS skey, x.person_id AS aid, x.person_key AS akey
           FROM core_event_people s
           JOIN core_event_people x ON x.match_id = s.match_id AND x.event_index = s.event_index AND x.field = 'assist'
          WHERE s.field = 'player' AND s.person_key <> x.person_key
          LIMIT 1`,
      ).get() as { sid: string | null; skey: string; aid: string | null; akey: string } | undefined;
      expect(pair).toBeDefined();
      const identity = (id: string | null, key: string) => (id ? { personId: id } : { personKey: key });
      const options = { includeFriendlies: true };
      const fromScorer = computeGoalPartners(db, identity(pair!.sid, pair!.skey), options);
      const fromAssister = computeGoalPartners(db, identity(pair!.aid, pair!.akey), options);
      expect(fromScorer.goalsWithAssist).toBeGreaterThan(0);
      expect(fromAssister.assists).toBeGreaterThan(0);
      const a = fromScorer.partners.find((p) => p.assistsFrom > 0)!;
      const b = fromAssister.partners.find((p) => p.assistsTo > 0)!;
      expect(a.assistsFrom).toBe(b.assistsTo);
      expect(a.assistsTo).toBe(b.assistsFrom);
      expect(fromScorer.goalsWithAssist).toBeLessThanOrEqual(fromScorer.goals);
    } finally {
      db.close();
    }
  });
});
