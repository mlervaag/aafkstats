import { expect, it } from "vitest";
import { otherSpellings } from "@/lib/club-names";

it("viser hver skrivemåte én gang, med store bokstaver", () => {
  expect(otherSpellings(["Sportsklubben Brann", "Brann", "SK Brann", "sportsklubben brann", "brann"], ["Brann", "SK Brann"])).toEqual(["Sportsklubben Brann"]);
  expect(otherSpellings(["K.F.K.", "K. F. K.", "k.f.k.", "k. f. k."], [null, "Kristiansund Fotballklubb"])).toEqual(["K.F.K.", "K. F. K."]);
});
