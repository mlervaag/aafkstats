import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { match } from "../src/match.js";
import type { Match } from "../src/match.js";
import { matchEventLink, person } from "../src/person.js";
import type { Person } from "../src/person.js";
import { eventLinkIndex, ourEventPeople, unlinkedScorers } from "../src/event-people.js";
import { crossValidate, loadArchive } from "../src/load.js";
import type { Archive } from "../src/load.js";
import { appendMatchEvents, proposeSurnameLinks } from "../src/surname-links.js";
import { parseArchiveYaml } from "../src/yaml.js";

let day = 0;
function makeMatch(season: number, events: unknown[], starters: string[] = []): Match & { file: string } {
  day += 1;
  const date = `${season}-06-${String((day % 28) + 1).padStart(2, "0")}`;
  const parsed = match.parse({
    id: `${date}-aalesunds-fk-hodd-${day}`,
    date,
    status: "played",
    competition: { id: "landsdelsserien", season },
    home: { clubId: "aalesunds-fk", score: 1 },
    away: { clubId: "hodd", score: 0 },
    events,
    ...(starters.length > 0 ? { lineups: { home: { starters, subs: [] }, away: { starters: [], subs: [] } } } : {}),
  });
  return { ...parsed, file: `seasons/${season}/matches/${parsed.id}.yaml` };
}

const goal = (player: string) => ({ type: "goal", team: "home", player });
const makePerson = (id: string, name: string, extra: Record<string, unknown> = {}): Person =>
  person.parse({ id, name, ...extra });
const archive = (matches: (Match & { file: string })[], people: Person[]) =>
  ({ matches, people }) as unknown as Archive & { matches: (Match & { file: string })[] };

describe("proposeSurnameLinks", () => {
  it("kobler etternavnet når én kjent spiller med det navnet var i klubben", () => {
    const report = proposeSurnameLinks(archive(
      [makeMatch(1950, [goal("Arne Finsnes")]), makeMatch(1951, [goal("Finsnes")]), makeMatch(1952, [goal("Arne Finsnes")])],
      [makePerson("arne-finsnes", "Arne Finsnes")],
    ));
    expect(report.links.map((l) => [l.name, l.personId, l.season])).toEqual([["Finsnes", "arne-finsnes", 1951]]);
    expect(report.links[0]!.basis).toBe("Eneste Finsnes i klubben 1951; kjent med fullt navn 1950 og 1952");
  });

  it("lar etternavnet stå når to med samme etternavn var der", () => {
    const report = proposeSurnameLinks(archive(
      [makeMatch(1950, [goal("Arne Finsnes"), goal("Per Finsnes")]), makeMatch(1951, [goal("Finsnes")]), makeMatch(1952, [goal("Arne Finsnes")])],
      [makePerson("arne-finsnes", "Arne Finsnes"), makePerson("per-finsnes", "Per Finsnes")],
    ));
    expect(report.links).toEqual([]);
    expect(report.skipped.map((s) => [s.reason, s.candidates])).toEqual([["flere kandidater", ["Arne Finsnes", "Per Finsnes"]]]);
  });

  it("kobler ikke til et fullt navn uten personfil", () => {
    const report = proposeSurnameLinks(archive(
      [makeMatch(1950, [], ["Ola Bakke"]), makeMatch(1950, [goal("Bakke")])],
      [],
    ));
    expect(report.skipped.map((s) => s.reason)).toEqual(["kandidaten har ingen personfil"]);
  });

  it("krever at sesongen ligger innenfor og nær det fulle navnet", () => {
    const report = proposeSurnameLinks(archive(
      [makeMatch(1950, [goal("Arne Finsnes")]), makeMatch(1955, [goal("Finsnes")]), makeMatch(1945, [goal("Finsnes")])],
      [makePerson("arne-finsnes", "Arne Finsnes")],
    ));
    expect(report.links).toEqual([]);
    expect(report.skipped.map((s) => [s.season, s.reason])).toEqual([[1955, "ingen kandidat"], [1945, "ingen kandidat"]]);
  });

  it("hopper over hendelser en personfil allerede har gjort krav på", () => {
    const later = makeMatch(1951, [goal("Finsnes")]);
    const finsnes = makePerson("arne-finsnes", "Arne Finsnes", {
      matchEvents: [{ match: later.id, event: 0, name: "Finsnes", basis: "Eneste Finsnes i klubben" }],
    });
    const report = proposeSurnameLinks(archive([makeMatch(1950, [goal("Arne Finsnes")]), later, makeMatch(1952, [goal("Arne Finsnes")])], [finsnes]));
    expect(report.links).toEqual([]);
    expect(report.skipped).toEqual([]);
  });
});

