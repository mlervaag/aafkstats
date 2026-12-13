import { describe, expect, it } from "vitest";
import type { Archive } from "@aafkstats/schema/load";
import { matchesDue, ongoingLeagues, plannedMatches, sourceForDue, splitRound } from "../src/etter-kamp.js";
import type { ReconcilePlan } from "../src/reconcile.js";

function match(date: string, status: "played" | "scheduled" | "postponed", opponent = "hamarkameratene") {
  return {
    id: `${date}-${opponent}-aalesunds-fk`, date, dateConfidence: "exact" as const, status,
    competition: { id: "eliteserien", season: 2026, stage: "regular_season" as const },
    home: { clubId: opponent, score: null, halfTimeScore: null },
    away: { clubId: "aalesunds-fk", score: null, halfTimeScore: null },
    neutralVenue: false, events: [], externalReports: [], providers: [], sources: [],
    confidence: "probable" as const, conflicts: [], tags: [], aliases: {}, manual: [],
    file: `${date}.yaml`,
  };
}

function archive(matches: ReturnType<typeof match>[]): Archive {
  return {
    clubs: [
      { id: "aalesunds-fk", name: "Aalesunds FK", names: [], country: "NO", aliases: {} },
      { id: "hamarkameratene", name: "Hamarkameratene", names: [], country: "NO", aliases: {} },
    ],
    matches,
    competitions: [
      { id: "eliteserien", name: "Eliteserien", names: [], type: "league", country: "NO", aliases: { fotmob: "59" } },
    ],
    venues: [], providers: [], seasons: [], observations: [], standings: [], people: [],
    contributions: [], sources: [], issues: [],
  } as unknown as Archive;
}

describe("matchesDue", () => {
  it("tar med kampen som ble spilt i dag", () => {
    // Rutinen kjøres om kvelden etter kampen. Et strengt «før i dag» ville gjort
    // nettopp den kjøringen tom, som er den ene kjøringen den finnes for.
    const due = matchesDue(archive([match("2026-08-09", "scheduled")]), "2026-08-09");
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ date: "2026-08-09", opponent: "Hamarkameratene", competitionName: "Eliteserien" });
  });

  it("lar kamper fram i tid stå", () => {
    expect(matchesDue(archive([match("2026-08-16", "scheduled")]), "2026-08-09")).toEqual([]);
  });

  it("bryr seg ikke om kamper arkivet allerede har resultatet for", () => {
    expect(matchesDue(archive([match("2026-08-09", "played")]), "2026-08-09")).toEqual([]);
  });

  it("spør fortsatt etter en kamp som er utsatt", () => {
    // Kilden meldte kampen som utsatt, og arkivet førte det. Den er like lite
    // spilt som før, og må fortsatt stå i etterslepet til kilden har et utfall.
    const due = matchesDue(archive([match("2026-08-09", "postponed")]), "2026-08-12");
    expect(due.map((entry) => entry.date)).toEqual(["2026-08-09"]);
  });

  it("tar med etterslep, ikke bare gårsdagen", () => {
    // Kjøres rutinen først en uke senere, skal alt som står igjen bli med.
    const due = matchesDue(
      archive([match("2026-08-02", "scheduled", "viking"), match("2026-08-09", "scheduled")]),
      "2026-08-12",
    );
    expect(due.map((entry) => entry.date)).toEqual(["2026-08-02", "2026-08-09"]);
  });

  it("navngir motstanderen uansett hvilken side AaFK spilte på", () => {
    const home = match("2026-08-09", "scheduled");
    home.home = { clubId: "aalesunds-fk", score: null, halfTimeScore: null };
    home.away = { clubId: "hamarkameratene", score: null, halfTimeScore: null };
    expect(matchesDue(archive([home]), "2026-08-09")[0]?.opponent).toBe("Hamarkameratene");
  });
});

describe("sourceForDue", () => {
  const due = (extra: Partial<{ externalId: string }> = {}) => matchesDue(
    archive([{ ...match("2026-08-29", "scheduled", "viking"), aliases: extra.externalId ? { fotmob: extra.externalId } : {} }]),
    "2026-08-30",
  )[0]!;

  it("finner kampen kilden har flyttet til en annen dato", () => {
    // Viking–AaFK sto til 29. august 2026 og ble spilt den 30. Rutinen kjørt
    // kvelden etter kampen meldte «ikke sluttresultat ennå», fordi den bare så
    // etter kildens kamp på arkivets dato.
    const sources = [
      { externalId: "5104991", date: "2026-08-30" },
      { externalId: "5104999", date: "2026-09-04" },
    ];
    expect(sourceForDue(due({ externalId: "5104991" }), sources)).toEqual(sources[0]);
  });

  it("faller tilbake på datoen for en kamp arkivet ikke har kilde-ID på", () => {
    const sources = [{ externalId: "5104991", date: "2026-08-29" }];
    expect(sourceForDue(due(), sources)).toEqual(sources[0]);
  });

  it("sier fra seg når kilden ikke har kampen ennå", () => {
    expect(sourceForDue(due({ externalId: "5104991" }), [{ externalId: "5104999", date: "2026-09-04" }])).toBeUndefined();
  });
});

