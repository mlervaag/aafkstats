import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { fold } from "../lib/fold.js";
import { opponentTerms, parseSearchQuery, searchArchive } from "../lib/search.js";
import { looksLikeQuestion } from "../lib/search-question.js";

const previousDbPath = process.env.AAFK_DB_PATH;
let fixtureDbPath: string;
let fullDbPath: string;

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "aafk-search-"));
  fixtureDbPath = join(dir, "fixture.sqlite");
  fullDbPath = join(dir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../fixtures/data"), fixtureDbPath);
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), fullDbPath);
  process.env.AAFK_DB_PATH = fixtureDbPath;
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

const matches = (query: string) => searchArchive(query).results.flatMap((hit) => hit.match ?? []);
const people = (query: string) => searchArchive(query).results.filter((hit) => hit.kind === "person");

describe("parseSearchQuery", () => {
  it("skiller år og motstander", () => {
    expect(parseSearchQuery("2013 Tromsø")).toEqual({ years: [2013], terms: ["tromsø"], day: null });
  });

  it("beholder vanlige tall som søkeord", () => {
    expect(parseSearchQuery("tapte 6 mål")).toEqual({ years: [], terms: ["tapte", "6", "mål"], day: null });
  });

  it("dedupliserer år", () => {
    expect(parseSearchQuery("2025 2025 Sogndal").years).toEqual([2025]);
  });

  it("setter tak på hvor mange ledd ett søk blir", () => {
    // Endepunktet er åpent og uten fartsgrense, så uten et tak bestemmer avsenderen
    // hvor mye arbeid ett kall koster.
    expect(parseSearchQuery("a b c d e f g h j k l m n o p").terms.length).toBeLessThanOrEqual(6);
    expect(parseSearchQuery("1990 1991 1992 1993 1994 1995 1996 1997 1998").years.length).toBeLessThanOrEqual(6);
  });

  it.each(["8. november 2009", "8 november 2009", "8.11.2009", "08.11.2009", "8/11/2009", "2009-11-08"])(
    "leser «%s» som en dato", (query) => {
      expect(parseSearchQuery(query)).toEqual({ years: [2009], terms: [], day: { month: 11, day: 8 } });
    });

  it("leser en måned og en dato uten år", () => {
    expect(parseSearchQuery("november 2009")).toEqual({ years: [2009], terms: [], day: { month: 11, day: null } });
    expect(parseSearchQuery("8. november")).toEqual({ years: [], terms: [], day: { month: 11, day: 8 } });
  });

  it("leser en sesong over to år som sluttåret", () => {
    expect(parseSearchQuery("1948/49").years).toEqual([1949]);
    expect(parseSearchQuery("2009-sesongen").years).toEqual([2009]);
  });

  it("fjerner fyllord bare når noe annet står igjen", () => {
    expect(parseSearchQuery("kampen mot Molde i 2009").terms).toEqual(["molde"]);
    expect(parseSearchQuery("kampen").terms).toEqual(["kampen"]);
  });

  it("beholder AaFK når ingenting annet står igjen", () => {
    expect(opponentTerms(parseSearchQuery("aalesund"))).toEqual(["aalesund"]);
    expect(opponentTerms(parseSearchQuery("aafk 2024"))).toEqual([]);
    expect(opponentTerms(parseSearchQuery("molde fk"))).toEqual(["molde", "fk"]);
  });
});

describe("fold", () => {
  it("gir samme form uten norske bokstaver", () => {
    expect(new Set(["Aarøy", "Årøy", "aaroy", "Aaroey"].map(fold)).size).toBe(1);
    expect(fold("Jönsson")).toBe(fold("Jonsson"));
  });
});

describe("looksLikeQuestion", () => {
  it("skiller spørsmål fra navn og oppslag", () => {
    for (const question of ["Hvem var formann i 1961?", "hvor mange mål scoret Aarøy", "Molde 2009?"]) {
      expect(looksLikeQuestion(question), question).toBe(true);
    }
    for (const lookup of ["Molde", "formann 1961", "8. november 2009", "Harald Johansen", "Vard 1985", "var"]) {
      expect(looksLikeQuestion(lookup), lookup).toBe(false);
    }
  });
});

