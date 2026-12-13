import { describe, expect, it } from "vitest";
import { HIGHLIGHT_IDS, highlights, type PlayerMatch } from "../lib/player-career.js";
import { factCaveat, isHighlightId, matchLine, playerFactPath, yearRanges } from "../lib/player-fact.js";

function match(overrides: Partial<PlayerMatch>): PlayerMatch {
  return {
    matchId: "m", url: "/kamp/m", date: "2008-05-01", season: 2008, competition: "Tippeligaen",
    competitionId: "eliteserien", competitionType: "league", isHome: true, opponent: "Molde",
    opponentClubId: "molde-fk", aafkScore: 1, opponentScore: 0, result: "S", shootout: null, role: "start", lineupKnown: true,
    subOn: null, subOff: null, goals: [], ownGoals: [], assists: [], yellowCards: [], redCards: [],
    ...overrides,
  };
}

const goal = { minute: 10, stoppage: null, penalty: false };
const full = (from: number, to: number, scorersFrom = from) => {
  const lineups = new Map<number, number>();
  const scorers = new Map<number, number>();
  for (let year = 1900; year <= to; year++) {
    if (year >= from) lineups.set(year, 1);
    if (year >= scorersFrom) scorers.set(year, 1);
  }
  return { lineups, scorers };
};

describe("fakta til deling", () => {
  it("har stabile id-er som passer i en adresse", () => {
    expect(new Set(HIGHLIGHT_IDS).size).toBe(HIGHLIGHT_IDS.length);
    for (const id of HIGHLIGHT_IDS) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(isHighlightId("forste-mal")).toBe(true);
    expect(isHighlightId("noe-annet")).toBe(false);
    expect(playerFactPath("tor-hogne-aaroy", "forste-mal")).toBe("/personer/tor-hogne-aaroy/fakta/forste-mal");
  });

  it("gir hvert faktum en id", () => {
    const matches = [
      match({ matchId: "a", url: "/kamp/a", date: "2005-04-01", season: 2005, goals: [goal, goal] }),
      match({ matchId: "b", url: "/kamp/b", date: "2006-04-01", season: 2006, opponent: "Brann", opponentClubId: "sk-brann", goals: [goal] }),
    ];
    expect(highlights(matches, { formatDate: (iso) => iso }).map((fact) => fact.id)).toEqual([
      "forste-kamp", "forste-mal", "flest-mal-i-en-kamp", "flest-mal-mot", "resultater", "siste-kamp",
    ]);
  });

  it("slår sammen sammenhengende år", () => {
    expect(yearRanges([1977, 1975, 1976, 1979])).toBe("1975–1977, 1979");
    expect(yearRanges([1980])).toBe("1980");
  });

  it("tar forbehold når faktumet ligger i år uten oppstillinger", () => {
    const old = [
      match({ matchId: "a", date: "1978-05-01", season: 1978, role: "unlisted", lineupKnown: false, goals: [goal] }),
      match({ matchId: "b", date: "1984-05-01", season: 1984, goals: [goal, goal] }),
    ];
    const coverage = full(1982, 2026);
    expect(factCaveat("forste-kamp", old, coverage)).toContain("første kampen arkivet kjenner");
    // Målscorerne er kjent fra 1975, selv om oppstillingene ikke er det.
    expect(factCaveat("forste-mal", old, full(1982, 2026, 1975))).toBeNull();
    expect(factCaveat("forste-mal", old, coverage)).toContain("ikke komplett for 1978.");
    expect(factCaveat("flest-mal-i-en-kamp", old, coverage)).toContain("1978–1981");
    // Den siste kampen ligger i et år med oppstillinger.
    expect(factCaveat("siste-kamp", old, coverage)).toBeNull();
    expect(factCaveat("resultater", old, coverage)).toBeNull();
  });

  it("tar ikke forbehold når hele karrieren har oppstillinger", () => {
    const modern = [match({ season: 2005, goals: [goal] }), match({ season: 2008, goals: [goal, goal] })];
    for (const id of HIGHLIGHT_IDS) expect(factCaveat(id, modern, full(1982, 2026), [2004])).toBeNull();
  });

  it("regner med sesongene fra personfila før første kamp", () => {
    const late = [match({ season: 1983 })];
    expect(factCaveat("forste-kamp", late, full(1982, 2026), [1980])).not.toBeNull();
  });

  it("beskriver kampen med sted og resultat, uten resultat når det mangler", () => {
    expect(matchLine(match({ isHome: false, aafkScore: 3, opponentScore: 1, result: "S" }))).toBe("Borte, 3–1 seier");
    expect(matchLine(match({ aafkScore: null, opponentScore: null, result: null }))).toBe("Hjemme");
  });
});
