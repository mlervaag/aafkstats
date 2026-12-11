import { describe, expect, it } from "vitest";
import type { GoalPartner, Teammate } from "@aafkstats/query/services/partners";
import { MIN_LINEUP_MATCHES, PARTNER_LIMIT, partnerLists } from "../lib/player-partners";

const mate = (name: string, matches: number): Teammate => ({
  name, url: null, personId: null, matches, starts: matches, firstSeason: 2010, lastSeason: 2012,
});
const partner = (name: string, assistsTo: number, assistsFrom: number): GoalPartner => ({
  name, url: null, personId: null, assistsTo, assistsFrom, firstSeason: 2014, lastSeason: 2016,
});
const noGoals = { partners: [], goals: 0, goalsWithAssist: 0, assists: 0 };

describe("partnerLists", () => {
  it("dropper makkere med bare én felles kamp og kutter lista", () => {
    const teammates = Array.from({ length: 12 }, (_, i) => mate(`M${i}`, 20 - i)).concat(mate("Én", 1));
    const { mates } = partnerLists({ teammates, matchesWithLineup: 40 }, noGoals);
    expect(mates).toHaveLength(PARTNER_LIMIT);
    expect(mates.map((m) => m.name)).not.toContain("Én");
  });

  it("viser ingen makkere når for få kamper har kjent oppstilling", () => {
    const { mates } = partnerLists(
      { teammates: [mate("A", 4)], matchesWithLineup: MIN_LINEUP_MATCHES - 1 },
      noGoals,
    );
    expect(mates).toEqual([]);
  });

  it("krever minst to felles mål for et målpar, uansett retning", () => {
    const { partners } = partnerLists({ teammates: [], matchesWithLineup: 0 }, {
      partners: [partner("To", 1, 1), partner("Én", 0, 1), partner("Tre", 3, 0)],
      goals: 10, goalsWithAssist: 4, assists: 4,
    });
    expect(partners.map((p) => p.name)).toEqual(["To", "Tre"]);
  });
});
