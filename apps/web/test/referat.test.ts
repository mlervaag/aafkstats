import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkReferat, collectReferat } from "@/lib/referat-collect";
import { parseReferatFile, splitParagraphs } from "@/lib/referat-format";

const repoRoot = resolve(import.meta.dirname, "../../..");
const fixture = resolve(import.meta.dirname, "fixtures/referat");

describe("avisreferat fra det private repoet", () => {
  it("tar bare med publiserte tekster som en annen har kontrollert, under en gyldig tillatelse", () => {
    const { referat, skipped, invalid } = collectReferat(fixture);
    expect(invalid).toEqual([]);
    expect(referat.map((item) => item.id).sort()).toEqual(["publisert-ok", "utdrag"]);
    // utkast, egenkontroll, trukket tillatelse og henvisning
    expect(skipped).toBe(4);
  });

  it("deler teksten i avsnitt og tar med krediteringen fra tillatelsen", () => {
    const { referat } = collectReferat(fixture);
    const full = referat.find((item) => item.id === "publisert-ok")!;
    expect(full.paragraphs).toEqual(["TESTMARKØR-REFERAT-7F3A første avsnitt fortsetter på neste linje.", "Andre avsnitt."]);
    expect(full.credit).toBe("Testavisa, testlisens");
    const excerpt = referat.find((item) => item.id === "utdrag")!;
    expect(excerpt.paragraphs).toEqual([]);
    expect(excerpt.summary).toBe("Et sammendrag skrevet for arkivet.");
  });

  it("den strenge kontrollen finner egenkontroll og ukjente kamper", () => {
    expect(checkReferat(fixture, new Set(["1999-05-01-aalesunds-fk-test"]))).toEqual([
      "referat/1999/egenkontroll.md: kontrollen må gjøres av en annen enn den som skrev av",
    ]);
    expect(checkReferat(fixture, new Set()).filter((error) => error.includes("finnes ikke i arkivet"))).toHaveLength(6);
  });

  it("krever uttrekk av fakta før publisering, med faste ord for vær og bane", () => {
    const meta = (extra: string) =>
      `---\nid: x\npublisher: P\ndate: 1999-06-01\npage: "1"\nurn: URN:NBN:no-nb_digavis_x\nnbUrl: https://www.nb.no/items/x\nheadline: null\nbyline: null\nkind: referat\nmatches: [m]\npermission: p\ndisplay: fulltekst\nstatus: publisert\ntranscription: { by: a, date: 1999-06-01 }\ncheck: { by: b, date: 1999-06-02 }\n${extra}---\ntekst`;
    expect(parseReferatFile(meta("extraction: { date: 1999-06-02, by: a, conditions: { wind: sterk, surface: grus } }\n")).meta.extraction?.fields).toEqual([]);
    expect(() => parseReferatFile(meta("extraction: { date: 1999-06-02, by: a, conditions: { wind: orkan } }\n"))).toThrow();
  });

  it("avviser en fil uten gyldig hode", () => {
    expect(() => parseReferatFile("Bare tekst")).toThrow();
    expect(() => parseReferatFile("---\nid: x\n---\ntekst")).toThrow();
  });

  it("slår sammen linjer innenfor et avsnitt", () => {
    expect(splitParagraphs("a\nb\n\n\nc")).toEqual(["a b", "c"]);
  });
});

/**
 * Teksten er gjengitt for kampsidene, ikke for det åpne datasettet. Den kan bare
 * nå API-et, MCP, nedlastingene eller delingsbildene hvis noen importerer
 * lasteren eller leser fila direkte. Lista under er alle som får lov.
 */
describe("referatteksten holder seg på kampsiden", () => {
  const allowedImporters = ["apps/web/app/kamp/[id]/page.tsx"];
  const allowedFileReaders = ["apps/web/lib/referat.ts", "apps/web/scripts/referat.mts", "apps/web/next.config.mjs"];

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (["node_modules", ".next", ".data", "fixtures"].includes(entry.name)) return [];
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.(ts|tsx|mts|mjs|js)$/.test(entry.name) ? [path] : [];
    });
  }

  const files = [...sourceFiles(join(repoRoot, "apps/web")), ...sourceFiles(join(repoRoot, "packages"))]
    .map((path) => ({ path: relative(repoRoot, path), text: readFileSync(path, "utf8") }))
    .filter((file) => !file.path.startsWith("apps/web/test/"));

  it("bare kampsiden importerer lasteren", () => {
    const importers = files
      .filter((file) => /from\s+["'](?:@\/lib\/referat|(?:\.\.?\/)+(?:lib\/)?referat)["']/.test(file.text))
      .map((file) => file.path);
    expect(importers.sort()).toEqual(allowedImporters);
  });

  it("ingen andre leser referat.json", () => {
    const readers = files.filter((file) => file.text.includes("referat.json")).map((file) => file.path);
    expect(readers.sort()).toEqual(allowedFileReaders.sort());
  });
});

describe("vær og bane fra referatet", () => {
  it("blir en kort setning med arkivets ord", async () => {
    const { describeConditions } = await import("@/components/MatchReferat");
    expect(describeConditions({ precipitation: "kraftig_regn", pitch: "oppbløtt" })).toBe("Kraftig regn, oppbløtt bane");
    expect(describeConditions({ precipitation: "ingen", wind: "svak", note: "pøsregn til en time før kampen" })).toBe("Opphold, svak vind, pøsregn til en time før kampen");
    expect(describeConditions({})).toBeNull();
    expect(describeConditions(null)).toBeNull();
  });
});

describe("spaltebolker i referatet", () => {
  it("deler lange tekster i bolker uten å dele avsnitt", async () => {
    const { splitIntoLegs } = await import("@/components/MatchReferat");
    const words = (n: number) => Array.from({ length: n }, () => "ord").join(" ");
    expect(splitIntoLegs([words(100), words(100), words(100)], 260)).toEqual([[words(100), words(100)], [words(100)]]);
    // Et avsnitt lengre enn en bolk står alene, og en kort tekst blir én bolk.
    expect(splitIntoLegs([words(400), words(10)], 260)).toEqual([[words(400)], [words(10)]]);
    expect(splitIntoLegs([words(50)], 260)).toEqual([[words(50)]]);
    expect(splitIntoLegs([], 260)).toEqual([]);
  });
});
