import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { loadSeason } from "../lib/archive.js";
import { getNewspaperArticles, isFacsimile, isOnlineArticle } from "../lib/newspaper-articles.js";

const dataDir = resolve(import.meta.dirname, "../../../data");

interface ReportInYaml { matchId: string; publisher: string; title?: string; url?: string; date?: string }

/** Alle eksterne rapporter slik de står i kampfilene. */
function externalReportsInYaml(): ReportInYaml[] {
  const reports: ReportInYaml[] = [];
  const seasonsDir = join(dataDir, "seasons");
  for (const season of readdirSync(seasonsDir)) {
    const matchesDir = join(seasonsDir, season, "matches");
    let files: string[];
    try {
      files = readdirSync(matchesDir).filter((file) => file.endsWith(".yaml"));
    } catch {
      continue;
    }
    for (const file of files) {
      const match = parseArchiveYaml(readFileSync(join(matchesDir, file), "utf8")) as {
        externalReports?: Array<Omit<ReportInYaml, "matchId">>;
      };
      for (const report of match.externalReports ?? []) reports.push({ ...report, matchId: file.replace(/\.yaml$/, "") });
    }
  }
  return reports;
}

/** Teller avissidene (lenker til Nasjonalbiblioteket) slik de står i kampfilene. */
function countNewspaperFacsimilesInYaml(): { articles: number; matches: number } {
  const facsimiles = externalReportsInYaml().filter((report) => isFacsimile(report.url));
  return { articles: facsimiles.length, matches: new Set(facsimiles.map((report) => report.matchId)).size };
}

const previousDbPath = process.env.AAFK_DB_PATH;
let databaseDir: string;

