import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { all, open } from "@aafkstats/db";
import { computeAgainstAafk, type AgainstAafk } from "../src/services/against-aafk.js";

let against: Map<string, AgainstAafk>;
let spells: { person_id: string; club_id: string; from_season: number; to_season: number }[];
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-against-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  const db = open(dbPath);
  try {
    against = computeAgainstAafk(db);
    spells = all(db, "SELECT person_id, club_id, from_season, to_season FROM core_opponent_spells");
  } finally {
    db.close();
  }
}, 60_000);

describe("kamper mot AaFK", () => {
  it("kobler bare kamper innenfor en kildeført periode i klubben", () => {
    expect(against.size).toBeGreaterThan(50);
    for (const [person, entry] of against) {
      for (const m of entry.matches) {
        const covered = spells.some((s) => s.person_id === person && s.club_id === m.clubId && s.from_season <= m.season && m.season <= s.to_season);
        expect({ person, match: m.matchId, covered }).toEqual({ person, match: m.matchId, covered: true });
      }
      expect(entry.sources.length).toBeGreaterThan(0);
    }
  });

  it("kobler aldri et navn uten periode, selv om det står hos motstanderen", () => {
    // «Trond Olsen» spilte én kamp for AaFK i 1997, og navnet står 23 ganger hos
    // motstandere, mest Bodø/Glimt. Ingen kilde sier at det er samme mann.
    expect(against.get("trond-olsen")).toBeUndefined();
  });

  it("finner Vebjørn Hoffs kamper for Odd, Rosenborg og Lillestrøm", () => {
    const hoff = against.get("vebjorn-hoff")!;
    expect(hoff.clubs.map((c) => [c.clubName, c.matches])).toEqual([["Odd", 3], ["Rosenborg", 1], ["Lillestrøm", 4]]);
  });
});
