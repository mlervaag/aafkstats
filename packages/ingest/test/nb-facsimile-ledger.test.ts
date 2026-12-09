import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { facsimileReadings } from "@aafkstats/schema";
import type { FacsimileLedgerReading } from "@aafkstats/schema";
import {
  printedScoreMismatch,
  readingEvents,
  readingFacts,
  readingLineups,
  readingProblems,
  readingRemarks,
  readingUrl,
  reviewEntry,
  upsertReviews,
} from "../src/facsimile/ledger.js";

function reading(overrides: Partial<FacsimileLedgerReading> = {}): FacsimileLedgerReading {
  return {
    matchId: "2000-05-28-aalesunds-fk-orkla-fk",
    issueId: "5b04ea0ac8e3f6e7608e029a6fb7cc5b",
    urn: "URN:NBN:no-nb_digavis_sunnmorsposten_null_null_20000529_118_117_1",
    issued: "2000-05-29",
    page: 19,
    genre: "match_report",
    printed: { home: 2, away: 1 },
    halfTime: { home: 1, away: 0 },
    referee: "Sindre Eikrem",
    events: [
      { minute: 45, stoppage: 2, type: "goal", team: "home", player: "Trond Fredriksen" },
      { type: "yellow_card", team: "away", player: "Uten Minutt" },
      { minute: 50, type: "own_goal", team: "home" },
      { minute: 12, type: "red_card", team: "away", player: "Ola Engvik" },
      { minute: 88, type: "penalty_goal", team: "away", player: "Paolo dos Santos" },
    ],
    lineups: [],
    ...overrides,
  };
}

describe("lesing holdt opp mot seg selv", () => {
  it("godtar en lesing der målrekka går opp i resultat og pause", () => {
    // 45+2 er første omgang, selvmålet teller for laget som fikk det.
    expect(readingProblems(reading())).toEqual([]);
  });

  it("melder når målrekka ikke går opp i resultatet", () => {
    expect(readingProblems(reading({ printed: { home: 3, away: 1 } })))
      .toContain("målrekka gir 2-1, resultatet er 3-1");
  });

  it("melder når målene før pause ikke går opp i pausen", () => {
    expect(readingProblems(reading({ halfTime: { home: 0, away: 0 } })))
      .toContain("målene før pause gir 1-0, pausen er 0-0");
  });

  it("melder tilleggstid etter et minutt som ikke avslutter en omgang", () => {
    const problems = readingProblems(reading({
      printed: { home: 1, away: 0 },
      halfTime: undefined,
      events: [{ minute: 30, stoppage: 1, type: "goal", team: "home", player: "A" }],
    }));
    expect(problems).toContain("tilleggstid etter et minutt som ikke avslutter en omgang");
  });

  it("godtar et mål uten minutt når pausen kan gå opp begge veier, og fører målene i lesingens rekkefølge", () => {
    // Sandefjord–AaFK 2001: 2–2-målet står uten minutt, pausen var 2–1.
    const sandefjord = reading({
      printed: { home: 3, away: 3 },
      halfTime: { home: 2, away: 1 },
      events: [
        { minute: 7, type: "goal", team: "home", player: "Fredrik Thorsen" },
        { minute: 15, type: "goal", team: "away", player: "Tor Hogne Aarøy" },
        { minute: 38, type: "goal", team: "home", player: "Fredrik Thorsen" },
        { type: "goal", team: "away", player: "Erling Ytterland" },
        { minute: 69, type: "goal", team: "away", player: "Amund Skiri" },
        { minute: 75, type: "penalty_goal", team: "home", player: "Tom Roger Ellefsen" },
      ],
    });
    expect(readingProblems(sandefjord)).toEqual([]);
    expect(readingEvents(sandefjord, {}).map((event) => [event.minute, event.player])).toEqual([
      [7, "Fredrik Thorsen"],
      [15, "Tor Hogne Aarøy"],
      [38, "Fredrik Thorsen"],
      [undefined, "Erling Ytterland"],
      [69, "Amund Skiri"],
      [75, "Tom Roger Ellefsen"],
    ]);
    expect(readingFacts(sandefjord, {}).events).toHaveLength(6);
  });
});

