import { describe, expect, it } from "vitest";
import type { SeasonSummary } from "../lib/archive.js";
import { matchCard, scorerLines, type MatchCardRow } from "../lib/og/match.js";
import { playerCard, type PlayerCardInput } from "../lib/og/player.js";
import { seasonCard, type SeasonCardInput } from "../lib/og/season.js";

/**
 * Reglene for hva delingsbildene viser. Det viktigste: det arkivet ikke vet,
 * skal ikke stå som null.
 */

function summary(over: Partial<SeasonSummary> = {}): SeasonSummary {
  return {
    season: 2007, competitionId: "tippeligaen", competitionType: "league", competition: "Tippeligaen",
    competitionTier: 1, finalPosition: 11, played: 26, wins: 9, draws: 3, losses: 14, goalsFor: 40,
    goalsAgainst: 56, goalDifference: -16, note: null, coverage: "complete",
    coverageEvidence: "rounds_and_standings", expectedMatches: 26, lastRound: 26, scheduled: 0, url: "/sesong/2007",
    ...over,
  };
}

function season(over: Partial<SeasonCardInput> = {}): SeasonCardInput {
  return {
    year: 2007, lead: summary(), others: [], leagueMatches: [], tableSize: 14,
    scorers: [], coaches: [], sourceResults: 0, ...over,
  };
}

describe("sesongkortet", () => {
  it("viser plassering av antall lag", () => {
    expect(seasonCard(season()).badge).toEqual({ text: "11. plass av 14", tone: "accent" });
  });

  it("viser ikke plassering for en sesong som pågår", () => {
    const card = seasonCard(season({ lead: summary({ coverage: "in_progress", scheduled: 3 }) }));
    expect(card.badge?.text).toBe("Pågår");
  });

  it("merker en ufullstendig sesong, og kaller ikke kamptallet komplett", () => {
    const card = seasonCard(season({ lead: summary({ coverage: "partial", finalPosition: null }) }));
    expect(card.badge?.text).toBe("Ufullstendig");
    expect(card.stats[0]!.note).toBe("registrert så langt");
  });

  it("nevner toppscorer bare når målscorerne er kjent", () => {
    expect(seasonCard(season()).lines.join()).not.toContain("Toppscorer");
    const card = seasonCard(season({ scorers: [{ name: "Joakim Austnes", goals: 8 }, { name: "B", goals: 3 }] }));
    expect(card.lines[0]).toBe("Toppscorer: Joakim Austnes (8 mål)");
  });

  it("nevner delt toppscorer", () => {
    const card = seasonCard(season({ scorers: [{ name: "A", goals: 5 }, { name: "B", goals: 5 }] }));
    expect(card.lines[0]).toBe("Toppscorere: A og B (5 mål)");
  });

  it("lister ikke treningskamper som en del av sesongen", () => {
    const card = seasonCard(season({ others: [summary({ competition: "Treningskamp", competitionType: "friendly", played: 9 })] }));
    expect(card.lines.join()).not.toContain("Treningskamp");
  });

  it("viser kamper som ikke er spilt som tomme ruter", () => {
    const card = seasonCard(season({
      leagueMatches: [
        { status: "played", result: "S" }, { status: "played", result: "T" },
        { status: "played", result: "U" }, { status: "scheduled", result: null },
      ],
    }));
    expect(card.strip).toEqual(["S", "T", "U", "upcoming"]);
    expect(card.stripCaption).toContain("1 kamp igjen");
  });

  it("viser terminlista, ikke seks nuller, for en sesong som ikke har startet", () => {
    const card = seasonCard(season({
      year: 2027,
      lead: summary({ season: 2027, competition: "1. divisjon", coverage: "not_started", played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, finalPosition: null, scheduled: 4 }),
      leagueMatches: Array.from({ length: 4 }, () => ({ status: "scheduled", result: null })),
    }));
    expect(card.badge?.text).toBe("Terminliste");
    expect(card.stats).toEqual([]);
    expect(card.stripCaption).toBe("4 seriekamper på terminlista");
    expect(card.alt).toContain("4 kamper på terminlista");
    expect(card.alt).not.toContain("0 seire");
  });

  it("har ingen nøkkeltall for et år som bare finnes i kildene", () => {
    const card = seasonCard(season({ lead: null, sourceResults: 4 }));
    expect(card.stats).toEqual([]);
    expect(card.alt).toContain("4 resultater fra historiske kilder");
  });
});

function match(over: Partial<MatchCardRow> = {}): MatchCardRow {
  return {
    id: "x", season: 2010, is_home: 1, match_date: "2010-09-26", kickoff: null, status: "played",
    competition_name: "Tippeligaen", round: 25, stage: null, home_name: "Aalesunds FK", away_name: "FK Haugesund",
    home_score: 2, away_score: 1, home_ht_score: 2, away_ht_score: 1, home_et_score: null, away_et_score: null,
    home_pens: null, away_pens: null, venue_name: "Color Line Stadion", attendance: 9827,
    events: JSON.stringify([
      { minute: 18, type: "goal", team: "home", player: "Trond Fredriksen" },
      { minute: 19, type: "goal", team: "home", player: "Tor Hogne Aarøy" },
      { minute: 43, type: "goal", team: "away", player: "Nikola Djurdjic" },
    ]),
    ...over,
  };
}

