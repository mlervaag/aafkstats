import { describe, expect, it } from "vitest";
import { attributeCoaches } from "../src/coach-attribution.js";
import type { DeclaredSpell, RegisteredCoach } from "../src/coach-attribution.js";

const match = (id: string, date: string, season = Number(date.slice(0, 4))) => ({ id, date, season });
const coach = (name: string, personId: string | null = name.toLowerCase().replace(/ /g, "-")): RegisteredCoach => ({
  key: name.toLowerCase(),
  personId,
  name,
});
const basisOf = (result: ReturnType<typeof attributeCoaches>) =>
  Object.fromEntries(result.map((r) => [r.matchId, [r.basis, r.personId ?? r.candidates.join("/")]]));

describe("attributeCoaches", () => {
  it("bruker laguttaket først, også når en periode sier noe annet", () => {
    const result = attributeCoaches(
      [match("a", "2015-04-06")],
      new Map([["a", coach("Harald Aabrekk")]]),
      [{ personId: "trond-fredriksen", fromSeason: 2015, toSeason: 2017 }],
    );
    expect(basisOf(result)).toEqual({ a: ["registered", "harald-aabrekk"] });
  });

  it("fyller en kamp uten trener når samme trener står på kampen før og etter", () => {
    const result = attributeCoaches(
      [match("a", "2011-04-01"), match("b", "2011-04-05"), match("c", "2011-04-10")],
      new Map([["a", coach("Kjetil Rekdal")], ["c", coach("Kjetil Rekdal")]]),
      [],
    );
    expect(basisOf(result).b).toEqual(["adjacent", "kjetil-rekdal"]);
  });

  it("fyller ikke inn over et trenerskifte", () => {
    const result = attributeCoaches(
      [match("a", "2023-05-03"), match("b", "2023-05-05"), match("c", "2023-05-07")],
      new Map([["a", coach("Lars Arne Nilsen")], ["c", coach("Marius Bøe", null)]]),
      [
        { personId: "lars-arne-nilsen", fromSeason: 2020, toSeason: 2023 },
        { personId: "christian-johnsen", fromSeason: 2023, toSeason: 2024 },
      ],
    );
    expect(basisOf(result).b).toEqual(["unresolved", "christian-johnsen/lars-arne-nilsen"]);
  });

  it("fyller ikke inn når bare den ene naboen har trener", () => {
    const result = attributeCoaches(
      [match("a", "2010-01-20"), match("b", "2010-03-07")],
      new Map([["b", coach("Kjetil Rekdal")]]),
      [],
    );
    expect(basisOf(result).a).toEqual(["unknown", ""]);
  });

  it("gir kampen til den eneste treneren med periode som dekker den", () => {
    const result = attributeCoaches(
      [match("a", "1987-06-01")],
      new Map(),
      [{ personId: "thomas-nordahl", fromSeason: 1986, toSeason: 1988 }],
    );
    expect(basisOf(result).a).toEqual(["period", "thomas-nordahl"]);
  });

  it("lar en dato skille to trenere samme år", () => {
    // Rekdal ble ansatt 4. september 2008. Åkeby står bare med årstallet.
    const spells: DeclaredSpell[] = [
      { personId: "soren-akeby", fromSeason: 2008, toSeason: 2008 },
      { personId: "kjetil-rekdal", fromSeason: 2008, toSeason: 2012, fromDate: "2008-09-04", toDate: "2012-11-26" },
    ];
    const result = attributeCoaches([match("a", "2008-08-30"), match("b", "2008-09-14")], new Map(), spells);
    expect(basisOf(result)).toEqual({ a: ["period", "soren-akeby"], b: ["period", "kjetil-rekdal"] });
  });

  it("fordeler ikke kampene når to trenere deler et år uten dato", () => {
    const result = attributeCoaches(
      [match("a", "1975-05-01")],
      new Map(),
      [
        { personId: "steinar-nedregard", fromSeason: 1975, toSeason: 1976 },
        { personId: "karl-johan-johannessen", fromSeason: 1975, toSeason: 1975 },
      ],
    );
    expect(basisOf(result).a).toEqual(["unresolved", "karl-johan-johannessen/steinar-nedregard"]);
  });

  it("regner en åpen periode som pågående", () => {
    const result = attributeCoaches(
      [match("a", "2030-05-01")],
      new Map(),
      [{ personId: "kjetil-rekdal", fromSeason: 2024, toSeason: null }],
    );
    expect(basisOf(result).a).toEqual(["period", "kjetil-rekdal"]);
  });

  it("lar et årstall i datofeltet telle som årstall, ikke som dato", () => {
    // «2008» som sluttdato ville ellers ha utelukket alle kamper i 2008 etter nyttår.
    const result = attributeCoaches(
      [match("a", "2008-06-01")],
      new Map(),
      [{ personId: "x", fromSeason: 2007, toSeason: 2008, toDate: "2008" }],
    );
    expect(basisOf(result).a).toEqual(["period", "x"]);
  });

  it("gir samme svar uansett rekkefølgen kampene kommer i", () => {
    const matches = [match("c", "2011-04-10"), match("a", "2011-04-01"), match("b", "2011-04-05")];
    const registered = new Map([["a", coach("Kjetil Rekdal")], ["c", coach("Kjetil Rekdal")]]);
    expect(attributeCoaches(matches, registered, [])).toEqual(
      attributeCoaches([...matches].reverse(), registered, []),
    );
  });
});
