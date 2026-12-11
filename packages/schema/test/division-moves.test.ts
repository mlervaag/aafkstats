import { describe, expect, it } from "vitest";
import { checkDivisionMoves } from "../src/division-moves.js";

const competitions = [
  { id: "eliteserien", type: "league", tier: 1 },
  { id: "forstedivisjon", type: "league", tier: 2 },
  { id: "nm", type: "national_cup" },
] as never;

const played = (season: number, id: string) => ({
  status: "played",
  competition: { id, season, stage: "regular_season" },
});

const season = (year: number, competitionId: string, promoted = false, relegated = false) => ({
  year, competitionId, promoted, relegated, file: `seasons/${year}/season.yaml`,
});

describe("opprykk og nedrykk mot nivået året etter", () => {
  it("melder en sesong som mangler opprykk", () => {
    const issues = checkDivisionMoves({
      competitions,
      matches: [played(2025, "forstedivisjon"), played(2026, "eliteserien")] as never,
      seasons: [season(2025, "forstedivisjon"), season(2026, "eliteserien")] as never,
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ file: "seasons/2025/season.yaml", path: "promoted" });
  });

  it("bruker serien AaFK spilte i når sesongfila peker på cupen", () => {
    const issues = checkDivisionMoves({
      competitions,
      matches: [played(2003, "eliteserien"), played(2004, "forstedivisjon")] as never,
      seasons: [season(2003, "nm", false, true)] as never,
    });
    expect(issues).toEqual([]);
  });

  it("melder et opprykk som ikke skjedde", () => {
    const issues = checkDivisionMoves({
      competitions,
      matches: [played(2010, "eliteserien"), played(2011, "eliteserien")] as never,
      seasons: [season(2010, "eliteserien", true)] as never,
    });
    expect(issues.map((i) => i.path)).toEqual(["promoted"]);
  });

  it("sier ingenting om siste sesong", () => {
    expect(checkDivisionMoves({
      competitions,
      matches: [played(2026, "eliteserien")] as never,
      seasons: [season(2026, "eliteserien")] as never,
    })).toEqual([]);
  });
});
