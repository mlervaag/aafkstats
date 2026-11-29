import { describe, expect, it } from "vitest";
import { personTitle } from "../lib/metadata.js";

/**
 * Tittelen på en personside skal si det arkivet vet, og ikke mer.
 */
describe("tittel på personside", () => {
  it("sier hvor mange kamper personen har for klubben", () => {
    expect(personTitle({ name: "Trond Fredriksen", appearances: 214 })).toBe(
      "Trond Fredriksen – 214 kamper for AaFK",
    );
    expect(personTitle({ name: "Ola Hansen", appearances: 1 })).toBe("Ola Hansen – 1 kamp for AaFK");
  });

  it("nevner verv for dem som ikke har spilt", () => {
    expect(personTitle({ name: "Hans J. Henriksen", appearances: 0, roleCount: 2 })).toBe(
      "Hans J. Henriksen – verv i AaFK",
    );
  });

  it("finner ikke på noe når arkivet bare har navnet", () => {
    expect(personTitle({ name: "Ukjent Person", appearances: 0, roleCount: 0 })).toBe("Ukjent Person");
  });
});