describe("koblingen i hendelsene", () => {
  it("gir hendelsen personen fra personfila og teller målet som koblet", () => {
    const m = makeMatch(1951, [goal("Finsnes"), goal("Hansen")]);
    const finsnes = makePerson("arne-finsnes", "Arne Finsnes", {
      matchEvents: [{ match: m.id, event: 0, name: "Finsnes", basis: "Eneste Finsnes i klubben" }],
    });
    expect(ourEventPeople(m, eventLinkIndex([finsnes])).map((e) => e.personId)).toEqual(["arne-finsnes", undefined]);
    const report = unlinkedScorers(archive([m], [finsnes]));
    expect([report.namedGoals, report.linkedGoals]).toEqual([2, 1]);
  });
});

describe("appendMatchEvents", () => {
  const link = { matchId: "1951-06-01-aalesunds-fk-hodd", eventIndex: 2, field: "player" as const, name: "Finsnes", basis: "Eneste Finsnes i klubben 1951" };

  it("legger lista til bakerst og lar resten stå", () => {
    const text = "id: arne-finsnes\nname: Arne Finsnes\n";
    const out = appendMatchEvents(text, [link]);
    expect(out.startsWith(text)).toBe(true);
    expect(parseArchiveYaml(out)).toMatchObject({ matchEvents: [{ match: link.matchId, event: 2, name: "Finsnes" }] });
  });

  it("utvider en eksisterende liste", () => {
    const once = appendMatchEvents("id: a\nname: A Finsnes\n", [link]);
    const twice = appendMatchEvents(once, [{ ...link, eventIndex: 3, field: "assist" }]);
    expect((parseArchiveYaml(twice) as { matchEvents: unknown[] }).matchEvents).toEqual([
      { match: link.matchId, event: 2, name: "Finsnes", basis: link.basis },
      { match: link.matchId, event: 3, field: "assist", name: "Finsnes", basis: link.basis },
    ]);
  });

  it("nekter når lista ikke står sist", () => {
    expect(() => appendMatchEvents("matchEvents:\n  - match: x\nname: A\n", [link])).toThrow(/sist/);
  });
});

describe("validering av matchEvents", () => {
  const root = resolve(import.meta.dirname, "../../../fixtures/data");
  const matchId = "2024-04-01-aalesunds-fk-raufoss-il";

  async function withClaim(claim: Record<string, unknown>, surname = "Aarøy") {
    const loaded = await loadArchive(root);
    const m = loaded.matches.find((x) => x.id === matchId)!;
    m.events[1] = { ...m.events[1]!, player: surname };
    const aaroy = loaded.people.find((p) => p.id === "tor-hogne-aaroy")!;
    aaroy.matchEvents = [matchEventLink.parse({
      match: matchId, event: 1, name: surname, basis: "Eneste Aarøy i klubben 2024", ...claim,
    })];
    return crossValidate(loaded).filter((i) => i.path.startsWith("matchEvents"));
  }

  it("godtar et krav som stemmer", async () => {
    expect(await withClaim({})).toEqual([]);
  });

  it("avviser en kamp som ikke finnes", async () => {
    expect((await withClaim({ match: "1900-01-01-finnes-ikke" }))[0]?.message).toMatch(/ukjent kamp/);
  });

  it("avviser når navnet i hendelsen er et annet", async () => {
    expect((await withClaim({ name: "Jonsson" }))[0]?.message).toMatch(/ikke «Jonsson»/);
  });

  it("avviser motstanderens hendelse", async () => {
    expect((await withClaim({ event: 0, name: "Fixture Spiller A" }))[0]?.message).toMatch(/ikke AaFKs/);
  });

  it("avviser et navn som ikke passer personen", async () => {
    expect((await withClaim({ name: "Hansen" }, "Hansen"))[0]?.message).toMatch(/passer ikke/);
  });
});
