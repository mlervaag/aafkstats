import { describe, expect, it } from "vitest";
import { publicSourceNote } from "../lib/source-note";

describe("publicSourceNote", () => {
  it("oversetter avisinnhøstingens interne notat", () => {
    expect(publicSourceNote("Begge klubber er lokalt bundet i NB OCR-API innen datoankret søkevindu. Faksimilen er ikke kontrollert."))
      .toBe("Avissiden er funnet ved søk i Nasjonalbibliotekets tekstgjenkjenning, med begge lagnavn på riktig dato. Faksimilen er ikke kontrollert manuelt.");
  });
  it("lar andre notater stå", () => {
    expect(publicSourceNote("Rundesida hos RSSSF.")).toBe("Rundesida hos RSSSF.");
  });
});
