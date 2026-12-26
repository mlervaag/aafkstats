import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { all, open } from "@aafkstats/db";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  exportMyMatches, matchUp, parseMyMatches, serialiseMyMatches, summarise, unpackMatches,
  type MyMatch, type MyMatchesData,
} from "../lib/my-matches.js";
import { loadMyMatchesData } from "../lib/my-matches-data.js";

let data: MyMatchesData;
let matches: MyMatch[];
const CUP_FINAL = "2009-11-08-aalesunds-fk-molde-fk";
const previousDbPath = process.env.AAFK_DB_PATH;
let databaseDir: string;

// Testene i CI kjører før arkivet er bygget, så de lager sitt eget.
beforeAll(async () => {
  databaseDir = mkdtempSync(join(tmpdir(), "aafk-my-matches-"));
  const dbPath = join(databaseDir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
  data = loadMyMatchesData();
  matches = unpackMatches(data);
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
  rmSync(databaseDir, { recursive: true, force: true });
});

describe("kampregisteret til «Mine kamper»", () => {
  it("har hver spilte kamp, og ingen som ikke er spilt", () => {
    const db = open();
    const played = all<{ id: string; match_date: string }>(db, "SELECT id, match_date FROM core_played");
    db.close();
    expect(new Set(matches.map((match) => match.id))).toEqual(new Set(played.map((row) => row.id)));
    // Datoen pakkes ikke for seg, så den må stå i ID-en.
    expect(played.filter((row) => !row.id.startsWith(row.match_date))).toEqual([]);
  });

  it("gir samme seire, mål og spillere som resten av arkivet", () => {
    const db = open();
    const [totals] = all<{ n: number; wins: number; draws: number; losses: number; goals: number }>(
      db,
      `SELECT count(*) AS n, sum(result = 'S') AS wins, sum(result = 'U') AS draws, sum(result = 'T') AS losses,
              sum(aafk_score) AS goals FROM core_played`,
    );
    const [ytterland] = all<{ n: number; goals: number }>(
      db,
      "SELECT sum(played) AS n, sum(goals) AS goals FROM player_matches WHERE person_id = 'erling-ytterland'",
    );
    db.close();
    const summary = summarise(data, matches);
    expect([summary.matches, summary.wins, summary.draws, summary.losses, summary.goalsFor])
      .toEqual([totals!.n, totals!.wins, totals!.draws, totals!.losses, totals!.goals]);
    expect(summary.players.find((player) => player.id === "erling-ytterland")?.count).toBe(ytterland!.n);
    expect(summary.scorers.find((player) => player.id === "erling-ytterland")?.count).toBe(ytterland!.goals);
  });

  it("fører cupfinalen i 2009 som uavgjort og vunnet på straffer", () => {
    const { seen } = matchUp([CUP_FINAL], matches);
    const summary = summarise(data, seen);
    expect(summary).toMatchObject({ matches: 1, draws: 1, wins: 0, penaltyWins: 1, penaltyLosses: 0, goalsFor: 2, goalsAgainst: 2, withLineup: 1 });
    expect(summary.venues).toEqual([expect.objectContaining({ id: "ullevaal", count: 1, isHome: false })]);
    expect(summary.scorers.map((scorer) => scorer.name).sort()).toEqual(["Glenn Roberts", "Tor Hogne Aarøy"]);
  });
});

describe("den lagrede lista", () => {
  it("tåler en runde ut i en fil og inn igjen", () => {
    const { seen } = matchUp([CUP_FINAL], matches);
    const file = exportMyMatches(seen, ["1899-01-01-noe-annet"], (match) => `AaFK–${match.opponent}`);
    expect(parseMyMatches(file)).toEqual(["1899-01-01-noe-annet", CUP_FINAL]);
    expect(JSON.parse(file).matches[0]).toEqual({ id: CUP_FINAL, match: "AaFK–Molde FK" });
    expect(parseMyMatches(serialiseMyMatches([CUP_FINAL, CUP_FINAL]))).toEqual([CUP_FINAL]);
  });

  it("hopper over ødelagte linjer og avviser filer som ikke er en liste", () => {
    expect(parseMyMatches(JSON.stringify({ matches: [CUP_FINAL, "<script>", 7, null, { id: "../../x" }] }))).toEqual([CUP_FINAL]);
    expect(parseMyMatches("ikke json")).toBeNull();
    expect(parseMyMatches("[]")).toBeNull();
    expect(parseMyMatches('{"name":"noe annet"}')).toBeNull();
  });

  it("følger en kamp som har fått ny adresse, og beholder den som ikke finnes", () => {
    const result = matchUp(["2009-11-08-molde-aalesund", "1899-01-01-noe-annet"], matches);
    expect(result.seen.map((match) => match.id)).toEqual([CUP_FINAL]);
    expect(result.unknown).toEqual(["1899-01-01-noe-annet"]);
    expect(result.moved).toBe(true);
    expect(matchUp([CUP_FINAL], matches).moved).toBe(false);
  });
});

describe("løftet om at lista blir hos leseren", () => {
  const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");

  // Hendelser sendes med adressen de skjedde på. Et kryss som ble talt på en
  // kampside, ville fortalt hvilken kamp noen har vært på.
  it("teller aldri krysset på kampsiden", () => {
    expect(read("components/my-matches/AttendedButton.tsx")).not.toMatch(/trackEvent|trackOnward|analytics/);
    expect(read("lib/my-matches-store.ts")).not.toMatch(/trackEvent|fetch\(|sendBeacon/);
  });

  it("henter bare registeret som er likt for alle", () => {
    const page = read("components/my-matches/MyMatches.tsx");
    expect(page.match(/fetch\([^)]*/g)).toEqual(['fetch("/mine-kamper/kamper.json", { signal: controller.signal }']);
  });
});
