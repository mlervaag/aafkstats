import { describe, expect, it } from "vitest";
import { placeText, playerIntro } from "../lib/player-intro.js";

const rank = (r: number, shared = 1) => ({ rank: r, shared, of: 500 });

describe("playerIntro", () => {
  it("sier hva spilleren gjorde og hvor det plasserer ham", () => {
    expect(playerIntro({
      name: "Tor Hogne Aarøy",
      entry: { played: 298, goals: 117, firstSeason: 2001, lastSeason: 2014 },
      playedRank: rank(2),
      goalsRank: rank(2),
      currentSeason: 2026,
    })).toEqual([
      "Tor Hogne Aarøy spilte 298 kamper for AaFK fra 2001 til 2014 og scoret 117 mål.",
      "I serie, cup og europacup er det 2.-plass både for kamper og mål i arkivet.",
    ]);
  });

  it("står i presens for en spiller som er i stallen nå, og nevner bare plasser som sier noe", () => {
    expect(playerIntro({
      name: "Paul Ngongo",
      entry: { played: 56, goals: 20, firstSeason: 2024, lastSeason: 2026 },
      playedRank: rank(120),
      goalsRank: rank(33, 2),
      currentSeason: 2026,
      position: "angrep",
    })).toEqual([
      "Angriperen Paul Ngongo har spilt 56 kamper for AaFK siden 2024 og scoret 20 mål.",
      "I serie, cup og europacup er det delt 33.-plass for mål i arkivet.",
    ]);
  });

  it("varsler om manglende lagoppstillinger før 1982", () => {
    const sentences = playerIntro({
      name: "Arne Finsnes",
      entry: { played: 1, goals: 0, firstSeason: 1960, lastSeason: 1960 },
      playedRank: null,
      goalsRank: null,
      currentSeason: 2026,
    });
    expect(sentences[0]).toBe("Arne Finsnes spilte 1 kamp for AaFK i 1960.");
    expect(sentences.at(-1)).toMatch(/Før 1982/);
  });

  it("sier ingenting om en spiller uten spilte kamper", () => {
    expect(playerIntro({
      name: "X",
      entry: { played: 0, goals: 0, firstSeason: null, lastSeason: null },
      playedRank: null,
      goalsRank: null,
      currentSeason: 2026,
    })).toEqual([]);
  });
});

describe("placeText", () => {
  it("skriver førsteplass med ord og delte plasser som delte", () => {
    expect(placeText(rank(1), "mål")).toBe("flest mål av alle");
    expect(placeText(rank(1, 2), "mål")).toBe("delt 1.-plass for mål");
    expect(placeText(rank(7, 3), "kamper")).toBe("delt 7.-plass for kamper");
  });
});
