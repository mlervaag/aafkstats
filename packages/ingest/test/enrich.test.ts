import { describe, expect, it } from "vitest";
import type { Archive } from "@aafkstats/schema/load";
import {
  compareGoals,
  goalLine,
  newEnrichmentReport,
  planEnrichment,
  sameNameWrittenDifferently,
} from "../src/enrich.js";
import type { ArchiveMatch } from "../src/enrich.js";

const archive = {
  venues: [
    { id: "kramyra-stadion", name: "Kråmyra stadion", names: [] },
    { id: "color-line-stadion", name: "Color Line Stadion", names: [] },
  ],
} as unknown as Archive;

function match(overrides: Partial<ArchiveMatch> = {}): ArchiveMatch {
  return {
    id: "2007-05-07-aalesunds-fk-lillestrom",
    file: "seasons/2007/matches/2007-05-07-aalesunds-fk-lillestrom.yaml",
    home: { clubId: "aalesunds-fk", score: 1, halfTimeScore: null },
    away: { clubId: "lillestrom", score: 3, halfTimeScore: null },
    events: [],
    conflicts: [],
    providers: [],
    ...overrides,
  } as unknown as ArchiveMatch;
}

const apply = (target: ArchiveMatch, plan: ReturnType<typeof planEnrichment>) => {
  const copy = structuredClone(target);
  plan!.apply(copy);
  return copy;
};

