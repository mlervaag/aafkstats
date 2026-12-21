import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { loadSeason, loadSeasonCoverage, loadSeasonDetailLevel, loadSeasonYears } from "../lib/archive.js";

const previousDbPath = process.env.AAFK_DB_PATH;
let databaseDir: string;

beforeAll(async () => {
  databaseDir = mkdtempSync(join(tmpdir(), "aafk-season-coverage-"));
  const dbPath = join(databaseDir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
  rmSync(databaseDir, { recursive: true, force: true });
});

describe("hva dekningsmerket kan si", () => {
  /**
   * Merket skrev «5 kjente kamper» for 1955. Sluttabellen i det samme arkivet
   * sier at AaFK spilte fjorten den sesongen, og tallet ligger på sesongraden.
   * Nevneren fantes, den ble bare ikke brukt.
   */
  it("kjenner nevneren for en sesong uten rundetall", () => {
    // 1955 var eksempelet til rundene 1952–1988 ble nummerert etter kamprekkefølgen,
    // og 1949 til de tre siste seriekampene fikk riktig dato. 1948 har fortsatt bare
    // løsrevne kamper, men tabellen sier ti.
    const season = loadSeason(1948)!;
    const league = season.summaries.find((entry) => entry.competitionId === "norgesserien")!;
    expect(league.coverage).toBe("isolated");
    expect(league.played).toBeGreaterThan(0);
    expect(league.played).toBeLessThanOrEqual(10);
    expect(league.expectedMatches).toBe(10);
  });

  /**
   * Seriene 1952–1981, 1984 og 1988 har ingen rundenummer i kildene. De er nummerert
   * etter kamprekkefølgen og merket, og merket skal si hva det hviler på.
   */
  it("sier fra når rundene er nummerert etter kamprekkefølgen", () => {
    const season = loadSeason(1955)!;
    const league = season.summaries.find((entry) => entry.competitionId === "forstedivisjon")!;
    expect(league.coverage).toBe("complete");
    expect(league.coverageEvidence).toBe("derived_rounds_and_standings");
    expect(league.expectedMatches).toBe(14);
  });

  /**
   * «Komplett · N av N seriekamper» skal aldri kunne bli «N av null». En sesong
   * uten kjent omfang klassifiseres som `unverified`, ikke `complete`.
   */
  it("har et kjent omfang bak hver komplette sesong", () => {
    const complete = loadSeasonYears()
      .flatMap((year) => (year.primary ? [year.primary] : []))
      .filter((season) => season.coverage === "complete");
    expect(complete.length).toBeGreaterThan(0);
    for (const season of complete) {
      expect(season.expectedMatches).toBe(season.played);
    }
  });

  /**
   * Det merket ikke måler. 1981 er en komplett kampliste der ingen av de 22
   * seriekampene har lagoppstilling — sesongen er hel og tynn på samme tid,
   * og bare det ene av de to sto på sida. (1982 var eksempelet til laget
   * ble lest i Sunnmøre Arbeideravis.)
   */
  it("finner feltene som mangler på hver eneste kamp i en komplett sesong", () => {
    const detail = loadSeasonDetailLevel(1981, "andredivisjon");
    expect(detail.played).toBe(22);
    expect(detail.missingOnAll).toContain("lineups");
    expect(detail.missingOnAll).not.toContain("referee");
    expect(detail.missingOnAll).not.toContain("attendance");
    expect(detail.missingOnAll).not.toContain("score");
  });

  it("melder ingen mangler på et felt bare noen av kampene savner", () => {
    const detail = loadSeasonDetailLevel(2024, "forstedivisjon");
    expect(detail.played).toBe(30);
    expect(detail.missingOnAll).not.toContain("lineups");
  });
});

describe("hele sesongen, ikke bare serien", () => {
  /**
   * Saken som gjorde at viewet finnes. 2019 hadde hele serien inne og sto som
   * «Komplett», mens cupkvartfinalen mot Viking lå i arkivet som 1–1 uten
   * straffesparkkonkurranse. Viewet meldte året som uferdig til straffene ble
   * ført inn (3–5), og det er tapet på straffer som lukker rekka nå.
   */
  it("lukker cuprekka når uavgjort er avgjort på straffer", () => {
    const coverage = loadSeasonCoverage(2019)!;
    expect(coverage.cupClosed).toBe(true);
    expect(coverage.status).toBe("complete");
    expect(coverage.blocker).toBe("none");

    const league = loadSeason(2019)!.summaries.find((entry) => entry.competitionId === "forstedivisjon")!;
    expect(league.coverage).toBe("complete");
  });

  /**
   * 1955 var lenge eksempelet på en åpen cuprekke, fordi arkivet hadde en NM-seier over Hødd
   * 11. juli. Den kampen var juniorkampen og er slettet, og NM 1955 slutter med tapet mot
   * Langevåg i 2. runde. Ingen avsluttet sesong har en åpen cuprekke lenger, så seieren lages
   * her i testens egen kopi av databasen. Serien er også ufullstendig og meldes først, men
   * cuprekka skal fortsatt stå som åpen.
   */
  it("kaller ikke cuprekka ferdig når siste kamp er en seier", () => {
    const lastCupMatch = "1955-06-18-aalesunds-fk-langevag";
    expect(loadSeasonCoverage(1955)!.cupClosed).toBe(true);
    const db = new DatabaseSync(process.env.AAFK_DB_PATH!);
    try {
      db.prepare("UPDATE core_matches SET result = 'S' WHERE id = ?").run(lastCupMatch);
      const coverage = loadSeasonCoverage(1955)!;
      expect(coverage.cupClosed).toBe(false);
      expect(coverage.status).toBe("partial");
    } finally {
      db.prepare("UPDATE core_matches SET result = 'T' WHERE id = ?").run(lastCupMatch);
      db.close();
    }
  });

  /**
   * 2009 slutter på en cupfinale. En finale avslutter rekka uansett hvordan den
   * gikk — AaFK vant den på straffer, og et krav om tap ville feilaktig meldt
   * året som ufullstendig.
   */
  it("regner en finale som slutten på cuprekka", () => {
    const coverage = loadSeasonCoverage(2009)!;
    expect(coverage.cupClosed).toBe(true);
    expect(coverage.status).toBe("complete");
  });

  // 1954 og senere 1951 fikk seriekamper fra Tidens Krav i 2026, og 1968 fra Sunnmørsposten.
  // 1947 har ni kamper, men ingen sesongfil, så det er ingen serie å måle dem mot.
  it("svarer unknown, ikke partial, for et år uten seriesesong i arkivet", () => {
    const coverage = loadSeasonCoverage(1947)!;
    expect(coverage.status).toBe("unknown");
    expect(coverage.blocker).toBe("no_league_season");
  });

  it("holder sesongen som pågår utenfor", () => {
    const ongoing = loadSeasonYears().filter((year) => year.coverage?.status === "in_progress");
    for (const year of ongoing) expect(year.coverage!.scheduled).toBeGreaterThan(0);
  });

  /**
   * Ingen år kan være komplett uten at hver seriesesong det året er det. Testen
   * går fra året til konkurransene, motsatt vei av regelen i viewet.
   */
  it("krever hel serie bak hvert komplette år", () => {
    const complete = loadSeasonYears().filter((year) => year.coverage?.status === "complete");
    expect(complete.length).toBeGreaterThan(0);
    for (const year of complete) {
      const leagues = loadSeason(year.year)!.summaries.filter(
        (entry) => entry.coverage !== "not_applicable",
      );
      expect(leagues.length).toBeGreaterThan(0);
      for (const league of leagues) expect(league.coverage).toBe("complete");
    }
  });
});
