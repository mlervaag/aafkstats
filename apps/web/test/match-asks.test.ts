import { describe, expect, it } from "vitest";
import { hasKnownAafkGoal, isPlaceholderName, joinNorwegian, missingFacts, missingScorersPrompt, scorerGap, scorerPrompt } from "../lib/match-asks.js";

const none = () => false;

describe("spørsmålene ved hull på kampsiden", () => {
  it("kjenner igjen plassholdere i stedet for navn", () => {
    for (const name of [undefined, "", "<TBD>", "TBD", "ukjent", "?", "N.N."]) {
      expect(isPlaceholderName(name)).toBe(true);
    }
    expect(isPlaceholderName("Hansen")).toBe(false);
  });

  it("regner et selvmål av motstanderen som et kjent AaFK-mål", () => {
    // KFK–AaFK 2–1 i 1964: AaFK-målet var et KFK-selvmål, ført på AaFK, som fikk målet.
    expect(hasKnownAafkGoal([{ type: "own_goal", team: "away" }], "away")).toBe(true);
    // Et selvmål ført på motstanderen er AaFKs eget, og forklarer ikke et AaFK-mål.
    expect(hasKnownAafkGoal([{ type: "own_goal", team: "home" }], "away")).toBe(false);
    expect(hasKnownAafkGoal([{ type: "goal", team: "home", player: "Hansen" }], "away")).toBe(false);
    expect(hasKnownAafkGoal([{ type: "penalty_goal", team: "away", player: "Hansen" }], "away")).toBe(true);
  });

  it("spør bare om AaFKs egne mål", () => {
    const goal = { type: "goal", team: "away" as const, minute: 34, player: "<TBD>" };
    expect(scorerGap(goal, "home", none)).toBeNull();
    expect(scorerGap({ ...goal, type: "own_goal", team: "home" }, "home", none)).toBeNull();
    expect(scorerGap({ ...goal, type: "yellow_card", team: "home" }, "home", none)).toBeNull();
    expect(scorerGap({ ...goal, team: "home" }, "home", none)).toBe("unknown");
  });

  it("spør om et etternavn uten person, men ikke om et fullt navn eller et koblet navn", () => {
    const goal = { type: "penalty_goal", team: "home" as const, minute: 12, player: "Hansen" };
    expect(scorerGap(goal, "home", none)).toBe("surname");
    expect(scorerGap(goal, "home", (name) => name === "Hansen")).toBeNull();
    expect(scorerGap({ ...goal, player: "Arne Hansen" }, "home", none)).toBeNull();
  });

  it("formulerer spørsmålet med minuttet når kilden har det", () => {
    const goal = { type: "goal", team: "home" as const, minute: 90, stoppage: 2, player: "Hansen" };
    expect(scorerPrompt(goal, "surname")).toBe("Hvem er «Hansen», som scoret for AaFK i 90+2. minutt? Kilden oppgir bare etternavnet.");
    expect(scorerPrompt({ type: "goal", team: "home" }, "unknown")).toContain("verken navn eller minutt");
    expect(missingScorersPrompt(1)).toBe("Hvem scoret AaFK-målet i denne kampen?");
    expect(missingScorersPrompt(3)).toBe("Hvem scoret de 3 AaFK-målene i denne kampen?");
  });

  it("lister opplysningene som mangler med norsk opplisting", () => {
    expect(missingFacts({ venue_name: null, kickoff: null })).toEqual(["stadion", "avsparkstid"]);
    expect(missingFacts({ venue_name: "Kråmyra", kickoff: "18:00" })).toEqual([]);
    expect(joinNorwegian(["stadion", "avsparkstid"])).toBe("stadion og avsparkstid");
    expect(joinNorwegian(["a", "b", "c"])).toBe("a, b og c");
  });
});
