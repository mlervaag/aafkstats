import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { person } from "@aafkstats/schema";
import { loadArchive } from "@aafkstats/schema/load";
import { buildArchive } from "../src/build.js";
import { openForBuild } from "../src/index.js";

/**
 * To personer med samme navn i hver sin epoke.
 *
 * Kampene kobles til personer i byggesteget, per sesong. Før det ble koblingen
 * gjort i SQL på navnenøkkelen alene, og da fikk dagens Sigurd Tafjord kampene
 * fra 1957 og 1962 på sin side. Testen bygger en database der samme navn står i
 * et laguttak i 1998 og i 2024, med én personfil for hver periode.
 */
describe("navnebrødre i byggesteget", () => {
  it("gir hver person bare kampene i sin egen periode", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    const lineup = { starters: ["Navne Bror"], subs: [] };
    const chosen = new Set(["1998-05-24-aalesunds-fk-molde-fk", "2024-04-01-aalesunds-fk-raufoss-il"]);
    archive.matches = archive.matches.map((m) =>
      chosen.has(m.id) ? { ...m, lineups: { ...m.lineups, home: lineup } } : m);
    archive.people = [
      ...archive.people,
      person.parse({ id: "navne-bror-1998", name: "Navne Bror", matchSeasons: { to: 1999 } }),
      person.parse({ id: "navne-bror", name: "Navne Bror", matchSeasons: { from: 2020 } }),
    ];

    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-navnebrodre-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const squad = db.prepare("SELECT season, person_id FROM squad WHERE person_key = 'navne bror' ORDER BY season").all();
      expect(squad).toEqual([
        { season: 1998, person_id: "navne-bror-1998" },
        { season: 2024, person_id: "navne-bror" },
      ]);
      const people = db.prepare(
        "SELECT id, first_season, last_season, appearances FROM people WHERE id LIKE 'navne-bror%' ORDER BY id",
      ).all();
      expect(people).toEqual([
        { id: "navne-bror", first_season: 2024, last_season: 2024, appearances: 1 },
        { id: "navne-bror-1998", first_season: 1998, last_season: 1998, appearances: 1 },
      ]);
    } finally {
      db.close();
    }
  });
});