describe("kampkortet", () => {
  it("viser resultat, utfall og målscorere", () => {
    const card = matchCard(match());
    expect(card.score).toBe("2–1");
    expect(card.outcome).toEqual({ text: "Seier for AaFK", tone: "win" });
    expect(card.scorers).toEqual({ home: ["Fredriksen 18'", "Aarøy 19'"], away: ["Djurdjic 43'"] });
    expect(card.facts).toEqual(["Color Line Stadion", (9827).toLocaleString("nb-NO") + " tilskuere", "Pause 2–1"]);
  });

  it("ser utfallet fra AaFKs side på bortebane", () => {
    expect(matchCard(match({ is_home: 0 })).outcome?.tone).toBe("loss");
  });

  it("viser ingen målscorere når ett av målene mangler målscorer", () => {
    expect(scorerLines([{ type: "goal", team: "home", player: "A" }, { type: "goal", team: "home" }], 2, 0)).toBeNull();
    expect(scorerLines([{ type: "goal", team: "home", player: "A" }], 2, 0)).toBeNull();
  });

  it("samler en spillers mål og merker straffe og selvmål", () => {
    const lines = scorerLines([
      { minute: 10, type: "goal", team: "home", player: "Ola Hansen" },
      { minute: 80, type: "penalty_goal", team: "home", player: "Ola Hansen" },
      { minute: 85, type: "own_goal", team: "home", player: "Per Motstander" },
    ], 3, 0);
    expect(lines?.home).toEqual(["Hansen 10', 80' str.", "Motstander (selvmål) 85'"]);
  });

  it("gir en kamp som ikke er spilt, «mot» i stedet for et tomt resultat", () => {
    const card = matchCard(match({ status: "scheduled", home_score: null, away_score: null, kickoff: "17:00:00" }));
    expect(card.score).toBeNull();
    expect(card.outcome?.text).toBe("Kommende kamp");
    expect(card.scoreNote).toBe("Avspark 17:00");
    expect(card.alt).toContain(" mot ");
  });

  it("avgjør cupkamper på straffer", () => {
    const card = matchCard(match({ home_score: 2, away_score: 2, home_pens: 5, away_pens: 4, stage: "final" }));
    expect(card.outcome?.text).toBe("AaFK videre på straffer");
    expect(card.eyebrow).toContain("Finale");
  });
});

function player(over: Partial<PlayerCardInput> = {}): PlayerCardInput {
  const coverage = new Map<number, number>();
  for (let y = 1982; y <= 2026; y += 1) coverage.set(y, 1);
  return { name: "Ola Spiller", position: "midtbane", seasons: [], knownSeasons: [], lineupCoverage: coverage, roles: [], ...over };
}

describe("spillerkortet", () => {
  it("teller kamper og mål og tegner én søyle per sesong", () => {
    const card = playerCard(player({
      seasons: [{ season: 2010, played: 20, goals: 3 }, { season: 2012, played: 10, goals: 1 }],
    }));
    expect(card.stats.map((s) => [s.label, s.value, s.note ?? null])).toEqual([
      ["Kamper", 30, null], ["Mål", 4, null], ["Sesonger", 2, null],
    ]);
    expect(card.bars.map((b) => b.value)).toEqual([20, 0, 10]);
    expect(card.eyebrow).toBe("Spiller · Midtbane · 2010–2012");
  });

  it("merker kamptallet når karrieren går inn i år uten oppstillinger", () => {
    const card = playerCard(player({
      // 1980: kamper kjent bare fra målene, uten oppstilling.
      seasons: [{ season: 1980, played: 3, goals: 3 }, { season: 1982, played: 20, goals: 2 }],
    }));
    expect(card.stats[0]!.note).toBe("ikke komplett");
    // Årene uten oppstillinger er ukjente, ikke null, også der noen kamper er kjent.
    expect(card.bars.map((b) => b.value)).toEqual([null, null, 20]);
  });

  it("viser ikke null kamper for en spiller fra før oppstillingene", () => {
    const card = playerCard(player({ knownSeasons: [1962, 1963] }));
    expect(card.stats).toEqual([]);
    expect(card.bars).toEqual([]);
    expect(card.lines[0]).toContain("ikke lagoppstillinger fra 1962–1963");
  });

  it("viser verv for en person uten kamper", () => {
    const card = playerCard(player({
      position: null,
      roles: [
        { title: "Styreleder", category: "board", from: "1962", to: "1965" },
        { title: "Kasserer", category: "administration", from: "1950", to: "1950" },
      ],
    }));
    expect(card.kind).toBe("PERSON");
    expect(card.lines).toEqual(["Styreleder 1962–1965", "Kasserer 1950"]);
    expect(card.stats).toEqual([{ label: "Verv i klubben", value: 2 }]);
  });

  it("gjentar ikke spillerrollen når kampene er talt", () => {
    const card = playerCard(player({
      seasons: [{ season: 2010, played: 5, goals: 0 }],
      roles: [
        { title: "Spiller", category: "player", from: "2010", to: "2010" },
        { title: "Hovedtrener", category: "coach", from: "2020", to: "2022" },
      ],
    }));
    expect(card.lines).toEqual(["Også Hovedtrener 2020–2022"]);
  });
});
