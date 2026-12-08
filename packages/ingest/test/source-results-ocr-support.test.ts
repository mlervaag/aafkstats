import { describe, expect, it } from "vitest";
import { ocrSupport, opponentForms, readOcrLines, SUPPORTED, type OcrLine } from "../src/source-results/ocr-support.js";

const line = (top: number, text: string, left = 100): OcrLine => ({ top, left, text });

/** Resultatlisten slik medlemsbladet setter den: laget, stjerne for bortekamp og resultatet. */
const list: OcrLine[] = [
  line(100, "Seriekamper."),
  line(140, "ÅFK—Braatt * 1—1"),
  line(180, "ÅFK—Molde * 1—2"),
  line(220, "ÅFK—Skarbøvik 3—2"),
  line(260, "ÅFK—Hødd 0—5"),
  line(300, "ÅFK—Clausenengen 1—1"),
];

describe("OCR-linjene på en side", () => {
  it("leses med plassen sin, og tomme linjer hoppes over", () => {
    const xml = `<Page><TextLine VPOS="140" HPOS="900"><String CONTENT="ÅFK—Braatt"/><SP/><String CONTENT="1—1"/></TextLine><TextLine VPOS="180" HPOS="900"></TextLine><TextLine VPOS="220" HPOS="900"><String CONTENT="Kr&amp;F"/></TextLine></Page>`;
    expect(readOcrLines(xml)).toEqual([
      { top: 140, left: 900, text: "ÅFK—Braatt 1—1" },
      { top: 220, left: 900, text: "Kr&F" },
    ]);
  });
});

describe("støtten for en kildepåstand", () => {
  it("finner motstander og resultat på samme linje", () => {
    expect(ocrSupport(list, { opponent: "Hødd", score: [0, 5] })).toBe("line");
    expect(ocrSupport(list, { opponent: "Skarbøvik", score: [3, 2] })).toBe("line");
  });

  it("sier fra når tallene står motsatt vei", () => {
    expect(ocrSupport(list, { opponent: "Molde", score: [2, 1] })).toBe("line_reversed");
  });

  it("gir ikke støtte til et resultat som bare står ved en annen motstander", () => {
    // Slik så de oppdiktede påstandene fra 1960 ut: laget står på siden, tallene gjør det ikke.
    expect(ocrSupport(list, { opponent: "Braatt", score: [4, 1] })).toBe("opponent_only");
    // Tallene til Hødd står tre linjer under Braatt. Det er nær, og nær er ikke støtte.
    expect(ocrSupport(list, { opponent: "Braatt", score: [0, 5] })).toBe("near");
    expect(ocrSupport([...list, line(900, "Juniorlaget vant 7—0.")], { opponent: "Braatt", score: [7, 0] })).toBe("page");
    expect(ocrSupport(list, { opponent: "Træff", score: [1, 0] })).toBe("none");
    expect(ocrSupport(list, { opponent: "Træff", score: [3, 2] })).toBe("score_only");
    for (const weak of ["opponent_only", "page", "none", "score_only", "near"] as const) expect(SUPPORTED.has(weak)).toBe(false);
  });

  it("leser en tabell der laget og resultatet er to linjer i samme høyde", () => {
    const table = [line(140, "ÅFK—Braatt *", 100), line(146, "1—1", 700)];
    expect(ocrSupport(table, { opponent: "Braatt", score: [1, 1] })).toBe("line");
  });

  it("regner et resultat noen linjer unna som nær, ikke som støttet", () => {
    const prose = [line(100, "Kampen mot Rollon ble en skuffelse for"), line(140, "de frammøtte, og endte med tap 1—3.")];
    expect(ocrSupport(prose, { opponent: "Rollon", score: [1, 3] })).toBe("near");
  });

  it("tåler én feillest bokstav i et langt navn, men ikke i et kort", () => {
    expect(ocrSupport([line(100, "ÅFK—Clausenengcn 1—1")], { opponent: "Clausenengen", score: [1, 1] })).toBe("line");
    // «Herd» og «Hødd» er to klubber, ikke én med en OCR-feil.
    expect(ocrSupport([line(100, "ÅFK—Herd 0—5")], { opponent: "Hødd", score: [0, 5] })).toBe("score_only");
  });

  it("kjenner forkortelsene kildene bruker", () => {
    expect(opponentForms("Clausenengen")).toContain("cfk");
    expect(ocrSupport([line(100, "ÅFK—CFK* 4—2")], { opponent: "Clausenengen", score: [4, 2] })).toBe("line");
    expect(ocrSupport([line(100, "ÅFK—Kvik, Tr.heim, 2—0")], { opponent: "Kvik, Tr.heim", score: [2, 0] })).toBe("line");
  });
});