describe("mål uten minutt", () => {
  // Et referat fra 1960-tallet: «Mål: Hansen 2, Olsen». Rekkefølgen i lesingen er
  // rekkefølgen målene falt, og den er alt kampfila har å ordne dem etter.
  const starters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
  const old = reading({
    printed: { home: 3, away: 0 },
    halfTime: undefined,
    events: [
      { type: "goal", team: "home", player: "Per Hansen" },
      { minute: 30, type: "yellow_card", team: "away", player: "Ola Nordmann" },
      { type: "goal", team: "home", player: "Kari Olsen" },
      { type: "yellow_card", team: "home", player: "Uten Minutt" },
      { type: "goal", team: "home", player: "Per Hansen" },
    ],
    lineups: [{ team: "home", starters, substitutes: [{ player: "L", minute: 80, replaced: "K" }, { player: "M", minute: 60, replaced: "J" }] }],
  });

  it("fører målene i lesingens rekkefølge, kortene med minutt mellom dem og byttene etterpå", () => {
    expect(readingProblems(old)).toEqual([]);
    expect(readingEvents(old, {}).map((event) => [event.minute, event.type, event.player])).toEqual([
      [undefined, "goal", "Per Hansen"],
      [30, "yellow_card", "Ola Nordmann"],
      [undefined, "goal", "Kari Olsen"],
      [undefined, "goal", "Per Hansen"],
      [60, "substitution", "M"],
      [80, "substitution", "L"],
    ]);
  });

  it("holder målene ute når lesingen holder hendelsene tilbake", () => {
    const withheld = { ...old, eventsWithheld: "målrekka er ikke bekreftet av en annen lesing" };
    expect(readingEvents(withheld, {}).map((event) => event.type)).toEqual(["substitution", "substitution"]);
  });
});

describe("resultatet avisa trykker", () => {
  it("godtar et likt resultat", () => {
    expect(printedScoreMismatch(reading(), { home: { score: 2 }, away: { score: 1 } })).toBeNull();
  });

  it("sammenligner sluttresultatet med ordinær tid pluss ekstraomgangene", () => {
    const cup = { home: { score: 3 }, away: { score: 3 }, extraTime: { home: 2, away: 0 } };
    expect(printedScoreMismatch(reading({ printed: { home: 5, away: 3 } }), cup)).toBeNull();
    expect(printedScoreMismatch(reading({ printed: { home: 3, away: 3 } }), cup)).toBe(
      "arkivet har 5-3 etter ekstraomganger, avisa 3-3",
    );
  });

  it("melder et resultat som ikke stemmer", () => {
    expect(printedScoreMismatch(reading(), { home: { score: 1 }, away: { score: 1 } })).toBe("arkivet har 1-1, avisa 2-1");
  });
});

describe("laguttaket", () => {
  const starters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "Tor Hogne Aarøy"];
  const lineups = [{ team: "away" as const, starters, substitutes: [{ player: "Joakim Austnes", minute: 74, replaced: "Tor Hogne Aarøy" }, { player: "Uten Minutt" }] }];

  it("gir byttet som hendelse når avisa sier minutt og hvem som gikk ut", () => {
    const events = readingEvents(reading({ printed: { home: 0, away: 0 }, halfTime: undefined, events: [], lineups }), {});
    expect(events).toEqual([{ minute: 74, type: "substitution", team: "away", player: "Joakim Austnes", playerOff: "Tor Hogne Aarøy" }]);
    expect(readingLineups(reading({ lineups }), { A: "Anders" })).toEqual([
      { team: "away", starters: ["Anders", ...starters.slice(1)], subs: ["Joakim Austnes", "Uten Minutt"] },
    ]);
  });

  it("melder et laguttak som ikke har elleve fra start, eller et bytte for en som ikke spilte", () => {
    const problems = readingProblems(reading({
      lineups: [{ team: "away", starters: starters.slice(1), substitutes: [{ player: "X", minute: 60, replaced: "Ukjent" }] }],
    }));
    expect(problems).toContain("10 spillere fra start for away");
    expect(problems).toContain("X erstattet Ukjent, som ikke står i laguttaket");
  });

  it("sier fra om en målscorer som ikke står i laguttaket til laget sitt", () => {
    const remarks = readingRemarks(reading({
      events: [{ minute: 10, type: "goal", team: "away", player: "Paolo dos Santos" }, { minute: 20, type: "goal", team: "away", player: "Aarøy" }],
      lineups,
    }), { "Paolo dos Santos": "Paulo dos Santos" });
    // Etternavnet alene holder: avisa skriver ofte bare «Aarøy» i målrekka.
    expect(remarks).toEqual(["Paulo dos Santos (goal) står ikke i laguttaket"]);
  });
});

