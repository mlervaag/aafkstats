import { describe, expect, it } from "vitest";
import { match } from "../src/match.js";
import type { Match } from "../src/match.js";
import { person } from "../src/person.js";
import type { Person } from "../src/person.js";
import { eventStaffRole, ourEventPeople, unlinkedScorers } from "../src/event-people.js";
import type { Archive } from "../src/load.js";

function makeMatch(overrides: Record<string, unknown> = {}): Match & { file: string } {
  const parsed = match.parse({
    id: "1958-05-01-aalesunds-fk-hodd",
    date: "1958-05-01",
    status: "played",
    competition: { id: "landsdelsserien", season: 1958 },
    home: { clubId: "aalesunds-fk", score: 3 },
    away: { clubId: "hodd", score: 1 },
    ...overrides,
  });
  return { ...parsed, file: `seasons/${parsed.competition.season}/matches/${parsed.id}.yaml` };
}

function makePerson(overrides: Record<string, unknown> = {}): Person {
  return person.parse({ id: "arne-finsnes", name: "Arne Finsnes", ...overrides });
}

const archive = (matches: (Match & { file: string })[], people: Person[] = []) =>
  ({ matches, people }) as unknown as Archive;

describe("ourEventPeople", () => {
  it("tar med våre målscorere og målgivere, ikke motstanderens", () => {
    const m = makeMatch({
      events: [
        { type: "goal", team: "home", player: "Arne Finsnes", assist: "Kjell Iversen" },
        { type: "goal", team: "away", player: "Ola Hødding" },
      ],
    });
    expect(ourEventPeople(m).map((e) => [e.field, e.name])).toEqual([
      ["player", "Arne Finsnes"],
      ["assist", "Kjell Iversen"],
    ]);
  });

  it("regner et selvmål ført på motstanderen som laget av en av våre", () => {
    const m = makeMatch({
      events: [
        { type: "own_goal", team: "away", player: "Uheldig Forsvarer" },
        { type: "own_goal", team: "home", player: "Motstanderens Back" },
      ],
    });
    expect(ourEventPeople(m).map((e) => e.name)).toEqual(["Uheldig Forsvarer"]);
  });

  it("ser sidene fra AaFK også på bortebane", () => {
    const m = makeMatch({
      id: "1958-05-08-hodd-aalesunds-fk",
      date: "1958-05-08",
      home: { clubId: "hodd", score: 0 },
      away: { clubId: "aalesunds-fk", score: 1 },
      events: [{ type: "goal", team: "away", player: "Arne Finsnes", minute: 10 }],
    });
    expect(ourEventPeople(m).map((e) => e.name)).toEqual(["Arne Finsnes"]);
  });
});

describe("kort til treneren", () => {
  const eleven = ["A A", "B B", "C C", "D D", "E E", "F F", "G G", "H H", "I I", "J J", "K K"];
  const withCoach = (events: unknown[], coach = "Kjetil Rekdal", subs: string[] = []) => makeMatch({
    id: "2026-05-29-aalesunds-fk-hamarkameratene",
    date: "2026-05-29",
    competition: { id: "eliteserien", season: 2026 },
    events,
    lineups: { home: { starters: eleven, subs, coach }, away: { starters: [], subs: [] } },
  });

  it("gir ingen spilt kamp når kortet går til treneren", () => {
    const m = withCoach([{ minute: 21, type: "yellow_card", team: "home", player: "Kjetil Rekdal" }]);
    expect(eventStaffRole(m, m.events[0]!)).toBe("coach");
    expect(ourEventPeople(m)).toEqual([]);
  });

  it("regner kortet som spillerens når en spillende trener står i troppen", () => {
    const m = withCoach(
      [{ minute: 21, type: "yellow_card", team: "home", player: "A A" }],
      "A A",
    );
    expect(eventStaffRole(m, m.events[0]!)).toBeUndefined();
    expect(ourEventPeople(m).map((e) => e.name)).toEqual(["A A"]);
  });

  it("gjetter ikke når troppen er ukjent", () => {
    const m = makeMatch({
      events: [{ minute: 21, type: "yellow_card", team: "home", player: "Kjetil Rekdal" }],
      lineups: { home: { starters: [], subs: [], coach: "Kjetil Rekdal" } },
    });
    expect(eventStaffRole(m, m.events[0]!)).toBeUndefined();
  });

  it("følger det eksplisitte feltet for andre på benken", () => {
    const m = withCoach([{ minute: 80, type: "red_card", team: "home", player: "Lars Leder", staff: "team_official" }]);
    expect(eventStaffRole(m, m.events[0]!)).toBe("team_official");
    expect(ourEventPeople(m)).toEqual([]);
  });
});

describe("unlinkedScorers", () => {
  it("teller koblede, ukoblede og anonyme mål hver for seg", () => {
    const report = unlinkedScorers(archive(
      [makeMatch({
        events: [
          { type: "goal", team: "home", player: "Arne Finsnes" },
          { type: "goal", team: "home", player: "Nedregård" },
          { type: "goal", team: "home" },
        ],
      })],
      [
        makePerson(),
        makePerson({ id: "karsten-nedregard", name: "Karsten Nedregård" }),
        makePerson({ id: "steinar-nedregard", name: "Steinar Nedregård" }),
      ],
    ));
    expect(report).toMatchObject({ namedGoals: 2, linkedGoals: 1, anonymousGoals: 1 });
    expect(report.unlinked).toHaveLength(1);
    expect(report.unlinked[0]).toMatchObject({
      name: "Nedregård",
      surnameOnly: true,
      candidates: [
        { id: "karsten-nedregard", name: "Karsten Nedregård" },
        { id: "steinar-nedregard", name: "Steinar Nedregård" },
      ],
    });
  });

  it("foreslår et lengre ukoblet navn med de samme ordene", () => {
    const report = unlinkedScorers(archive([makeMatch({
      events: [
        { type: "goal", team: "home", player: "Leif Bugge Aarøe" },
        { type: "goal", team: "home", player: "Bugge Aarøe" },
      ],
    })]));
    const short = report.unlinked.find((s) => s.name === "Bugge Aarøe");
    expect(short?.relatedNames).toEqual(["Leif Bugge Aarøe"]);
  });

  it("teller ikke en kamp som ikke er spilt", () => {
    const report = unlinkedScorers(archive([makeMatch({
      status: "scheduled",
      home: { clubId: "aalesunds-fk", score: null },
      away: { clubId: "hodd", score: null },
      events: [],
    })]));
    expect(report.namedGoals).toBe(0);
  });
});
