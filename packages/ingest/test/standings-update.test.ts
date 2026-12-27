import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Archive } from "@aafkstats/schema/load";
import { updateStandings } from "../src/standings-update.js";

const archive = { clubs: [{ id: "aalesunds-fk", name: "Aalesunds FK", names: [], country: "NO", aliases: { fotmob: "8404" } }] } as unknown as Archive;

/** En divisjon med to lag, før eller etter første kamp. */
function league(season: string, played: boolean) {
  const row = (id: string, name: string, points: number) => ({
    id, name, played: played ? 1 : 0, wins: points === 3 ? 1 : 0, draws: 0, losses: played && points === 0 ? 1 : 0,
    scoresStr: played ? (points === 3 ? "2-0" : "0-2") : "0-0", pts: points,
  });
  return {
    details: { name: "Testserien", selectedSeason: season },
    table: [{ data: { table: { all: [row("8404", "Aalesund", played ? 3 : 0), row("2", "Beta", 0)] } } }],
    fixtures: { allMatches: [
      { round: "1", home: { name: "Aalesund" }, away: { name: "Beta" }, status: played ? { finished: true, scoreStr: "2 - 0" } : { finished: false } },
      { round: "2", home: { name: "Beta" }, away: { name: "Aalesund" }, status: { finished: false } },
    ] },
  };
}

describe("updateStandings", () => {
  const original = globalThis.fetch;
  let root: string;
  beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "aafk-tabell-")); });
  afterEach(async () => { globalThis.fetch = original; await rm(root, { recursive: true, force: true }); });

  const run = (season: number, played: boolean) => {
    globalThis.fetch = (async () => new Response(JSON.stringify(league(String(season), played)), { status: 200 })) as typeof fetch;
    return updateStandings({
      root, archive, competitionId: "testserien", season, leagueId: "tabelltest",
      retrievedAt: "2026-12-27", refresh: true, write: true, allowPartial: true,
    });
  };

  it("lagrer ingen tabell før første kamp i divisjonen er spilt", async () => {
    // Rutinen foreslo den samme tomme tabellen hver kveld fra 23. desember 2026,
    // med AaFK på førsteplass fordi A kommer først i alfabetet.
    const result = await run(2091, false);
    expect(result.changed).toBe(false);
    expect(result.written).toBe(false);
    expect(existsSync(join(root, result.relativePath))).toBe(false);
    expect(result.notes.join(" ")).toContain("ikke startet");
  });

  it("lagrer tabellen når den første kampen er spilt", async () => {
    const result = await run(2092, true);
    expect(result.written).toBe(true);
    expect(existsSync(join(root, result.relativePath))).toBe(true);
  });
});
