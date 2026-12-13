import { describe, expect, it } from "vitest";
import { againstSentence } from "../lib/against-aafk.js";

const club = (clubName: string, matches: number, from: number, to: number) => ({ clubId: clubName.toLowerCase(), clubName, matches, from, to });

describe("setningen om kamper mot AaFK", () => {
  it("nevner klubbene i rekkefølge med årene", () => {
    expect(againstSentence("Vebjørn Hoff", { matches: Array(8).fill(null), sources: [], goals: 0, clubs: [club("Odd", 3, 2020, 2022), club("Rosenborg", 1, 2022, 2022), club("Lillestrøm", 4, 2023, 2025)] } as never))
      .toBe("Vebjørn Hoff har spilt 8 kamper mot AaFK: 3 for Odd (2020–2022), 1 for Rosenborg (2022) og 4 for Lillestrøm (2023–2025).");
  });

  it("tar med mål, og sier det kortere med én klubb", () => {
    expect(againstSentence("Ola", { matches: [null], sources: [], goals: 1, clubs: [club("Brann", 1, 2017, 2017)] } as never))
      .toBe("Ola har spilt 1 kamp mot AaFK for Brann (2017) og scoret 1 mål.");
  });
});
