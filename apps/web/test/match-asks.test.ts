import { describe, expect, it } from "vitest";
import { isPlaceholderName, joinNorwegian, unknownAafkGoals, missingFacts, missingScorersPrompt, scorerGap, scorerPrompt } from "../lib/match-asks.js";

const none = () => false;

describe("spørsmålene ved hull på kampsiden", () => {
  it("kjenner igjen plassholdere i stedet for navn", () => {
    for (const name of [undefined, "", "<TBD>", "TBD", "ukjent", "?", "N.N."]) {
      expect(isPlaceholderName(name)).toBe(true);
    }
    expect(isPlaceholderName("Hansen")).toBe(false);
  });

  it("teller hvor mange AaFK-mål som mangler målscorer, med selvmål som kjente", () => {
    // KFK–AaFK 2–1 i 1964: AaFK-målet var et KFK-selvmål, ført på AaFK, som fikk målet.
    expect(unknownAafkGoals(1, [{ type: "own_goal", team: "away" }], "away")).toBe(0);
    // Et selvmål ført på motstanderen er AaFKs eget, og forklarer ikke et AaFK-mål.
    expect(unknownAafkGoals(1, [{ type: "own_goal", team: "home" }], "away")).toBe(1);
    // Tre mål, én kjent målscorer: to mangler.
    expect(unknownAafkGoals(3, [{ type: "goal", team: "away", player: "Hansen" }], "away")).toBe(2);
    // En plassholder har sitt eget spørsmål ved hendelsen og telles ikke to ganger.
    expect(unknownAafkGoals(1, [{ type: "goal", team: "away", player: "<TBD>" }], "away")).toBe(0);
    expect(unknownAafkGoals(0, [], "away")).toBe(0);
    expect(unknownAafkGoals(null, [], "away")).toBe(0);
  });

  it("spør om resten når noen av målscorerne er kjent", () => {
    expect(missingScorersPrompt(3, 2)).toBe("Arkivet kjenner 1 av de 3 AaFK-målene i denne kampen. Hvem scoret de 2 andre?");
    expect(missingScorersPrompt(3, 1)).toBe("Arkivet kjenner 2 av de 3 AaFK-målene i denne kampen. Hvem scoret det siste?");
    expect(missingScorersPrompt(2)).toBe("Hvem scoret de 2 AaFK-målene i denne kampen?");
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
