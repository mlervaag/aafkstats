import { beforeAll, describe, expect, it } from "vitest";
import { sourcePageMap } from "../src/source-pages.js";
import { crossValidate, loadArchive, type Archive } from "../src/load.js";

const reading = { purposes: ["index"], method: "machine_ocr", by: "claude", date: "2026-12-13", outcome: "indexed" };
const page = { page: "12", kinds: ["squad_list"], summary: "Stallen for sesongen.", readings: [reading] };
const valid = { sourceId: "tango-siden-1914-2013-806b", pages: [page] };

let archive: Archive;
beforeAll(async () => { archive = await loadArchive(); }, 30000);

describe("Sideregister", () => {
  it("godtar en kartlagt side", () => {
    expect(sourcePageMap.safeParse(valid).success).toBe(true);
  });

  it("krever minst én lesing per side", () => {
    // En side uten lesing sier ingenting om hvem som så den eller hvordan.
    expect(sourcePageMap.safeParse({ ...valid, pages: [{ ...page, readings: [] }] }).success).toBe(false);
  });

  it("avviser trykt sidetall i page", () => {
    // page er skann-nummeret, som ellers i arkivet; trykt sidetall har sitt eget felt.
    expect(sourcePageMap.safeParse({ ...valid, pages: [{ ...page, page: "s. 12" }] }).success).toBe(false);
  });

  it("avviser en lang avskrift i summary", () => {
    // Løpende tekst fra publikasjonene skal ikke lagres; summary er en kort beskrivelse.
    expect(sourcePageMap.safeParse({ ...valid, pages: [{ ...page, summary: "x".repeat(401) }] }).success).toBe(false);
  });

  it("avviser ukjent kilde og samme side to ganger", () => {
    const copy = structuredClone(archive);
    copy.sourcePages.push({ ...sourcePageMap.parse({ sourceId: "ukjent-kilde", pages: [page, page] }), file: "source-pages/ukjent-kilde.yaml" });
    const messages = crossValidate(copy).map((issue) => issue.message);
    expect(messages.some((message) => message.includes("ukjent historisk kilde"))).toBe(true);
    expect(messages.some((message) => message.includes("står to ganger"))).toBe(true);
  });
});