describe("splitRound", () => {
  // Kilden gir hele sesongen: kampene arkivet har fra før, kampen som ble
  // spilt i dag, og kampene som gjenstår.
  const season = [
    { externalId: "5105061", date: "2026-11-29", status: "played", homeScore: 4 },
    { externalId: "5105066", date: "2026-12-05", status: "played", homeScore: 1 },
    { externalId: "5105074", date: "2026-12-13", status: "played", homeScore: 0 },
    { externalId: "5105080", date: "2026-12-20", status: "scheduled" },
  ];
  const waiting = (date: string, externalId: string) => matchesDue(
    archive([{ ...match(date, "scheduled", "sk-brann"), aliases: { fotmob: externalId } }]),
    date,
  )[0]!;

  it("gir bare kampen arkivet ventet på, ikke resten av sesongen", () => {
    // 2026-12-13 sendte rutinen alle 30 kampene i sesongen videre til
    // skrivingen. 29 gamle kamper fikk ny hentedato, observasjonene deres mistet
    // detaljene, og to kamper mistet tilskuertall som var ført inn for hånd.
    const brann = waiting("2026-12-13", "5105074");
    const { played, notYet } = splitRound([brann], season);
    expect(played.map(({ source }) => source.externalId)).toEqual(["5105074"]);
    expect(played[0]!.due).toBe(brann);
    expect(notYet).toEqual([]);
  });

  it("holder igjen en kamp kilden ikke har sluttresultat for", () => {
    const later = waiting("2026-12-20", "5105080");
    expect(splitRound([later], season)).toEqual({ played: [], notYet: [later] });
  });

  it("regner ikke en ferdig status uten resultat som spilt", () => {
    const brann = waiting("2026-12-13", "5105074");
    const utenResultat = [{ externalId: "5105074", date: "2026-12-13", status: "played" }];
    expect(splitRound([brann], utenResultat)).toEqual({ played: [], notYet: [brann] });
  });

  it("holder igjen kampen når kilden ikke har den i det hele tatt", () => {
    const brann = waiting("2026-12-13", "5105074");
    expect(splitRound([brann], [])).toEqual({ played: [], notYet: [brann] });
  });
});

describe("ongoingLeagues", () => {
  it("finner seriesesongen som fortsatt har kamper igjen", () => {
    const leagues = ongoingLeagues(archive([match("2026-08-16", "scheduled")]));
    expect(leagues).toEqual([
      { competitionId: "eliteserien", competitionName: "Eliteserien", season: 2026, leagueId: "59" },
    ]);
  });

  it("tar med sesongen selv når AaFK ikke har noe uspilt etterslep", () => {
    // Dette er hele poenget: tabellen flytter seg av andre lags kamper. Søndagen
    // dette ble skrevet falt AaFK en plass en time etter at vår egen kamp var
    // hentet, fordi to andre lag spilte.
    const matches = [match("2026-08-09", "played"), match("2026-08-16", "scheduled")];
    expect(matchesDue(archive(matches), "2026-08-09")).toEqual([]);
    expect(ongoingLeagues(archive(matches))).toHaveLength(1);
  });

  it("holder sesongen åpen så lenge en kamp står som utsatt", () => {
    // Er sesongens siste kamp utsatt, flytter tabellen seg fortsatt den dagen
    // den blir spilt.
    const leagues = ongoingLeagues(archive([match("2026-08-02", "played"), match("2026-08-09", "postponed")]));
    expect(leagues).toHaveLength(1);
  });

  it("slutter av seg selv når siste runde er spilt", () => {
    // Ingen kamper igjen på terminlista, ingen tabell som kan bevege seg.
    expect(ongoingLeagues(archive([match("2026-08-09", "played")]))).toEqual([]);
  });

  it("hopper over en konkurranse uten fotmob-ID framfor å gjette", () => {
    const state = archive([match("2026-08-16", "scheduled")]);
    (state.competitions[0] as { aliases: Record<string, string> }).aliases = {};
    expect(ongoingLeagues(state)).toEqual([]);
  });
});

describe("plannedMatches", () => {
  const played = match("2026-08-09", "played");

  it("plukker kampene ut av skriveplanen, og lar klubb- og observasjonsfiler ligge", () => {
    const plan = {
      files: [
        { relativePath: "clubs/hamarkameratene.yaml", value: { id: "hamarkameratene" }, action: "update" },
        { relativePath: "seasons/2026/matches/2026-08-09.yaml", value: played, action: "update" },
        { relativePath: "observations/fotmob/2026-08-09.yaml", value: { id: "obs" }, action: "create" },
      ],
      removed: [], issues: [], skipped: [], summary: {},
    } as unknown as ReconcilePlan;

    expect(plannedMatches([plan])).toEqual([played]);
  });

  it("samler kampene fra alle divisjonene runden gjaldt", () => {
    const cup = match("2026-08-13", "played", "sk-brann");
    const plans = [
      { files: [{ relativePath: "seasons/2026/matches/a.yaml", value: played, action: "update" }] },
      { files: [{ relativePath: "seasons/2026/matches/b.yaml", value: cup, action: "create" }] },
    ] as unknown as ReconcilePlan[];

    expect(plannedMatches(plans).map((entry) => entry.id)).toEqual([played.id, cup.id]);
  });

  it("er tom når ingenting skal skrives", () => {
    expect(plannedMatches([])).toEqual([]);
  });
});
