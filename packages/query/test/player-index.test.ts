import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { all, open } from "@aafkstats/db";
import { computePlayerIndex, rankOf, type PlayerIndexEntry } from "../src/services/player-index.js";
import { getPlayerMatches, playedInMatch } from "../src/services/player-matches.js";

const previousDbPath = process.env.AAFK_DB_PATH;
let index: PlayerIndexEntry[] = [];

beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-player-index-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../fixtures/data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
  const db = open();
  try {
    index = computePlayerIndex(db);
  } finally {
    db.close();
  }
});

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

const COUNTING = new Set(["league", "national_cup", "european", "playoff"]);

describe("computePlayerIndex", () => {
  // player_matches er tabellen spørrefunksjonen teller i. Den skal gi samme
  // tall som spillersidene, ellers svarer chatten noe annet enn sida den lenker til.
  it("teller likt med player_matches-tabellen", () => {
    const db = open();
    try {
      const rows = all<{ who: string; matches: number; played: number; starts: number; subs: number; goals: number; assists: number; played_counting: number }>(
        db,
        `SELECT CASE WHEN person_id IS NOT NULL THEN 'id:' || person_id ELSE 'key:' || person_key END AS who,
                count(*) AS matches, sum(played) AS played,
                sum(role = 'start') AS starts, sum(role = 'sub') AS subs,
                sum(goals) AS goals, sum(assists) AS assists,
                sum(played AND competition_type IN ('league','national_cup','european','playoff')) AS played_counting
           FROM player_matches GROUP BY who`,
      );
      const byWho = new Map(rows.map((row) => [row.who, row]));
      for (const entry of index) {
        const row = byWho.get(entry.personId ? `id:${entry.personId}` : `key:${entry.personKey}`);
        expect({ id: entry.id, row: row && { ...row, who: undefined } }).toEqual({
          id: entry.id,
          row: {
            who: undefined, matches: entry.matches, played: entry.played, starts: entry.starts, subs: entry.subs,
            goals: entry.goals, assists: entry.assists, played_counting: entry.playedCounting,
          },
        });
      }
    } finally {
      db.close();
    }
  });

  it("finner spillere i testarkivet", () => {
    expect(index.length).toBeGreaterThan(0);
    expect(index.some((entry) => entry.personId === null)).toBe(true);
  });

  // Hele poenget med indeksen: registeret og spillersiden skal vise samme tall.
  it("teller likt med spillersiden for hver eneste spiller", () => {
    for (const entry of index) {
      const matches = getPlayerMatches(entry.personId ? { personId: entry.personId } : { personKey: entry.personKey });
      const played = matches.filter(playedInMatch);
      const seasons = [...new Set(played.map((m) => m.season))].sort((a, b) => a - b);
      expect({ id: entry.id, matches: entry.matches }).toEqual({ id: entry.id, matches: matches.length });
      expect({ id: entry.id, played: entry.played }).toEqual({ id: entry.id, played: played.length });
      expect(entry.starts).toBe(matches.filter((m) => m.role === "start").length);
      expect(entry.subs).toBe(matches.filter((m) => m.role === "sub").length);
      expect(entry.goals).toBe(matches.reduce((sum, m) => sum + m.goals.length, 0));
      expect(entry.assists).toBe(matches.reduce((sum, m) => sum + m.assists.length, 0));
      expect(entry.playedCounting).toBe(played.filter((m) => COUNTING.has(m.competitionType ?? "")).length);
      expect(entry.goalsCounting).toBe(
        matches.filter((m) => COUNTING.has(m.competitionType ?? "")).reduce((sum, m) => sum + m.goals.length, 0),
      );
      expect(entry.perSeason.map((s) => s.season)).toEqual(seasons);
      expect(entry.firstSeason).toBe(seasons[0] ?? null);
      expect(entry.lastSeason).toBe(seasons.at(-1) ?? null);
      for (const season of entry.perSeason) {
        expect(season.played).toBe(played.filter((m) => m.season === season.season).length);
      }
    }
  });

  it("står sortert med flest kamper spilt først", () => {
    for (let i = 1; i < index.length; i++) {
      expect(index[i]!.played).toBeLessThanOrEqual(index[i - 1]!.played);
    }
  });
});

describe("rankOf", () => {
  it("deler plass ved like verdier og hopper over null", () => {
    expect(rankOf([10, 8, 8, 3, 0], 8)).toEqual({ rank: 2, shared: 2, of: 4 });
    expect(rankOf([10, 8, 8, 3, 0], 3)).toEqual({ rank: 4, shared: 1, of: 4 });
    expect(rankOf([10, 8, 0], 0)).toBeNull();
  });
});
