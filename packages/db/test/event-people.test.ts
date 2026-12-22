import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { person } from "@aafkstats/schema";
import { loadArchive } from "@aafkstats/schema/load";
import { buildArchive } from "../src/build.js";
import { openForBuild } from "../src/index.js";

/**
 * Målscorere uten lagoppstilling.
 *
 * Før 1980 står målscorerne i referatene, men oppstillingen mangler nesten
 * alltid. Statistikken ble bygget fra oppstillingene, så målene telte ikke på
 * personen. Testen gir to kamper målscorere og ingen oppstilling, og sjekker at
 * målene havner på riktig person i match_events, goalscorers og people, at
 * navnebrødre skilles på sesong, og at motstanderens målscorer ikke kobles.
 */
describe("hendelser kobles til personer i byggesteget", () => {
  it("teller mål på personen også uten lagoppstilling", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const homeId = "1998-05-24-aalesunds-fk-molde-fk";
    const laterId = "2024-04-01-aalesunds-fk-raufoss-il";
    archive.matches = archive.matches.map((m) => {
      if (m.id === homeId) {
        return {
          ...m,
          lineups: undefined,
          events: [
            { type: "goal" as const, team: "home" as const, player: "Gammel Scorer" },
            { type: "penalty_goal" as const, team: "home" as const, player: "Navne Bror" },
            { type: "goal" as const, team: "away" as const, player: "Gammel Scorer" },
            { type: "own_goal" as const, team: "away" as const, player: "Uheldig Back" },
          ],
        };
      }
      if (m.id === laterId) {
        return { ...m, events: [{ type: "goal" as const, team: "home" as const, player: "Navne Bror", minute: 12 }] };
      }
      return m;
    });
    archive.people = [
      ...archive.people,
      person.parse({ id: "gammel-scorer", name: "Gammel Scorer" }),
      person.parse({ id: "navne-bror-1998", name: "Navne Bror", matchSeasons: { to: 1999 } }),
      person.parse({ id: "navne-bror", name: "Navne Bror", matchSeasons: { from: 2020 } }),
    ];

    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-event-people-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const events = db.prepare(
        "SELECT event_index, team, player, person_id FROM match_events WHERE match_id = ? ORDER BY event_index",
      ).all(homeId);
      expect(events).toEqual([
        { event_index: 0, team: "aafk", player: "Gammel Scorer", person_id: "gammel-scorer" },
        { event_index: 1, team: "aafk", player: "Navne Bror", person_id: "navne-bror-1998" },
        // Motstanderens spiller med samme navn kobles ikke.
        { event_index: 2, team: "opponent", player: "Gammel Scorer", person_id: null },
        // Selvmålet er ført på motstanderen og ble laget av en av våre, men ingen fil dekker navnet.
        { event_index: 3, team: "opponent", player: "Uheldig Back", person_id: null },
      ]);
      const ownGoal = db.prepare(
        "SELECT person_key FROM match_events WHERE match_id = ? AND event_index = 3",
      ).get(homeId);
      expect(ownGoal).toEqual({ person_key: "uheldig back" });

      const scorers = db.prepare(
        "SELECT season, person_id, goals, penalty_goals FROM goalscorers WHERE person_key IN ('gammel scorer', 'navne bror') ORDER BY season, person_id",
      ).all();
      expect(scorers).toEqual([
        { season: 1998, person_id: "gammel-scorer", goals: 1, penalty_goals: 0 },
        { season: 1998, person_id: "navne-bror-1998", goals: 1, penalty_goals: 1 },
        { season: 2024, person_id: "navne-bror", goals: 1, penalty_goals: 0 },
      ]);

      const people = db.prepare(
        "SELECT id, appearances, goals FROM people WHERE id IN ('gammel-scorer', 'navne-bror', 'navne-bror-1998') ORDER BY id",
      ).all();
      expect(people).toEqual([
        { id: "gammel-scorer", appearances: 0, goals: 1 },
        { id: "navne-bror", appearances: expect.any(Number), goals: 1 },
        { id: "navne-bror-1998", appearances: 0, goals: 1 },
      ]);
    } finally {
      db.close();
    }
  });

  it("lar en plassholder være et mål uten kjent scorer", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const homeId = "1998-05-24-aalesunds-fk-molde-fk";
    archive.matches = archive.matches.map((m) => m.id === homeId
      ? { ...m, lineups: undefined, events: [{ type: "goal" as const, team: "home" as const, player: "<TBD>", minute: 58 }] }
      : m);
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-placeholder-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      expect(db.prepare("SELECT player, minute, person_key FROM match_events WHERE match_id = ?").all(homeId))
        .toEqual([{ player: null, minute: 58, person_key: null }]);
      expect(db.prepare("SELECT count(*) AS n FROM goalscorers WHERE person_key = 'tbd'").get()).toEqual({ n: 0 });
    } finally {
      db.close();
    }
  });
});
