import { describe, expect, it } from "vitest";
import type { Archive } from "@aafkstats/schema/load";
import { matchesDue, ongoingLeagues, plannedMatches, sourceForDue, sourceSeason, sourcesToWrite } from "../src/etter-kamp.js";
import type { ReconcilePlan } from "../src/reconcile.js";
import type { SourceMatch } from "../src/types.js";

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

describe("sourceSeason", () => {
  // Fra 2025 spilles NM fra høst til vår, og FotMob kaller sesongen «2026/2027».
  // Ber vi om «2026», svarer kilden med en annen sesong, og cupkampen blir
  // stående uten resultat. Kristiansund 28. oktober 2026 sto slik i 56 dager.
  it("ber om begge årene for en cup som går over nyttår", () => {
    expect(sourceSeason("national_cup", 2026, ["2026-10-28"])).toBe("2026/2027");
    expect(sourceSeason("national_cup", 2026, ["2027-03-07"])).toBe("2026/2027");
  });

  it("lar en cup som ble spilt om våren, stå med ett år", () => {
    expect(sourceSeason("national_cup", 2025, ["2025-05-20"])).toBeUndefined();
  });

  it("rører ikke serien", () => {
    expect(sourceSeason("league", 2026, ["2026-10-31"])).toBeUndefined();
  });
});

describe("sourcesToWrite", () => {
  const base = archive([]);
  const withIds = (matches: ReturnType<typeof match>[]): Archive => ({
    ...archive(matches),
    clubs: base.clubs.map((club) => ({ ...club, aliases: { fotmob: club.id === "aalesunds-fk" ? "8404" : "8448" } })),
  });
  const source = (extra: Partial<SourceMatch>): SourceMatch => ({
    externalId: "1", date: "2026-08-09", kickoff: "16:30", status: "scheduled", season: 2026,
    home: { externalId: "8448", name: "Hamarkameratene" }, away: { externalId: "8404", name: "Aalesund" },
    competitionExternalId: "59", competitionName: "Eliteserien", fields: [], ...extra,
  });
  const chosen = (stored: ReturnType<typeof match>, extra: Partial<SourceMatch>) =>
    sourcesToWrite(withIds([stored]), "eliteserien", [source(extra)]).length === 1;
  const fixture = (extra: object = {}) => ({ ...match("2026-08-09", "scheduled"), aliases: { fotmob: "1" }, ...extra });

  it("tar med kampen som er ferdigspilt", () => {
    expect(chosen(fixture(), { status: "played", homeScore: 1, awayScore: 1 })).toBe(true);
  });

  it("tar med kampen som er flyttet", () => {
    expect(chosen(fixture(), { date: "2026-08-10" })).toBe(true);
  });

  it("tar med et avspark som er endret", () => {
    expect(chosen(fixture({ kickoff: "14:30" }), {})).toBe(true);
  });

  it("lar en uendret kamp ligge", () => {
    expect(chosen(fixture({ kickoff: "16:30" }), {})).toBe(false);
  });

  it("henter ikke et foreløpig avspark til en kamp arkivet ikke har tid på", () => {
    // Runde 11 til 30 i 2027 har ingen tid før NFF tar ut kampene. FotMob setter
    // 16:30 på alle sammen, og det ser ut som en opplysning uten å være det.
    expect(chosen(fixture(), {})).toBe(false);
  });

  it("kjenner igjen en kamp uten kilde-ID på lagene", () => {
    expect(chosen(fixture({ aliases: { "fotball-no": "7" } }), {})).toBe(false);
  });

  it("avgjør ikke et avspark kildene er uenige om", () => {
    const conflicts = [{ field: "kickoff", values: [], resolved: false }];
    expect(chosen(fixture({ kickoff: "15:00", conflicts }), {})).toBe(false);
  });

  it("lar en spilt kamp være i fred", () => {
    expect(chosen({ ...match("2026-08-09", "played"), aliases: { fotmob: "1" } } as never, { status: "played", homeScore: 2, awayScore: 2 })).toBe(false);
  });

  it("tar med en kamp arkivet ikke kjenner", () => {
    expect(chosen(match("2026-05-01", "scheduled", "sk-brann"), {})).toBe(true);
  });
});
