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
  it("forklarer skann-nummer og fjerner arbeidsnotatet om klubbkobling", () => {
    expect(publicSourceNote("'Stranda-turneringen: ÅFK–Måløy 4–1. Måløy-kampen var finalen (skann 44).' Ikke koblet til klubb: Måløy IL og Tornado Måløy er to forskjellige klubber."))
      .toBe("Stranda-turneringen: ÅFK–Måløy 4–1. Måløy-kampen var finalen (skannet side 44).");
  });
  it("skriver om ord fra arbeidet med dataene", () => {
    expect(publicSourceNote("Årsrapporten dokumenterer ikke sikker kampdato; resultatet er derfor ikke løftet til kanonisk kamp."))
      .toBe("Årsrapporten dokumenterer ikke sikker kampdato; resultatet er derfor ikke ført som kamp i arkivet.");
    expect(publicSourceNote("Statusen er «accepted_risk» og ikke «granted» nettopp fordi det er en beslutning, ikke en tillatelse."))
      .toBe("Dette er en beslutning, ikke en tillatelse.");
  });
  it("beholder regelen bak en avgjørelse, uten hvem som vedtok den", () => {
    expect(publicSourceNote("Samtidig avisreferat går foran senere oversikter når de er uenige (Navn, 14.12.2026). Avisa har 3–0."))
      .toBe("Samtidig avisreferat går foran senere oversikter når de er uenige. Avisa har 3–0.");
  });
  it("tar bort huskelappen om neste steg, også når den har en e-postadresse", () => {
    expect(publicSourceNote("Publisering er ikke avklart. Neste steg: be navn@eksempel.no om tillatelse per kamp. Bare fakta hentes."))
      .toBe("Publisering er ikke avklart. Bare fakta hentes.");
  });
  it("bytter kildenes kortnavn mot titler når den får dem", () => {
    const titles = new Map([["vi-er-75-ar-1989-aff6", "Vi er 75 år"]]);
    expect(publicSourceNote("Står i vi-er-75-ar-1989-aff6 s. 8 og på A-laget.", titles)).toBe("Står i Vi er 75 år s. 8 og på A-laget.");
  });
});
