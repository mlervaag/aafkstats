import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { getMatch, loadCupRun, loadMeetings, loadNames, loadNeighbours, loadShootoutKicks, parseJson } from "../lib/match-detail.js";

const previousDbPath = process.env.AAFK_DB_PATH;

/* Mot `data/`: påstandene gjelder cupfinalen 2009 og de to cuputgavene i 2025. */
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-match-detail-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

const final = "2009-11-08-aalesunds-fk-molde-fk";

describe("det kampsiden leser fra arkivet", () => {
  it("følger cupveien til finalen, runde for runde", () => {
    const run = loadCupRun(getMatch(final)!);
    expect(run).toHaveLength(7);
    expect(run.at(-1)).toMatchObject({ id: final, stage: "final" });
  });

  it("holder vårcupen og høstcupen fra 2025 fra hverandre", () => {
    const spring = loadCupRun(getMatch("2025-06-25-aalesunds-fk-viking")!);
    const autumn = loadCupRun(getMatch("2026-03-18-viking-aalesunds-fk")!);
    expect(spring.every((step) => step.match_date < "2025-08-01")).toBe(true);
    expect(autumn.every((step) => step.match_date > "2025-08-01")).toBe(true);
  });

  it("går videre til neste kamp når cupen er slutt", () => {
    const { previous, next } = loadNeighbours(getMatch(final)!);
    expect(previous!.id).toBe("2009-09-24-aalesunds-fk-odds-ballklubb");
    expect(next!.match_date > "2009-11-08").toBe(true);
  });

  it("teller møtene med Molde og finner naboene i tid", () => {
    const meetings = loadMeetings(getMatch(final)!);
    expect(meetings.total).toBeGreaterThan(50);
    expect(meetings.previous!.match_date < "2009-11-08").toBe(true);
    expect(meetings.next!.match_date > "2009-11-08").toBe(true);
  });

  it("har straffesparkene i finalen i rekkefølge", () => {
    const kicks = loadShootoutKicks(final);
    expect(kicks).toHaveLength(10);
    expect(kicks.map((kick) => kick.kick_number)).toEqual(kicks.map((_, i) => i + 1));
  });

  it("slår opp navn på kilder, og tåler en tom liste", () => {
    expect(loadNames("core_sources", []).size).toBe(0);
    expect(loadNames("core_providers", ["espn", "espn", "finnes-ikke"])).toEqual(new Map([["espn", "ESPN"]]));
  });

  it("gir reserveverdien når et JSON-felt mangler eller er ødelagt", () => {
    expect(parseJson(null, [])).toEqual([]);
    expect(parseJson("{", { a: 1 })).toEqual({ a: 1 });
  });
});