describe("planEnrichment", () => {
  it("fyller tomme felt og sier hvilke", () => {
    const target = match();
    const plan = planEnrichment(
      archive, target,
      { homeHalfTime: 0, awayHalfTime: 3, venue: "Color Line stadion", attendance: 10308, referee: "Kjell Alseth" },
      "http://kilde", "RSSSF", newEnrichmentReport(), "rsssf",
    );
    expect(plan!.fields).toEqual(["home.halfTimeScore", "away.halfTimeScore", "venueId", "attendance", "referee"]);
    expect(apply(target, plan)).toMatchObject({
      home: { halfTimeScore: 0 }, away: { halfTimeScore: 3 },
      venueId: "color-line-stadion", attendance: 10308, referee: "Kjell Alseth",
    });
  });

  it("rører ikke et felt som har en verdi", () => {
    const target = match({ attendance: 10308, referee: "Kjell Alseth" } as Partial<ArchiveMatch>);
    const plan = planEnrichment(archive, target, { attendance: 10308, referee: "Kjell Alseth" }, "u", "RSSSF", newEnrichmentReport(), "rsssf");
    expect(plan).toBeUndefined();
  });

  it("finner banen selv om kilden dropper ordet stadion", () => {
    const plan = planEnrichment(archive, match(), { venue: "Kråmyra" }, "u", "RSSSF", newEnrichmentReport(), "rsssf");
    expect(plan!.fields).toEqual(["venueId"]);
  });

  it("lister en ukjent bane i stedet for å opprette den", () => {
    const report = newEnrichmentReport();
    expect(planEnrichment(archive, match(), { venue: "Åråsen stadion" }, "u", "RSSSF", report, "rsssf")).toBeUndefined();
    expect(report.unknownVenues.get("Åråsen stadion")).toBe(1);
  });

  it("lar hendelser fra en annen kilde stå", () => {
    const target = match({ events: [{ minute: 1, type: "goal", team: "home" }] } as Partial<ArchiveMatch>);
    const plan = planEnrichment(archive, target, { events: [{ minute: 2, type: "goal", team: "away" }] }, "u", "RSSSF", newEnrichmentReport(), "rsssf");
    expect(plan).toBeUndefined();
  });

  it("fører uenighet om dommer som uavgjort konflikt, uten å bytte verdi", () => {
    const target = match({
      referee: "Tom Harald Hagen",
      providers: [{ providerId: "rsssf", url: "http://rsssf", retrievedAt: "2026-12-06", fields: ["referee"] }],
    } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    const plan = planEnrichment(archive, target, { referee: "Tommy Skjerven" }, "u", "Wikipedia", report, "wikipedia");
    expect(plan!.fields).toEqual([]);
    expect(plan!.conflictFields).toEqual(["referee"]);
    const after = apply(target, plan);
    expect(after.referee).toBe("Tom Harald Hagen");
    expect(after.conflicts).toEqual([expect.objectContaining({
      field: "referee",
      decision: "unresolved",
      values: [
        { value: "Tom Harald Hagen", providerId: "rsssf" },
        { value: "Tommy Skjerven", providerId: "wikipedia" },
      ],
    })]);
    expect(report.conflicts).toHaveLength(1);
  });

  it("legger en tredje verdi til konflikten som finnes", () => {
    const target = match({
      attendance: 7362,
      providers: [{ providerId: "fotmob", url: "http://f", retrievedAt: "2026-08-03", fields: ["attendance"] }],
      conflicts: [{
        field: "attendance", resolved: false, decision: "unresolved", locked: false,
        values: [{ value: 7362, providerId: "fotmob" }, { value: 7365, providerId: "rsssf" }],
      }],
    } as Partial<ArchiveMatch>);
    const plan = planEnrichment(archive, target, { attendance: 7355 }, "u", "Wikipedia", newEnrichmentReport(), "wikipedia");
    expect(apply(target, plan).conflicts[0]!.values.map((entry) => entry.value)).toEqual([7362, 7365, 7355]);
    // Samme verdi en gang til er ikke en ny uenighet.
    const again = planEnrichment(archive, target, { attendance: 7365 }, "u", "RSSSF", newEnrichmentReport(), "rsssf");
    expect(again).toBeUndefined();
  });

  it("åpner ikke en avgjort konflikt på nytt når kilden leses igjen", () => {
    const target = match({
      attendance: 7362,
      providers: [{ providerId: "fotmob", url: "http://f", retrievedAt: "2026-08-03", fields: ["attendance"] }],
      conflicts: [{
        field: "attendance", resolved: true, decision: "independent_source", locked: false,
        chosen: 7362, chosenProviderId: "fotmob", decidedAt: "2026-12-07", reason: "En tredje kilde sier 7362.",
        values: [{ value: 7362, providerId: "fotmob" }, { value: 7365, providerId: "rsssf" }],
      }],
    } as Partial<ArchiveMatch>);
    expect(planEnrichment(archive, target, { attendance: 7365 }, "u", "RSSSF", newEnrichmentReport(), "rsssf")).toBeUndefined();
  });

  it("fører uenighet mellom to aviser hos samme leverandør, med dokumentet på hver verdi", () => {
    const target = match({
      attendance: 4447,
      providers: [{ providerId: "nasjonalbiblioteket", url: "https://www.nb.no/items/a?page=36", retrievedAt: "2026-12-07", fields: ["attendance"] }],
    } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    const url = "https://www.nb.no/items/b?page=16";
    const plan = planEnrichment(archive, target, { attendance: 4477 }, url, "Sunnmørsposten", report, "nasjonalbiblioteket");
    expect(plan!.conflictFields).toEqual(["attendance"]);
    const after = apply(target, plan);
    expect(after.attendance).toBe(4447);
    expect(after.conflicts[0]!.values).toEqual([
      { value: 4447, providerId: "nasjonalbiblioteket", note: "https://www.nb.no/items/a?page=36" },
      { value: 4477, providerId: "nasjonalbiblioteket", note: `Sunnmørsposten: ${url}` },
    ]);
    // Samme dokument lest en gang til er ingen uenighet med seg selv.
    const same = planEnrichment(archive, target, { attendance: 4477 }, "https://www.nb.no/items/a?page=36", "Dagsavisen", newEnrichmentReport(), "nasjonalbiblioteket");
    expect(same).toBeUndefined();
  });

  it("fører uenighet om målscorer som konflikt, og lar målrekka som står, stå", () => {
    const events = [
      { minute: 9, type: "goal", team: "home", player: "Jon Kenneth Svendsen" },
      { minute: 90, type: "goal", team: "away", player: "Erling Ytterland" },
    ];
    const target = match({
      events,
      providers: [{ providerId: "nasjonalbiblioteket", url: "https://www.nb.no/items/a?page=30", retrievedAt: "2026-12-07", fields: ["events"] }],
    } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    const incoming = [
      { minute: 10, type: "goal", team: "home", player: "Garret Kusch" },
      { minute: 90, stoppage: 4, type: "goal", team: "away", player: "Erling Ytterland" },
    ] as ArchiveMatch["events"];
    const plan = planEnrichment(archive, target, { events: incoming }, "https://www.nb.no/items/b?page=16", "Sunnmørsposten", report, "nasjonalbiblioteket");
    expect(plan!.fields).toEqual([]);
    expect(plan!.conflictFields).toEqual(["events"]);
    const after = apply(target, plan);
    expect(after.events).toEqual(events);
    expect(after.conflicts[0]).toMatchObject({
      field: "events",
      decision: "unresolved",
      values: [
        { value: "9 Jon Kenneth Svendsen (h), 90 Erling Ytterland (b)" },
        { value: "10 Garret Kusch (h), 90+4 Erling Ytterland (b)" },
      ],
    });
  });

  it("fører ikke målrekka som konflikt når enkeltmålene alt er ført som konflikter", () => {
    const target = match({
      events: [{ minute: 33, type: "penalty_goal", team: "home", player: "Bård Karlsen" }],
      providers: [{ providerId: "nasjonalbiblioteket", url: "https://www.nb.no/items/a?page=30", retrievedAt: "2026-12-07", fields: ["events"] }],
      conflicts: [{
        field: "events[0].type", resolved: true, decision: "independent_source", locked: false,
        chosen: "penalty_goal", chosenProviderId: "nasjonalbiblioteket", decidedAt: "2026-12-07", reason: "En tredje avis fører straffe.",
        values: [{ value: "goal", providerId: "nasjonalbiblioteket" }, { value: "penalty_goal", providerId: "nasjonalbiblioteket" }],
      }],
    } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    const incoming = [{ minute: 34, type: "goal", team: "home", player: "Bård Karlsen" }] as ArchiveMatch["events"];
    expect(planEnrichment(archive, target, { events: incoming }, "https://www.nb.no/items/b?page=16", "Sunnmørsposten", report, "nasjonalbiblioteket")).toBeUndefined();
    expect(report.conflicts).toHaveLength(1);
  });

  it("melder minuttavvik uten å føre konflikt", () => {
    const target = match({
      events: [{ minute: 66, type: "goal", team: "away", player: "Hans Jørgen Andersen" }],
      providers: [{ providerId: "rsssf", url: "http://rsssf", retrievedAt: "2026-12-06", fields: ["events"] }],
    } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    const incoming = [{ minute: 68, type: "goal", team: "away", player: "Hans J. Andersen" }] as ArchiveMatch["events"];
    expect(planEnrichment(archive, target, { events: incoming }, "u", "Sunnmørsposten", report, "nasjonalbiblioteket")).toBeUndefined();
    expect(report.minutes).toHaveLength(1);
    expect(report.conflicts).toHaveLength(0);
  });

  it("skiller straffe, selvmål, antall mål og lag fra rene minuttavvik", () => {
    const goal = (minute: number, player: string, team = "home", type = "goal") =>
      ({ minute, type, team, player }) as ArchiveMatch["events"][number];
    expect(compareGoals([goal(10, "A B")], [goal(10, "A B")])).toBe("same");
    expect(compareGoals([goal(10, "A B")], [goal(12, "A B")])).toBe("minute");
    expect(compareGoals([goal(10, "A B")], [goal(10, "A B", "home", "penalty_goal")])).toBe("scorer");
    expect(compareGoals([goal(10, "A B")], [goal(10, "A B", "away")])).toBe("scorer");
    expect(compareGoals([goal(10, "A B")], [goal(10, "A B"), goal(80, "C D")])).toBe("scorer");
    expect(compareGoals([goal(10, "Kim André Hansen")], [goal(10, "Ole Hansen")])).toBe("scorer");
    expect(compareGoals([goal(6, "Haraldur Freyr Guðmundsson")], [goal(6, "Haraldur Gudmundsson")])).toBe("same");
    expect(compareGoals([goal(70, "Abdoulaye Mbaye")], [goal(70, "Abdoulaye M'Baye")])).toBe("same");
    // Avisa dropper det andre etternavnet; et annet etternavn er en annen spiller.
    expect(compareGoals([goal(45, "Pablo Herrera Barrantes")], [goal(45, "Pablo Herrera")])).toBe("same");
    expect(compareGoals([goal(45, "Pablo Herrera")], [goal(45, "Pablo Barrantes")])).toBe("scorer");
    // Et etternavn alene mangler fornavnet, men er ikke en annen spiller.
    expect(compareGoals([goal(90, "Tenden", "home", "penalty_goal")], [goal(90, "Steinar Tenden", "home", "penalty_goal")])).toBe("same");
    expect(compareGoals([goal(105, "Gjesdal")], [goal(105, "Jon-Peder Gjesdal")])).toBe("same");
    expect(compareGoals([goal(61, "Lubieniecki", "away", "own_goal")], [goal(60, "Lukasz Nadolski", "away", "own_goal")])).toBe("scorer");
    expect(compareGoals([goal(45, "Herrera")], [goal(45, "Herrera Barrantes")])).toBe("scorer");
    // Et selvmål uten navn hos den ene er ikke en uenighet om hvem som scoret.
    expect(compareGoals(
      [{ minute: 40, type: "own_goal", team: "home" } as ArchiveMatch["events"][number]],
      [goal(39, "Arve Walde", "home", "own_goal")],
    )).toBe("minute");
    // Kort teller ikke med i målrekka.
    expect(goalLine([goal(10, "A B", "away", "penalty_goal"), { minute: 20, type: "yellow_card", team: "home", player: "X" } as ArchiveMatch["events"][number]]))
      .toBe("10 str. A B (b)");
  });

  it("fører ikke konflikt når ingen vet hvem som sa det som står der", () => {
    const target = match({ attendance: 11000 } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    expect(planEnrichment(archive, target, { attendance: 9667 }, "u", "RSSSF", report, "rsssf")).toBeUndefined();
    expect(report.conflicts).toHaveLength(1);
  });

  it("melder en annen skrivemåte som skrivemåte, ikke som konflikt", () => {
    const target = match({
      referee: "Trond Ivar Doevle",
      providers: [{ providerId: "fotmob", url: "http://f", retrievedAt: "2026-08-03", fields: ["referee"] }],
    } as Partial<ArchiveMatch>);
    const report = newEnrichmentReport();
    expect(planEnrichment(archive, target, { referee: "Trond Ivar Døvle" }, "u", "RSSSF", report, "rsssf")).toBeUndefined();
    expect(report.spellings).toHaveLength(1);
    expect(report.conflicts).toHaveLength(0);
  });
});

describe("sameNameWrittenDifferently", () => {
  it("kjenner igjen samme navn skrevet ulikt", () => {
    expect(sameNameWrittenDifferently("Trond Ivar Doevle", "Trond Ivar Døvle")).toBe(true);
    expect(sameNameWrittenDifferently("Svein-Erik Edvardsen", "Svein Erik Edvartsen")).toBe(true);
    expect(sameNameWrittenDifferently("Sivert Oeksnes Amland", "Sivert Amland")).toBe(true);
    expect(sameNameWrittenDifferently("Tor Hansen", "Tore Hansen")).toBe(true);
  });

  it("holder to dommere fra hverandre", () => {
    expect(sameNameWrittenDifferently("Ken Henry Johnsen", "Kim André Johnsen")).toBe(false);
    expect(sameNameWrittenDifferently("Tom Harald Hagen", "Tommy Skjerven")).toBe(false);
    expect(sameNameWrittenDifferently("Terje Hauge", "Per Ivar Staberg")).toBe(false);
  });
});
