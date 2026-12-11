import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { person } from "@aafkstats/schema";
import { loadArchive } from "@aafkstats/schema/load";
import { buildArchive, coachSeasons } from "../src/build.js";
import { openForBuild } from "../src/index.js";

/**
 * Treneren i hver kamp, slik byggesteget skriver den.
 *
 * Reglene selv er testet i schema-pakka. Her sjekkes at byggesteget gir dem
 * riktige data: alle spilte kamper får én rad, laguttaket kobles til personfila
 * også når navnet er skrevet på en annen måte, og en oppgitt periode fyller
 * årene uten laguttak.
 */
describe("match_coaches i byggesteget", () => {
  it("gir hver spilte kamp én trener med grunnlag", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../fixtures/data"));
    archive.people = [
      ...archive.people,
      person.parse({ id: "test-trener", name: "Test Trener", coachSpells: [{ fromSeason: 1998, toSeason: 1998 }] }),
    ];
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-trener-")), "archive.sqlite");
    buildArchive(archive, dbPath);
    const db = openForBuild(dbPath);
    try {
      const played = db.prepare("SELECT count(*) AS n FROM core_played").get() as { n: number };
      const rows = db.prepare("SELECT match_id, season, basis, person_id FROM match_coaches").all() as {
        match_id: string; season: number; basis: string; person_id: string | null;
      }[];
      expect(rows).toHaveLength(played.n);

      // Både «Jan Jönsson» og «Jan Joensson» står i laguttakene, og begge er samme fil.
      const registered = rows.filter((r) => r.basis === "registered");
      expect(registered.length).toBeGreaterThan(0);
      expect(new Set(registered.map((r) => r.person_id))).toEqual(new Set(["jan-jonsson"]));

      const from1998 = rows.filter((r) => r.season === 1998);
      expect(from1998.length).toBeGreaterThan(0);
      expect(from1998.every((r) => r.basis === "period" && r.person_id === "test-trener")).toBe(true);

      const spells = db.prepare("SELECT person_id FROM coach_spells").all() as { person_id: string | null }[];
      expect(spells.every((s) => s.person_id === "jan-jonsson")).toBe(true);
    } finally {
      db.close();
    }
  });
});

describe("coachSeasons", () => {
  const m = (date: string, season: number, league = 0) => ({ id: date, date, season, league });

  it("gir en cupkamp i høst–vår-årene seriesesongen den spilles i", () => {
    const matches = [m("1954-08-01", 1955, 1), m("1955-05-30", 1955, 1), m("1954-09-12", 1954)];
    expect(coachSeasons(matches).at(-1)!.season).toBe(1955);
  });

  it("legger sommeren mellom to høst–vår-sesonger til sesongen som starter", () => {
    const matches = [
      m("1954-08-01", 1955, 1), m("1955-05-30", 1955, 1),
      m("1955-08-07", 1956, 1), m("1956-05-27", 1956, 1),
      m("1955-06-26", 1955),
    ];
    expect(coachSeasons(matches).at(-1)!.season).toBe(1956);
  });

  it("lar kvalifisering etter en kalenderårssesong beholde sitt eget år", () => {
    const matches = [
      m("1990-04-22", 1990, 1), m("1990-10-14", 1990, 1),
      m("1991-04-28", 1991, 1), m("1991-10-20", 1991, 1),
      m("1990-11-04", 1990),
    ];
    expect(coachSeasons(matches).at(-1)!.season).toBe(1990);
  });
});
