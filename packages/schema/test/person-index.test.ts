import { describe, expect, it } from "vitest";
import { person } from "../src/person.js";
import { personIndex } from "../src/person-index.js";

const old = person.parse({ id: "sigurd-tafjord-1957", name: "Sigurd Tafjord", matchSeasons: { to: 1962 } });
const today = person.parse({
  id: "sigurd-tafjord",
  name: "Sigurd Tafjord",
  names: ["Sigurd Grønli Tafjord"],
  matchSeasons: { from: 2016 },
});
const everyone = person.parse({ id: "ola-nordmann", name: "Ola Nordmann", names: ["Ola Normann"] });

describe("personIndex", () => {
  const index = personIndex([old, today, everyone]);

  it("velger navnebroren hvis periode dekker sesongen", () => {
    expect(index.find("Sigurd Tafjord", 1957)?.id).toBe("sigurd-tafjord-1957");
    expect(index.find("Sigurd Tafjord", 2020)?.id).toBe("sigurd-tafjord");
    expect(index.find("Sigurd Grønli Tafjord", 2020)?.id).toBe("sigurd-tafjord");
  });

  it("kobler ikke et navn i en sesong ingen av periodene dekker", () => {
    // Bedre et ukoblet navn enn en kamp på feil person.
    expect(index.find("Sigurd Tafjord", 1990)).toBeUndefined();
    expect(index.find("Sigurd Grønli Tafjord", 1957)).toBeUndefined();
  });

  it("kobler en fil uten periode i alle sesonger, også via skrivemåtene", () => {
    expect(index.find("Ola Nordmann", 1920)?.id).toBe("ola-nordmann");
    expect(index.find("Ola Normann", 2026)?.id).toBe("ola-nordmann");
    expect(index.find("Ukjent Spiller", 2026)).toBeUndefined();
  });

  it("vet hvilke navn som står på en fil, uansett sesong", () => {
    expect(index.declared("Sigurd Tafjord")).toBe(true);
    expect(index.declared("Ukjent Spiller")).toBe(false);
  });
});
