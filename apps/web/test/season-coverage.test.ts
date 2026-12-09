import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
    const season = loadSeason(1955)!;
    const league = season.summaries.find((entry) => entry.competitionId === "forstedivisjon")!;
    expect(league.coverage).toBe("isolated");
    // Antallet kjente kamper endrer seg når kamper rettes. Poenget er nevneren. Med de fire
    // seriekampene fra Sunnmørsposten har mappa for 1955 alle fjorten.
    expect(league.played).toBeGreaterThan(0);
    expect(league.played).toBeLessThanOrEqual(14);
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
   * Det merket ikke måler. 1982 er en komplett kampliste der ingen av de 22
   * kampene har lagoppstilling eller kampreferat — sesongen er hel og
   * tynn på samme tid, og bare det ene av de to sto på sida.
   */
  it("finner feltene som mangler på hver eneste kamp i en komplett sesong", () => {
    const detail = loadSeasonDetailLevel(1982, "forstedivisjon");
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
   * 1955 er det som står igjen av samme slag: siste NM-kamp i arkivet er en
   * seier, så neste runde mangler. Serien er også ufullstendig og meldes
   * først, men cuprekka skal fortsatt stå som åpen.
   */
  it("kaller ikke cuprekka ferdig når siste kamp er en seier", () => {
    const coverage = loadSeasonCoverage(1955)!;
    expect(coverage.cupClosed).toBe(false);
    expect(coverage.status).toBe("partial");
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

  // 1954 og senere 1951 fikk seriekamper fra Tidens Krav i 2026. 1968 har fortsatt ingen, fordi
  // avisa ikke gir spilledagen for noen av dem (docs/data/TIDENS_KRAV_SESONG_FOR_SESONG.md).
  it("svarer unknown, ikke partial, for et år uten seriesesong i arkivet", () => {
    const coverage = loadSeasonCoverage(1968)!;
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