describe("fra lesing til kampfil", () => {
  it("tar med hendelser med minutt, i rekkefølge, med navnene arkivet bruker", () => {
    const events = readingEvents(reading(), { "Paolo dos Santos": "Paulo dos Santos" });
    expect(events.map((event) => [event.minute, event.stoppage, event.type, event.player])).toEqual([
      [12, undefined, "red_card", "Ola Engvik"],
      [45, 2, "goal", "Trond Fredriksen"],
      [50, undefined, "own_goal", undefined],
      [88, undefined, "penalty_goal", "Paulo dos Santos"],
    ]);
  });

  it("lenker siden i viseren, som teller fra 0", () => {
    expect(readingUrl(reading())).toBe("https://www.nb.no/items/5b04ea0ac8e3f6e7608e029a6fb7cc5b?page=18");
  });

  it("fører ikke omtrentlig tilskuertall som tilskuertall", () => {
    expect(readingFacts(reading({ attendanceApprox: 500 }), {}).attendance).toBeUndefined();
  });

  it("holder mål og kort tilbake når lesingen ber om det, men fører resten", () => {
    // Lesingen må fortsatt gå opp i seg selv: det er målscorerne som ikke er
    // bekreftet av en annen lesing, ikke resultatet.
    const withheld = reading({ eventsWithheld: "Jev navnga ingen målscorer i referatet." });
    expect(readingProblems(withheld)).toEqual([]);
    const facts = readingFacts(withheld, {});
    expect(facts.events).toBeUndefined();
    expect(facts.referee).toBe("Sindre Eikrem");
    expect(facts.homeHalfTime).toBe(1);
  });

  it("lar et mål uten navn stå i en lesing som holder målene tilbake", () => {
    // Moss Dagblad 18.5.1976 gir minuttet for Aalesunds mål, men ikke målscoreren.
    const nameless = { printed: { home: 1, away: 0 }, halfTime: undefined, events: [{ minute: 20, type: "goal" as const, team: "home" as const }] };
    expect(readingProblems(reading(nameless))).toContain("mål uten målscorer");
    expect(readingProblems(reading({ ...nameless, eventsWithheld: "Boksen navngir ikke målscoreren." }))).toEqual([]);
  });

  it("fører byttene fra laguttaket selv om mål og kort holdes tilbake", () => {
    const starters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
    const withheld = reading({
      eventsWithheld: "Ikke bekreftet.",
      lineups: [{ team: "home", starters, substitutes: [{ player: "L", minute: 70, replaced: "K" }] }],
    });
    expect(readingEvents(withheld, {})).toEqual([
      { minute: 70, type: "substitution", team: "home", player: "L", playerOff: "K" },
    ]);
  });
});

describe("loggen", () => {
  it("avviser samme kamp lest to ganger", () => {
    const ledger = {
      contract: "nb-facsimile-readings@1",
      newspaper: "Sunnmørsposten",
      providerId: "nasjonalbiblioteket",
      readAt: "2026-12-07",
      access: "Innlogget tilgang.",
      readings: [reading(), reading()],
    };
    expect(facsimileReadings.safeParse(ledger).success).toBe(false);
  });

  it("fører gjennomgangen og regner avisa som lukket når lesefila ikke sier noe annet", () => {
    const ledger = facsimileReadings.parse({
      contract: "nb-facsimile-readings@1",
      newspaper: "Sunnmørsposten",
      providerId: "nasjonalbiblioteket",
      readAt: "2026-12-07",
      access: "Innlogget tilgang.",
      readings: [reading()],
    });
    expect(ledger.reviewLog).toBe(true);
    expect(ledger.openAccess).toBe(false);
  });
});

