import { describe, expect, it } from "vitest";
import {
  type CoachMatch,
  coachTotals,
  extremes,
  filterMatches,
  filtersFromSearch,
  filtersToSearch,
  longestUnbeaten,
  scoreText,
  seasonBars,
  wonFinal,
} from "../lib/coach-career.js";

/**
 * Tallene i trenerdelen av personsiden.
 *
 * Hvem som var trener i hver kamp, er avgjort i byggesteget. Testene her holder
 * på det siden selv regner: at treningskamper aldri blandes inn i tallene, at
 * poeng bare telles i ordinære seriekamper, og at en delt lenke med filtre gir
 * samme utvalg som den som delte den så.
 */
const match = (over: Partial<CoachMatch>): CoachMatch => ({
  matchId: "m",
  url: "/kamper/m",
  date: "2010-05-01",
  season: 2010,
  competition: "Tippeligaen",
  competitionId: "eliteserien-2010",
  competitionType: "league",
  competitionTier: 1,
  stage: "regular_season",
  isHome: true,
  opponent: "Molde",
  opponentClubId: "molde",
  aafkScore: 1,
  opponentScore: 0,
  result: "S",
  decidedOnPenalties: false,
  wonOnPenalties: false,
  basis: "registered",
  hasLineup: true,
  ...over,
});

describe("trenerens tall", () => {
  it("gir poeng bare for ordinære seriekamper", () => {
    const totals = coachTotals([
      match({}),
      match({ result: "U", aafkScore: 1, opponentScore: 1 }),
      match({ competitionType: "national_cup", stage: "final" }),
      match({ stage: "promotion_playoff", result: "T", aafkScore: 0, opponentScore: 2 }),
    ]);
    expect(totals).toMatchObject({ matches: 4, wins: 2, draws: 1, losses: 1, goalsFor: 3, goalsAgainst: 3 });
    expect(totals.leagueMatches).toBe(2);
    expect(totals.leaguePoints).toBe(4);
  });

  it("skriver hjemmelaget først", () => {
    expect(scoreText(match({ isHome: false, aafkScore: 3, opponentScore: 1 }))).toBe("1–3");
    expect(scoreText(match({ aafkScore: null, opponentScore: null }))).toBe("–");
  });

  it("regner en cupfinale vunnet på straffer som vunnet", () => {
    const final = { competitionType: "national_cup", stage: "final" } as const;
    expect(wonFinal(match({ ...final, result: "U", decidedOnPenalties: true, wonOnPenalties: true }))).toBe(true);
    expect(wonFinal(match({ ...final, result: "U", decidedOnPenalties: true, wonOnPenalties: false }))).toBe(false);
    expect(wonFinal(match({ result: "S" }))).toBe(false);
  });

  it("finner den lengste rekka uten tap, og et tap bryter den", () => {
    const run = longestUnbeaten([
      match({ date: "2010-01-01" }),
      match({ date: "2010-01-02", result: "T" }),
      match({ date: "2010-01-03", result: "U" }),
      match({ date: "2010-01-04" }),
      match({ date: "2010-01-05" }),
    ]);
    expect(run).toEqual({ length: 3, from: "2010-01-03", to: "2010-01-05" });
    expect(longestUnbeaten([match({ result: "T" })])).toBeNull();
  });

  it("velger største seier etter målforskjell og flest mål ved likt", () => {
    const a = match({ matchId: "a", aafkScore: 3, opponentScore: 1 });
    const b = match({ matchId: "b", aafkScore: 4, opponentScore: 2 });
    const c = match({ matchId: "c", aafkScore: 0, opponentScore: 5, result: "T" });
    const { win, loss } = extremes([a, b, c]);
    expect(win?.matchId).toBe("b");
    expect(loss?.matchId).toBe("c");
  });
});

describe("filtrene i kamploggen", () => {
  const list = [
    match({ matchId: "serie" }),
    match({ matchId: "trening", competitionType: "friendly", stage: null }),
    match({ matchId: "cup-borte", competitionType: "national_cup", stage: "round_1", isHome: false, basis: "period", season: 2011 }),
  ];

  it("holder treningskampene utenfor til de velges", () => {
    expect(filterMatches(list, {}).map((m) => m.matchId)).toEqual(["serie", "cup-borte"]);
    expect(filterMatches(list, { turnering: "trening" }).map((m) => m.matchId)).toEqual(["trening"]);
  });

  it("filtrerer på grunnlag, bane og sesong", () => {
    expect(filterMatches(list, { grunnlag: "periode" }).map((m) => m.matchId)).toEqual(["cup-borte"]);
    expect(filterMatches(list, { bane: "hjemme" }).map((m) => m.matchId)).toEqual(["serie"]);
    expect(filterMatches(list, { sesong: 2011 }).map((m) => m.matchId)).toEqual(["cup-borte"]);
  });

  it("gir samme filtre tilbake fra en delt lenke og ignorerer ukjente verdier", () => {
    const filters = { sesong: 2011, turnering: "cup", grunnlag: "periode", bane: "borte", resultat: "S" } as const;
    expect(filtersFromSearch(filtersToSearch(filters))).toEqual(filters);
    expect(filtersToSearch({})).toBe("");
    expect(filtersFromSearch("?sesong=abc&turnering=liga&grunnlag=gjett&bane=midt&resultat=X")).toEqual({});
  });
});

describe("sesongstripa", () => {
  it("har en søyle for hvert år, også år borte, og merker år bare fra perioden", () => {
    const bars = seasonBars([
      match({ season: 2008, basis: "period" }),
      match({ season: 2008, basis: "period", result: "T" }),
      match({ season: 2010 }),
      match({ season: 2010, competitionType: "friendly", result: "T" }),
    ]);
    expect(bars.map((b) => b.season)).toEqual([2008, 2009, 2010]);
    expect(bars[0]).toMatchObject({ wins: 1, losses: 1, period: true, away: false });
    expect(bars[1]).toMatchObject({ away: true, period: false });
    expect(bars[2]).toMatchObject({ wins: 1, losses: 0, period: false });
  });
});

describe("trenerfiltre ved siden av spillerfiltre", () => {
  it("bruker egne navn i adressen og lar spillerens filtre stå", () => {
    const search = filtersToSearch({ sesong: 1990 }, "trener-", "?sesong=1985&rolle=start");
    const params = new URLSearchParams(search);
    expect(params.get("sesong")).toBe("1985");
    expect(params.get("rolle")).toBe("start");
    expect(params.get("trener-sesong")).toBe("1990");
    expect(filtersFromSearch(search, "trener-")).toEqual({ sesong: 1990 });
    expect(filtersFromSearch(filtersToSearch({}, "trener-", search), "trener-")).toEqual({});
  });
});
