import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { goalsToEvents, parseRoundStats } from "../src/adapters/rsssf-round-stats.js";

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, "fixtures", name), "utf8");
const round2005 = parseRoundStats(fixture("rsssf-round-2005-20s.txt"));
const round2007 = parseRoundStats(fixture("rsssf-round-2007-5s.txt"));

describe("parseRoundStats", () => {
  it("leser alle kampene i runden, ikke bare AaFKs", () => {
    expect(round2005).toHaveLength(7);
    expect(round2007).toHaveLength(7);
    expect(round2005.flatMap((match) => match.issues)).toEqual([]);
    expect(round2007.flatMap((match) => match.issues)).toEqual([]);
  });

  it("leser resultat, pause, bane og tilskuertall for AaFK–Molde 2005", () => {
    const match = round2005.find((entry) => entry.home === "Aalesund")!;
    expect(match).toMatchObject({
      away: "Molde",
      homeScore: 1, awayScore: 4,
      homeHalfTime: 0, awayHalfTime: 1,
      venue: "Color Line stadion",
      attendance: 10775,
    });
    // 2005-sidene har ikke dommer. Feltet skal mangle, ikke være tomt.
    expect(match.referee).toBeUndefined();
  });

  it("gir hvert mål til laget stillingen sier fikk det", () => {
    const match = round2005.find((entry) => entry.home === "Aalesund")!;
    expect(match.goals).toEqual([
      { minute: 37, type: "goal", team: "away", player: "Tommy Eide Møster" },
      { minute: 49, type: "goal", team: "away", player: "Trond Strande" },
      { minute: 69, type: "goal", team: "home", player: "Tor Hogne Aarøy" },
      { minute: 76, type: "goal", team: "away", player: "Stian Ohr" },
      { minute: 90, type: "goal", team: "away", player: "Madio Konate" },
    ]);
  });

  it("setter fullt navn tilbake når kilden bare gjentar etternavnet", () => {
    const viking = round2005.find((entry) => entry.home === "Viking")!;
    expect(viking.goals.slice(0, 2).map((goal) => goal.player)).toEqual([
      "Thorstein Helstad",
      "Thorstein Helstad",
    ]);
    // «Fredheim Holm» er et dobbelt etternavn, og skal treffe hele navnet.
    const fredrikstad = round2005.find((entry) => entry.home === "Fredrikstad")!;
    expect(fredrikstad.goals.map((goal) => goal.player)).toEqual([
      "Ardian Gashi", "Ardian Gashi", "Daniel Fredheim Holm", "Daniel Fredheim Holm",
    ]);
  });

  it("skiller straffe og selvmål fra vanlige mål", () => {
    const start = round2005.find((entry) => entry.home === "Start")!;
    expect(start.goals[0]).toMatchObject({ type: "penalty_goal", minute: 46, team: "away" });

    // Selvmålet føres på laget som fikk det, slik arkivet gjør ellers.
    const aalesund = round2007.find((entry) => entry.home === "Aalesund")!;
    expect(aalesund.goals[1]).toEqual({
      minute: 28, type: "own_goal", team: "away", player: "Benjamin Kibebe",
    });
  });

  it("leser dommeren uten klubben hans", () => {
    const aalesund = round2007.find((entry) => entry.home === "Aalesund")!;
    expect(aalesund.referee).toBe("Kjell Alseth");
    expect(aalesund.attendance).toBe(10308);
  });

  it("lar kortlister over flere linjer være, uten å lese dem som noe annet", () => {
    const text = [
      "Aalesund - Molde 1-0 (0-0)",
      "Color Line stadion",
      "Att: 10.775",
      "1-0 Tor Hogne Aarøy (69)",
      "Yellow card: Trond Fredriksen, Haraldur Gudmundsson, Aalesund,",
      "Petter Christian Singsaas, Stian Ohr, Madio Konate, Molde.",
      "Red card: Stian Ohr, Molde.",
    ].join("\n");
    const [match] = parseRoundStats(text);
    expect(match!.issues).toEqual([]);
    expect(match!.goals).toHaveLength(1);
  });

  it("godtar 0–0 uten mållinjer", () => {
    const [match] = parseRoundStats("Brann - Aalesund 0-0 (0-0)\nBrann stadion\nAtt: 15.210\nNo card.");
    expect(match!.issues).toEqual([]);
    expect(match!.goals).toEqual([]);
  });

  it("leser tilleggstid som minutt og tillegg", () => {
    const [match] = parseRoundStats("Aalesund - Viking 1-0 (0-0)\nColor Line stadion\nAtt: 9000\n1-0 Tor Hogne Aarøy (90+3)");
    expect(match!.goals[0]).toEqual({ minute: 90, stoppage: 3, type: "goal", team: "home", player: "Tor Hogne Aarøy" });
  });

  it("melder fra når mållinjene ikke gir resultatet", () => {
    const [match] = parseRoundStats("Aalesund - Viking 2-0 (1-0)\nColor Line stadion\nAtt: 9000\n1-0 Tor Hogne Aarøy (12)");
    expect(match!.issues.join(" ")).toContain("mållinjene ender på 1-0");
  });

  it("melder fra om en mållinje den ikke forstår, framfor å hoppe over den", () => {
    const [match] = parseRoundStats("Lyn - Bryne 2-0 (1-0)\nUllevaal stadion\nAtt: 2000\n1-0 A B (10)\n2-0 Ole Bjørn Sundgot (31) (Marek Lemsalu og?)");
    expect(match!.issues.some((issue) => issue.startsWith("ukjent linje"))).toBe(true);
  });

  it("velger ikke mellom to målscorere med samme etternavn", () => {
    const text = [
      "Aalesund - Viking 3-0 (2-0)",
      "Color Line stadion",
      "Att: 9000",
      "1-0 Trond Olsen (10)",
      "2-0 Frode Olsen (20)",
      "3-0 Olsen (70)",
    ].join("\n");
    const [match] = parseRoundStats(text);
    expect(match!.goals[2]!.player).toBe("Olsen");
    expect(match!.issues.join(" ")).toContain("kan være flere");
  });

  it("leser overskrifter med tankestrek, slik 2012-sidene skriver dem", () => {
    const [match] = parseRoundStats("Molde — Aalesund 2-1 (1-1)\nAker stadion\nAtt: 10.253\n1-0 Mattias Moström (24)\n1-1 Daniel Arnefjord (38)\n2-1 Magne Hoseth (pen. 59)\nReferee: Svein-Erik Edvartsen, Hamar.");
    expect(match).toMatchObject({ home: "Molde", away: "Aalesund", homeScore: 2, awayScore: 1, attendance: 10253, referee: "Svein-Erik Edvartsen" });
    expect(match!.issues).toEqual([]);
  });

  it("hopper over blokker som ikke er kamper", () => {
    expect(parseRoundStats("Round 20\n\nSome note about the round.")).toEqual([]);
  });
});

describe("goalsToEvents", () => {
  it("gir hendelser i arkivets form", () => {
    const match = round2005.find((entry) => entry.home === "Start")!;
    expect(goalsToEvents(match.goals)[0]).toEqual({
      minute: 46, type: "penalty_goal", team: "away", player: "Jan Michaelsen",
    });
  });
});