beforeAll(async () => {
  databaseDir = mkdtempSync(join(tmpdir(), "aafk-newspaper-articles-"));
  const dbPath = join(databaseDir, "archive.sqlite");
  await loadValidateAndBuild(dataDir, dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
  rmSync(databaseDir, { recursive: true, force: true });
});

describe("Avisartikler i webarkivet", () => {
  it("lister alle kampkoblede artikler med kamp og faksimile", () => {
    const articles = getNewspaperArticles();
    // Fasiten regnes ut fra YAML-filene, ikke skrives inn for hånd. Testen skal fange at bygget
    // eller spørringen mister en avisside, ikke telle hvor mange sider arkivet har. Hardkodede tall
    // her ga flettekonflikt i hver avis-PR som kom samtidig. Skriv derfor ikke inn tall eller logg
    // over nye artikler her; historikken står i git og i apps/web/content/nytt.
    const expected = countNewspaperFacsimilesInYaml();
    expect(expected.articles).toBeGreaterThan(2000);
    expect(articles).toHaveLength(expected.articles);
    expect(new Set(articles.map((article) => article.matchId)).size).toBe(expected.matches);
    // Lista fanger skrivefeil i avisnavn. Hvorfor hver avis er med, står i PR-ene som la den til.
    // Én avis per linje i alfabetisk rekkefølge, så to PR-er som legger til hver sin avis sjelden
    // treffer samme linje.
    const publishers = [
      "Adresseavisen",
      "Aftenposten",
      "Arbeiderbladet",
      "Asker og Bærums Budstikke",
      "Aura Avis",
      "Avisa Trondheim",
      "Bergens Arbeiderblad",
      "Bergensavisen",
      "Drammens Tidende",
      "Driva",
      "Firda",
      "Fjordabladet",
      "Fjordenes Tidende",
      "Fredriksstad Blad",
      "Fædrelandsvennen",
      "Glåmdalen",
      "Hamar Arbeiderblad",
      "Haugesunds Avis",
      "Indre Akershus Blad",
      "Lindesnes",
      "Moss Avis",
      "Moss Dagblad",
      "Møre",
      "Møre-Nytt",
      "Namdal Arbeiderblad",
      "Nationen",
      "Nordlandsposten",
      "Oppland Arbeiderblad",
      "Ringerikes Blad",
      "Rogalands Avis",
      "Romerikes Blad",
      "Romsdals Budstikke",
      "Romsdalsposten",
      "Sandefjords Blad",
      "Sarpen",
      "Sunnmøre Arbeideravis",
      "Sunnmøringen",
      "Sunnmørsposten",
      "Sykkylvsbladet",
      "Søndmørsposten",
      "Sør-Trøndelag",
      "Tidens Krav",
      "Trønderbladet",
      "Tønsbergs Blad",
      "Varden",
      "VG",
      "Vikebladet",
      "Vikebladet Vestposten",
    ];
    expect(articles.every((article) => publishers.includes(article.publisher))).toBe(true);
    expect(articles.every((article) => article.url?.startsWith("https://www.nb.no/"))).toBe(true);
  });

  /**
   * Avisarkivet plukket ut rapporter der utgiveren het «Sunnmørsposten». Fram til
   * 1920-tallet het avisa Søndmørsposten, så de ni eldste faksimilene i arkivet
   * lå i dataene uten å vises noe sted. Kriteriet er nå lenken til
   * Nasjonalbiblioteket, som også holder databaseoppslag ute.
   */
  it("tar med faksimiler under avisas gamle navn, men ikke databaseoppslag", () => {
    const articles = getNewspaperArticles();
    const gamle = articles.filter((article) => article.publisher === "Søndmørsposten");
    expect(gamle).toHaveLength(24);
    expect(gamle.map((article) => article.matchId)).toContain("1915-06-06-aalesunds-fk-rollon");
    expect(articles.some((article) => article.publisher === "NIFS")).toBe(false);
  });

  it("merker kampene i sesonglista med antall artikler", () => {
    const season = loadSeason(1951)!;
    const aksla = season.matches.find((match) => match.matchId === "1951-04-15-aalesunds-fk-aksla");
    const fremad = season.matches.find((match) => match.matchId === "1951-07-13-aalesunds-fk-fremad");
    expect(aksla?.newspaperArticleCount).toBe(1);
    expect(fremad?.newspaperArticleCount).toBe(1);
    // Etter lesingen av Sunnmørsposten 1948–1954 har hver kamp i 1951 en artikkel. Kampene
    // uten artikkel hentes fra en sesong etter 2009, der avisene ikke er lest.
    expect(loadSeason(2015)!.matches.some((match) => match.newspaperArticleCount === 0)).toBe(true);
  });

  it("teller avisas egne nettsaker på kampen, men ikke i faksimilearkivet", () => {
    const glimt = loadSeason(2026)!.matches.find((match) => match.matchId === "2026-12-05-aalesunds-fk-bodo-glimt");
    expect(glimt?.newspaperArticleCount).toBe(1);
    expect(getNewspaperArticles().some((article) => isOnlineArticle(article.url ?? undefined))).toBe(false);
  });

  /**
   * Lenkene limes inn for hånd, og kvinnelaget og eldre sesonger har sider med
   * nesten samme adresse. En sak om en annen kamp er verre enn ingen lenke.
   */
  it("har lenker til smp.no som hører til én kamp og er datert ved kampen", () => {
    const online = externalReportsInYaml().filter((report) => report.url?.includes("smp.no"));
    expect(online.length).toBeGreaterThan(30);
    expect(online.filter((report) => !isOnlineArticle(report.url) || report.publisher !== "Sunnmørsposten")).toEqual([]);
    expect(new Set(online.map((report) => report.url)).size).toBe(online.length);
    const days = (report: ReportInYaml) =>
      (Date.parse(report.date!) - Date.parse(report.matchId.slice(0, 10))) / 86_400_000;
    expect(online.filter((report) => report.date !== undefined && (days(report) < -1 || days(report) > 3))).toEqual([]);
    expect(online.filter((report) => /fortuna|kvinner/i.test(report.url!))).toEqual([]);
  });
});
