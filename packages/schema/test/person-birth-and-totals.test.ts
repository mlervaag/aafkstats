import { describe, expect, it } from "vitest";
import { person } from "../src/person.js";

const base = { id: "ola-nordmann", name: "Ola Nordmann" };
const tango = { sourceId: "tango-siden-1914-2013-806b", page: "351", fields: ["reportedTotals"] };

describe("birthDate og birthPlace", () => {
  it("godtas med en kilde som oppgir feltene", () => {
    const parsed = person.safeParse({
      ...base,
      birthDate: "1969-03-14",
      birthPlace: "Ålesund",
      providers: [{ providerId: "wikidata", fields: ["birthDate", "birthPlace"] }],
    });
    expect(parsed.success).toBe(true);
  });

  it("godtar bare året", () => {
    const parsed = person.safeParse({ ...base, birthDate: "1969", sources: [{ sourceId: "x", fields: ["birthDate"] }] });
    expect(parsed.success).toBe(true);
  });

  it("avvises uten kilde", () => {
    expect(person.safeParse({ ...base, birthDate: "1969-03-14" }).success).toBe(false);
  });

  it("avviser andre datoformer", () => {
    const parsed = person.safeParse({ ...base, birthDate: "14.03.1969", sources: [{ sourceId: "x", fields: ["birthDate"] }] });
    expect(parsed.success).toBe(false);
  });
});

describe("reportedTotals", () => {
  it("godtas med kilde", () => {
    const parsed = person.safeParse({
      ...base,
      reportedTotals: [{ metric: "goals", value: 170, scope: "all_matches", from: 1965, to: 2012, sources: [tango] }],
    });
    expect(parsed.success).toBe(true);
  });

  it("avvises uten kilde", () => {
    const parsed = person.safeParse({
      ...base,
      reportedTotals: [{ metric: "goals", value: 170, scope: "all_matches", sources: [] }],
    });
    expect(parsed.success).toBe(false);
  });
});
