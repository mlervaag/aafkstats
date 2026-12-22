import { describe, expect, it } from "vitest";
import { runningScores } from "../lib/running-score.js";

describe("stillingen etter hvert mål", () => {
  it("teller målene i cupfinalen 2009 og hopper over kortene", () => {
    expect(runningScores([
      { type: "yellow_card", team: "away", minute: 17 },
      { type: "goal", team: "away", minute: 27 },
      { type: "goal", team: "home", minute: 54 },
      { type: "goal", team: "away", minute: 98 },
      { type: "penalty_goal", team: "home", minute: 115 },
    ], 2, 2)).toEqual([null, "0–1", "1–1", "1–2", "2–2"]);
  });

  it("gir selvmålet til laget det står på", () => {
    expect(runningScores([{ type: "own_goal", team: "home", minute: 10 }], 1, 0)).toEqual(["1–0"]);
  });

  it("sier ingenting når et mål mangler, eller når minuttet er ukjent", () => {
    expect(runningScores([{ type: "goal", team: "home", minute: 10 }], 2, 0)).toEqual([null]);
    expect(runningScores([{ type: "goal", team: "home" }, { type: "goal", team: "away", minute: 5 }], 1, 1)).toEqual([null, null]);
  });
});