describe("gjennomgangsloggen", () => {
  const text = [
    "contract: newspaper-enrichment-reviews@2",
    "entries:",
    "  - matchId: 1999-01-01-a",
    "    status: ocr_correlated",
    "    genres: &a1",
    "      - match_report",
    "    note: første",
    "  - matchId: 2001-01-01-c",
    "    status: not_found",
    "    genres: *a1",
    "",
  ].join("\n");
  const entry = reviewEntry(reading({ matchId: "2000-05-28-b" }), "Sunnmørsposten", "AaFK–Orkla", ["events"], 3);

  it("legger en ny kamp inn på plass og lar resten stå urørt", () => {
    const out = upsertReviews(text, [entry]);
    expect(parse(out).entries.map((item: { matchId: string }) => item.matchId))
      .toEqual(["1999-01-01-a", "2000-05-28-b", "2001-01-01-c"]);
    // Ankeret som en annen kommando skrev, står der fortsatt.
    expect(out).toContain("genres: &a1");
    expect(out).toContain("genres: *a1");
  });

  it("bytter ut en eldre gjennomgang av samme kamp", () => {
    const again = upsertReviews(upsertReviews(text, [entry]), [{ ...entry, newEvents: 4 }]);
    const entries = parse(again).entries as Array<{ matchId: string; newEvents?: number }>;
    expect(entries).toHaveLength(3);
    expect(entries.find((item) => item.matchId === "2000-05-28-b")?.newEvents).toBe(4);
  });

  it("beholder det første kjøring fylte når samme utgave leses inn en gang til", () => {
    const first = upsertReviews(text, [{ ...entry, fieldsAdded: ["events", "referee"], newEvents: 3, newPlayers: 28 }]);
    const again = upsertReviews(first, [{ ...entry, fieldsAdded: ["venueId"], newEvents: 0, newPlayers: 0 }]);
    const item = (parse(again).entries as Array<{ matchId: string; fieldsAdded: string[]; newEvents: number; newPlayers: number }>)
      .find((candidate) => candidate.matchId === "2000-05-28-b")!;
    expect(item.fieldsAdded).toEqual(["events", "referee", "venueId"]);
    expect(item.newEvents).toBe(3);
    expect(item.newPlayers).toBe(28);
  });

  it("gir bare «high» til det et menneske har lest eller kontrollert", () => {
    const by = (reader: "assistant" | "human", checkedByHuman: boolean) =>
      reviewEntry(reading(), "Sunnmørsposten", "AaFK–Orkla", [], 0, 0, false, { reader, checkedByHuman });
    expect(by("assistant", false).confidence).toBe("medium");
    expect(by("assistant", false).evidenceIssues[0]!.confidence).toBe("medium");
    expect(by("assistant", false).note).toContain("ikke kontrollert av et menneske");
    expect(by("assistant", true).confidence).toBe("high");
    expect(by("human", false).confidence).toBe("high");
    // Uten opplysning om hvem som leste, er det forsiktige valget en assistent.
    expect(reviewEntry(reading(), "Sunnmørsposten", "AaFK–Orkla", [], 0).confidence).toBe("medium");
  });

  it("fører faksimilelesingen slik statusen regner en kamp som ferdig", () => {
    expect(entry).toMatchObject({
      status: "ocr_correlated",
      reviewMethod: "facsimile",
      facsimileReviewed: true,
      canonicalLinked: true,
      issued: "2000-05-29",
      page: "19",
      genres: ["match_report"],
      newEvents: 3,
    });
    expect(entry.note.length).toBeLessThanOrEqual(500);
    expect(entry.note).toContain("med innlogget tilgang");
  });

  it("sier at avisa er åpen når lesingen ikke krevde innlogget tilgang", () => {
    const entry = reviewEntry(reading(), "Tidens Krav", "KFK–Aalesund", [], 0, 0, true);
    expect(entry.note).toContain("der avisa er åpen for alle");
    expect(entry.note).not.toContain("innlogget");
  });
});
