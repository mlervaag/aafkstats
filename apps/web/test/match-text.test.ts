import { describe, expect, it } from "vitest";
import { confidenceNote, conflictFieldName, conflictSummary, conflictValue, countSources } from "../lib/match-text.js";

describe("kildesetningen på kampsiden", () => {
  it("sier ikke «én kilde» når lista over har flere", () => {
    // Cupfinalen 2009 sto med to kilder og setningen «hentet fra én kilde».
    expect(confidenceNote("probable", true, 2)).toBe("Opplysningene er satt sammen fra 2 kilder.");
    expect(confidenceNote("probable", true, 1)).toContain("én kilde");
    expect(confidenceNote("confirmed", true, 3)).toContain("kildene over");
    expect(confidenceNote("confirmed", true, 1)).toContain("kilden over");
  });

  it("sier ingenting om kilder på en kamp som ikke er spilt", () => {
    expect(confidenceNote("confirmed", false, 1)).toContain("terminlista");
    expect(confidenceNote("probable", false, 4)).not.toContain("kilder");
  });

  it("teller samme avisutgave én gang", () => {
    const id = "bb2b6b86523e44a6dafdd2f41b495408";
    expect(countSources(
      [
        { providerId: "nasjonalbiblioteket", url: `https://www.nb.no/items/${id}?page=2` },
        { providerId: "nasjonalbiblioteket", url: `https://www.nb.no/items/${id}?page=2` },
        { providerId: "rsssf", url: "http://www.rsssf.no/2008/Premier.html" },
      ],
      [{ sourceId: `sunnmorsposten-19330711-${id}` }, { sourceId: "aafk-historie-ledere" }],
    )).toBe(3);
    expect(countSources([], [])).toBe(0);
  });
});

describe("uenigheter mellom kildene", () => {
  it("skriver aldri ut navnet på en kolonne", () => {
    for (const field of ["extraTime.home", "extraTime.away", "penaltyShootout.home", "kickoff", "stats.home.xg", "noe.helt.nytt"]) {
      expect(conflictFieldName(field)).not.toMatch(/[A-Z.]/);
    }
  });

  it("nevner ekstraomgangene én gang selv om begge lags mål er omstridt", () => {
    expect(conflictSummary([
      { field: "home.score", resolved: true },
      { field: "extraTime.home", resolved: true },
      { field: "extraTime.away", resolved: true },
    ])).toBe("Kildene var uenige om resultatet og ekstraomgangene");
  });
});

describe("verdiene i en uenighet", () => {
  const clubs = new Map([["valder", "Valder"]]);

  it("skriver klubber, hendelser, status og datoer med ord", () => {
    expect(conflictValue("home.clubId", "valder", clubs)).toBe("Valder");
    expect(conflictValue("events[2].type", "penalty_goal", clubs)).toBe("Straffemål");
    expect(conflictValue("status", "abandoned", clubs)).toBe("avbrutt");
    expect(conflictValue("date", "1920-06-13", clubs)).toBe("13. juni 1920");
  });

  it("lar tall og navn stå, også når verdien mangler", () => {
    expect(conflictValue("attendance", 0, clubs)).toBe("0");
    expect(conflictValue("referee", "Per Kvendset", clubs)).toBe("Per Kvendset");
    expect(conflictValue("home.score", null, clubs)).toBe("ingen verdi");
  });
});
