import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { person } from "@aafkstats/schema";
import { loadArchive } from "@aafkstats/schema/load";
import { buildArchive } from "../src/build.js";
import { openForBuild } from "../src/index.js";

/**
 * Sparkene i en straffesparkkonkurranse er ikke mål. Testen gir en spiller ett
 * straffemål i ordinær tid og ett scoret spark i konkurransen, og sjekker at
 * bare straffemålet teller i goalscorers og people.goals, mens sparket står i
 * shootout_kicks med personkobling for AaFKs skytter.
 */
describe("straffesparkkonkurranse", () => {
  it("fører sparkene i shootout_kicks og teller dem ikke som mål", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const matchId = "2024-05-02-aalesunds-fk-rosenborg-bk";
    archive.matches = archive.matches.map((m) => {
      if (m.id !== matchId) return m;
      return {
        ...m,
        events: [
          { minute: 60, type: "penalty_goal" as const, team: "home" as const, player: "Straffe Skytter" },
          { minute: 70, type: "goal" as const, team: "away" as const, player: "Motstander En" },
        ],
        penaltyShootout: {
          home: 5,
          away: 4,
          kicks: [
            { team: "away" as const, player: "Motstander En", outcome: "saved" as const },
            { team: "home" as const, player: "Straffe Skytter", outcome: "scored" as const },
            { team: "away" as const, player: "Motstander To", outcome: "scored" as const },
            { team: "home" as const, outcome: "scored" as const },
            { team: "away" as const, outcome: "scored" as const },
            { team: "home" as const, outcome: "scored" as const },
            { team: "away" as const, outcome: "scored" as const },
            { team: "home" as const, outcome: "scored" as const },
            { team: "away" as const, outcome: "scored" as const },
            { team: "home" as const, outcome: "scored" as const, note: "Avgjørende" },
          ],
        },
      };
    });
    archive.people = [...archive.people, person.parse({ id: "straffe-skytter", name: "Straffe Skytter" })];

    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-shootout-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const kicks = db.prepare(
        "SELECT kick_number, team, player, person_id, outcome FROM shootout_kicks WHERE match_id = ? ORDER BY kick_number",
      ).all(matchId) as { kick_number: number; team: string; player: string | null; person_id: string | null; outcome: string }[];
      expect(kicks).toHaveLength(10);
      expect(kicks[0]).toEqual({ kick_number: 1, team: "opponent", player: "Motstander En", person_id: null, outcome: "saved" });
      expect(kicks[1]).toEqual({ kick_number: 2, team: "aafk", player: "Straffe Skytter", person_id: "straffe-skytter", outcome: "scored" });

      const scorer = db.prepare(
        "SELECT sum(goals) AS goals, sum(penalty_goals) AS penalty_goals FROM goalscorers WHERE person_id = 'straffe-skytter'",
      ).get() as { goals: number; penalty_goals: number };
      expect(scorer).toEqual({ goals: 1, penalty_goals: 1 });

      const personRow = db.prepare("SELECT goals FROM people WHERE id = 'straffe-skytter'").get() as { goals: number };
      expect(personRow.goals).toBe(1);

      const events = db.prepare("SELECT count(*) AS n FROM match_events WHERE match_id = ?").get(matchId) as { n: number };
      expect(events.n).toBe(2);
    } finally {
      db.close();
    }
  });
});
