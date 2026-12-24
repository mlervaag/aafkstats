import { describe, expect, it } from "vitest";
import { aafkScoreText, keepScores, resultMark, shootoutFrom, shootoutWords } from "../lib/score.js";

describe("resultMark", () => {
  it("viser hvem som gikk videre i en kamp avgjort på straffer, som eget merke", () => {
    expect(resultMark("U", "won")).toEqual({ letter: "S", penalties: true, label: "Uavgjort, AaFK vant på straffer" });
    expect(resultMark("U", "lost")).toEqual({ letter: "T", penalties: true, label: "Uavgjort, AaFK tapte på straffer" });
  });

  it("lar vanlige resultater være som de er", () => {
    expect(resultMark("S", null)).toEqual({ letter: "S", penalties: false, label: "Seier" });
    expect(resultMark("U", null)).toEqual({ letter: "U", penalties: false, label: "Uavgjort" });
    expect(resultMark(null, null)).toBeNull();
  });
});

describe("shootoutFrom", () => {
  it("krever både at kampen gikk til straffer og at vinneren er kjent", () => {
    expect(shootoutFrom({ decidedOnPenalties: true, wonOnPenalties: true })).toBe("won");
    expect(shootoutFrom({ decidedOnPenalties: true, wonOnPenalties: false })).toBe("lost");
    expect(shootoutFrom({ decidedOnPenalties: true, wonOnPenalties: null })).toBeNull();
    expect(shootoutFrom({ decidedOnPenalties: false, wonOnPenalties: null })).toBeNull();
  });
});

describe("aafkScoreText", () => {
  it("skriver straffeutfallet etter stillingen", () => {
    expect(aafkScoreText({ aafkScore: 2, opponentScore: 2, shootout: "won" })).toBe("2–2 (vant på straffer)");
    expect(aafkScoreText({ aafkScore: 2, opponentScore: 1, shootout: null })).toBe("2–1");
    expect(shootoutWords(null)).toBeNull();
  });
});

describe("keepScores", () => {
  it("holder resultatet på én linje, og lar resten av teksten brytes", () => {
    expect(keepScores("Uka etter 1–6 mot Skarbøvik")).toBe("Uka etter 1\u2060–\u20606 mot Skarbøvik");
    expect(keepScores("AaFK–Molde 2–1 i 1996–97")).toBe("AaFK–Molde 2\u2060–\u20601 i 1996\u2060–\u206097");
    expect(keepScores("1–2–3")).toBe("1\u2060–\u20602\u2060–\u20603");
  });
});
