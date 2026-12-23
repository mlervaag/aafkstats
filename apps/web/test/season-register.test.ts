import { describe, expect, it } from "vitest";
import { cupEdition, cupNote, decadeSummary, groupByDecade, type RegisterYear } from "../lib/season-register";

const cup = (stage: string | null, result: string | null, round: string | null = null, penalties?: boolean) => ({
  season: 2009, date: "2009-08-01", competition_type: "national_cup", competition: "Norgesmesterskapet",
  stage, round, result, decided_on_penalties: penalties === undefined ? 0 : 1,
  won_on_penalties: penalties === undefined ? null : penalties ? 1 : 0,
});

function year(y: number, extra: Partial<RegisterYear> = {}): RegisterYear {
  return { year: y, url: `/sesong/${y}`, league: null, summary: null, notes: [], caveat: null, ...extra };
}

describe("cupNote", () => {
  it("leser hvor langt laget kom ut fra den siste kampen", () => {
    expect(cupNote([cup("regular_season", "S", "3"), cup("regular_season", "T", "4")], null))
      .toEqual({ text: "NM: 4. runde", tone: null });
    expect(cupNote([cup("semi_final", "T")], null)?.text).toBe("NM: semifinale");
  });
  it("regner en finale vunnet på straffer som cupgull", () => {
    expect(cupNote([cup("final", "U", null, true)], null)).toEqual({ text: "Norgesmester", tone: "gold" });
    expect(cupNote([cup("final", "T")], null)?.text).toBe("NM: tapt finale");
  });
  it("sier at laget er videre når siste kamp er vunnet", () => {
    expect(cupNote([cup("regular_season", "S", "2")], "2026/27")?.text).toBe("NM 2026/27: videre etter 2. runde");
  });
  it("sier ingenting når runden er ukjent", () => {
    expect(cupNote([cup("regular_season", "T", null)], null)).toBeNull();
  });
});

describe("cupEdition", () => {
  it("skiller høstcupen fra vårcupen fra 2025", () => {
    expect(cupEdition(2025, "2025-06-25")).toBeNull();
    expect(cupEdition(2025, "2025-08-13")).toBe("2025/26");
    expect(cupEdition(2024, "2024-08-13")).toBeNull();
  });
});

describe("groupByDecade", () => {
  it("deler i tiår, nyeste først, og viser hull der arkivet ikke har noe", () => {
    const decades = groupByDecade([year(1946), year(1945), year(1940), year(1939)]);
    expect(decades.map((d) => d.decade)).toEqual([1940, 1930]);
    expect(decades[0]!.rows.map((r) => (r.kind === "gap" ? `${r.gap.from}-${r.gap.to}` : r.entry.year)))
      .toEqual([1946, 1945, "1941-1944", 1940]);
    // Første år i arkivet er 1939, så 1930–1938 er ikke et hull.
    expect(decades[1]!.rows).toHaveLength(1);
  });
});

describe("decadeSummary", () => {
  it("teller hele seriesesonger, opp- og nedrykk og cupgull", () => {
    const league = { competition: "1. divisjon", tier: 2, position: 1, teams: 12, played: 22, wins: 1, draws: 1, losses: 1, goalsFor: 1, goalsAgainst: 1, counted: true, inProgress: false, upcoming: 0, promoted: true, relegated: false };
    expect(decadeSummary([
      year(2011, { notes: [{ text: "Norgesmester", tone: "gold" }] }),
      year(2010, { league }),
    ])).toBe("1 seriesesong · 1 opprykk · cupgull");
    expect(decadeSummary([year(1935)])).toBe("ingen hel seriesesong");
  });
});
