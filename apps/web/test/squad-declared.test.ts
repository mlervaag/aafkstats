import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { loadSquad } from "../lib/archive.js";
import { getDeclaredSquads, withDeclared } from "../lib/declared-squads.js";

const previousDbPath = process.env.AAFK_DB_PATH;
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-squad-declared-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 30_000);
afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

describe("stallen med kildenes stallister", () => {
  it("viser hver spiller én gang og tar med dem som bare står på lista", () => {
    for (const season of [2003, 2005, 2007, 2011]) {
      const squad = loadSquad(season);
      const rows = withDeclared(squad, getDeclaredSquads(season));
      const keys = rows.map((row) => row.personId ?? row.personKey);
      expect(new Set(keys).size).toBe(keys.length);
      expect(rows.filter((row) => !row.listedOnly)).toHaveLength(squad.length);
    }
    const rows2007 = withDeclared(loadSquad(2007), getDeclaredSquads(2007));
    expect(rows2007.filter((row) => row.listedOnly).map((row) => row.personId).sort())
      .toEqual(["dede-anderson", "peter-werni", "roar-husby"]);
  });

  it("bruker sesongens posisjon og merknad fra lista", () => {
    const rows = withDeclared(loadSquad(2005), getDeclaredSquads(2005));
    expect(rows.find((row) => row.personId === "oddbjorn-lie")?.position).toBe("midtbane");
    expect(rows.find((row) => row.personId === "rune-johansen")?.note).toBe("Forlot klubben i løpet av sesongen.");
    expect(rows.find((row) => row.name === "Job Braaten")).toMatchObject({ listedOnly: true, url: null, number: 23 });
  });
});