describe("searchArchive på testdata", () => {
  it("finner alle kamper i et år", () => {
    expect(matches("2024")).toHaveLength(7);
  });

  it("kombinerer år og motstander, og setter kampene først", () => {
    const found = matches("2024 Molde");
    expect(found).toHaveLength(3);
    expect(found.every((match) => match.date.startsWith("2024") && match.opponent === "Molde FK")).toBe(true);
    expect(searchArchive("2024 Molde").results[0]?.kind).toBe("match");
  });

  it("overser AaFK selv når motstanderen også er nevnt", () => {
    const expected = matches("2024 Molde").map((match) => match.matchId);
    for (const query of ["aalesund molde 2024", "AaFK – Molde 2024", "Aalesunds FK mot Molde 2024"]) {
      expect(matches(query).map((match) => match.matchId), query).toEqual(expected);
    }
  });

  it("finner personer uten diakritiske tegn", () => {
    expect(people("Jan Jonsson")).toEqual([
      expect.objectContaining({ id: "jan-jonsson", title: "Jan Jönsson", url: "/personer/jan-jonsson" }),
    ]);
  });

  it("finner historiske kilder etter tittel og år", () => {
    expect(searchArchive("medlemsblad 1970").results).toEqual([
      expect.objectContaining({ kind: "source", id: "medlemsblad-1970-1", url: "/kilder/medlemsblad-1970-1" }),
    ]);
  });
});

describe("searchArchive på hele arkivet", () => {
  beforeAll(() => { process.env.AAFK_DB_PATH = fullDbPath; });
  afterAll(() => { process.env.AAFK_DB_PATH = fixtureDbPath; });

  it.each([
    ["Molde", "/motstander/molde-fk"],
    ["aafk brann", "/motstander/sk-brann"],
    ["2009", "/sesong/2009"],
    ["1948/49", "/sesong/1949"],
    ["cupfinalen 2009", "/kamp/2009-11-08-aalesunds-fk-molde-fk"],
    ["8. november 2009", "/kamp/2009-11-08-aalesunds-fk-molde-fk"],
    ["8. november", "/pa-denne-dagen/8-november"],
    ["aaroy", "/personer/tor-hogne-aaroy"],
    ["ytterlnd", "/personer/erling-ytterland"],
    ["mlode", "/motstander/molde-fk"],
    ["kråmyra", "/hjemmebaner#kramyra-stadion"],
    ["rekorder", "/rekorder"],
    ["opprykket 1978", "/historier/opprykket-1978"],
  ])("«%s» gir %s først", (query, url) => {
    expect(searchArchive(query).results[0]?.url).toBe(url);
  });

  it("gir den som hadde vervet det året, og ikke en som hadde det senere", () => {
    const [first] = searchArchive("formann 1961").results;
    expect(first).toMatchObject({ kind: "person", description: "Formann · Hovedstyret" });
    expect(people("formann 1961").every((person) => person.period?.includes("1961"))).toBe(true);
    expect(people("trener 2013")[0]?.title).toBe("Jan Jönsson");
  });

  it("sier fra når treffene bare likner", () => {
    expect(searchArchive("ytterlnd").approximate).toBe(true);
    expect(searchArchive("ytterland").approximate).toBe(false);
  });

  it("gjetter ikke på navn ut fra en hel setning", () => {
    expect(searchArchive("Hvem scoret flest mål i 2009?")).toEqual({ results: [], total: 0, approximate: false });
  });

  it("lar ikke kampene fortrenge resten av lista", () => {
    const found = searchArchive("Molde");
    expect(found.total).toBeGreaterThan(100);
    expect(found.results.filter((hit) => hit.kind === "match").length).toBeLessThanOrEqual(40);
    expect(found.results.some((hit) => hit.kind === "observation")).toBe(true);
  });

  it("viser hver sesong én gang", () => {
    for (const year of ["1924", "2009", "2025"]) {
      expect(searchArchive(year).results.filter((hit) => hit.kind === "season"), year).toHaveLength(1);
    }
  });

  it("bygger registeret raskt nok for det første søket etter en utrulling", () => {
    // `people`-visningen regner kampaktivitet med flere underoppslag per person.
    // Brukt her tok den over fire sekunder på hele arkivet.
    process.env.AAFK_DB_PATH = fixtureDbPath;
    searchArchive("molde");
    process.env.AAFK_DB_PATH = fullDbPath;
    const started = performance.now();
    searchArchive("formann 1961");
    expect(performance.now() - started).toBeLessThan(1_500);
    const again = performance.now();
    for (let i = 0; i < 10; i += 1) searchArchive("ytterlnd");
    expect((performance.now() - again) / 10).toBeLessThan(150);
  });
});
