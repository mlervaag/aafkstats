import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import {
  filterMatches,
  filtersFromSearch,
  filtersToSearch,
  goalPeriods,
  highlights,
  pitchSpan,
  playedSeasonSpan,
  roleText,
  seasonBars,
  totals,
  type PlayerMatch,
} from "../lib/player-career.js";

const previousDbPath = process.env.AAFK_DB_PATH;
const MOLDE_AWAY = "2024-04-07-molde-fk-aalesunds-fk";
const RAUFOSS = "2024-04-01-aalesunds-fk-raufoss-il";
const NO_LINEUP = "1998-05-24-aalesunds-fk-molde-fk";

beforeAll(async () => {
  // Bortekampen mot Molde har ingen hendelser i fixturen. I en kopi får den et
  // bytte (så benken er kjent), et rødt kort på Aarøy med en annen skrivemåte enn
  // i oppstillingen, et mål av en spiller som ikke står i oppstillingen, og et mål
  // av en motspiller med samme navn som Aarøy. Byggesteget kobler hendelsene til
  // personene, slik det gjør for de ekte dataene.
  const dir = mkdtempSync(join(tmpdir(), "aafk-career-"));
  const data = join(dir, "data");
  cpSync(resolve(import.meta.dirname, "../../../fixtures/data"), data, { recursive: true });
  const file = join(data, "seasons/2024/matches", `${MOLDE_AWAY}.yaml`);
  const events = [
    "events:",
    "  - { minute: 55, type: substitution, team: away, player: Fixture Spiller Z, playerOff: Fixture Spiller B }",
    "  - { minute: 63, type: goal, team: away, player: Fixture Spiller E }",
    "  - { minute: 85, type: red_card, team: away, player: Tor Hogne Aarøy }",
    "  - { minute: 88, type: goal, team: home, player: Tor Hogne Aarøy }",
  ].join("\n");
  writeFileSync(file, readFileSync(file, "utf8").replace(/^lineups:/m, `${events}\nlineups:`));
  // En kamp uten oppstilling, slik de fleste er før 1982: målscoreren er kjent
  // fra referatet, men ingen oppstilling sier hvem som spilte.
  const old = join(data, "seasons/1998/matches", `${NO_LINEUP}.yaml`);
  writeFileSync(old, readFileSync(old, "utf8").replace(/^venueId:/m,
    "events:\n  - { minute: 30, type: goal, team: home, player: Tor Hogne Aarøy }\nvenueId:"));
  const dbPath = join(dir, "archive.sqlite");
  await loadValidateAndBuild(data, dbPath);
  process.env.AAFK_DB_PATH = dbPath;
});

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

const byId = (matches: PlayerMatch[], id: string) => matches.find((match) => match.matchId === id);

describe("kampene til en spiller", () => {
  it("samler skrivemåtene av samme navn på personfila", () => {
    const matches = getPlayerMatches({ personId: "tor-hogne-aaroy" });
    expect(byId(matches, RAUFOSS)?.role).toBe("start");
    expect(byId(matches, MOLDE_AWAY)?.role).toBe("start");
    const dates = matches.map((match) => match.date);
    expect(dates).toEqual([...dates].sort());
  });

  it("gir rødt kort som minuttet spilleren gikk av", () => {
    const molde = byId(getPlayerMatches({ personId: "tor-hogne-aaroy" }), MOLDE_AWAY)!;
    expect(molde.redCards).toEqual([{ minute: 85, stoppage: null }]);
    expect(molde.subOff).toBe(85);
    expect(roleText(molde)).toBe("Startet, ut 85'");
  });

  it("teller ikke motstanderens mål av en navnebror", () => {
    const molde = byId(getPlayerMatches({ personId: "tor-hogne-aaroy" }), MOLDE_AWAY)!;
    expect(molde.goals).toEqual([]);
  });

  it("finner mål og målgivende for spillere uten personfil", () => {
    const scorer = byId(getPlayerMatches({ personKey: "fixture spiller b" }), RAUFOSS)!;
    expect(scorer.goals.map((goal) => goal.minute)).toEqual([58, 77]);
    const assister = byId(getPlayerMatches({ personKey: "fixture spiller c" }), RAUFOSS)!;
    expect(assister.assists).toEqual([{ minute: 58, stoppage: null }]);
  });

  it("skiller kjent ubrukt innbytter fra ukjent", () => {
    // Raufoss-kampen har ingen bytter registrert: vi vet ikke om E kom inn.
    const e = getPlayerMatches({ personKey: "fixture spiller e" });
    expect(byId(e, RAUFOSS)?.role).toBe("bench_unknown");
    // Molde-kampen har et bytte, og C er ikke med i det: C kom ikke inn.
    expect(byId(getPlayerMatches({ personKey: "fixture spiller c" }), MOLDE_AWAY)?.role).toBe("bench");
  });

  it("tar med kamper der spilleren bare finnes i en hendelse", () => {
    const molde = byId(getPlayerMatches({ personKey: "fixture spiller e" }), MOLDE_AWAY)!;
    expect(molde.role).toBe("unlisted");
    expect(molde.goals.map((goal) => goal.minute)).toEqual([63]);
  });

  it("gir byttet tilbake som utminutt for den som gikk av", () => {
    const molde = byId(getPlayerMatches({ personKey: "fixture spiller b" }), MOLDE_AWAY)!;
    expect(molde.subOff).toBe(55);
    expect(pitchSpan(molde)?.to).toBeCloseTo((55 / 90) * 100);
  });

  it("tar med mål fra kamper uten kjent oppstilling", () => {
    const old = byId(getPlayerMatches({ personId: "tor-hogne-aaroy" }), NO_LINEUP)!;
    expect(old).toMatchObject({ role: "unlisted", lineupKnown: false });
    expect(old.goals.map((goal) => goal.minute)).toEqual([30]);
    expect(roleText(old)).toBe("Spilte, oppstilling ukjent");
  });

  it("gir ingen kamper for en person uten oppstillinger", () => {
    expect(getPlayerMatches({ personId: "jan-jonsson" })).toEqual([]);
  });
});

function match(overrides: Partial<PlayerMatch>): PlayerMatch {
  return {
    matchId: "m", url: "/kamp/m", date: "2008-05-01", season: 2008, competition: "Tippeligaen",
    competitionId: "eliteserien", competitionType: "league", isHome: true, opponent: "Molde",
    opponentClubId: "molde-fk", aafkScore: 1, opponentScore: 0, result: "S", shootout: null, role: "start", lineupKnown: true,
    subOn: null, subOff: null, goals: [], ownGoals: [], assists: [], yellowCards: [], redCards: [],
    ...overrides,
  };
}

describe("utvalg og oppsummering", () => {
  const sample = [
    match({ matchId: "a", date: "2005-04-01", season: 2005, role: "bench_unknown" }),
    match({ matchId: "b", date: "2005-05-01", season: 2005, goals: [{ minute: 12, stoppage: null, penalty: true }] }),
    match({ matchId: "c", date: "2008-05-01", season: 2008, role: "sub", subOn: 70, isHome: false, opponent: "Brann", opponentClubId: "sk-brann", result: "T",
      goals: [{ minute: 80, stoppage: null, penalty: false }, { minute: 90, stoppage: 3, penalty: false }] }),
    match({ matchId: "d", date: "2008-06-01", season: 2008, competitionType: "friendly", competition: "Treningskamp", role: "bench" }),
  ];

  it("teller benk, også ukjent benk, som ikke spilt", () => {
    const sum = totals(sample);
    expect(sum).toMatchObject({ matches: 4, played: 2, starts: 1, subs: 1, bench: 1, benchUnknown: 1, goals: 3, penalties: 1, seasons: 2 });
  });

  it("holder ukjent rolle utenfor innbytterne", () => {
    const unlisted = match({ matchId: "u", role: "unlisted", goals: [{ minute: 5, stoppage: null, penalty: false }] });
    expect(totals([unlisted])).toMatchObject({ played: 1, subs: 0, unlisted: 1 });
    expect(filterMatches([unlisted], { rolle: "innbytter" })).toEqual([]);
    expect(filterMatches([unlisted], { rolle: "spilte" })).toHaveLength(1);
    expect(seasonBars([unlisted], [unlisted])[0]).toMatchObject({ subs: 0, unlisted: 1 });
  });

  it("filtrerer på sesong, turnering, rolle, hendelse, bane og motstander", () => {
    expect(filterMatches(sample, { sesong: 2005 }).map((m) => m.matchId)).toEqual(["a", "b"]);
    expect(filterMatches(sample, { turnering: "trening" }).map((m) => m.matchId)).toEqual(["d"]);
    expect(filterMatches(sample, { rolle: "benk" }).map((m) => m.matchId)).toEqual(["a", "d"]);
    expect(filterMatches(sample, { rolle: "spilte" }).map((m) => m.matchId)).toEqual(["b", "c"]);
    expect(filterMatches(sample, { hendelse: "mal", bane: "borte" }).map((m) => m.matchId)).toEqual(["c"]);
    expect(filterMatches(sample, { motstander: "sk-brann" }).map((m) => m.matchId)).toEqual(["c"]);
  });

  it("viser hull i karrieren som tomme sesonger", () => {
    const bars = seasonBars(sample, sample);
    expect(bars.map((bar) => bar.season)).toEqual([2005, 2006, 2007, 2008]);
    expect(bars.filter((bar) => bar.empty).map((bar) => bar.season)).toEqual([2006, 2007]);
    expect(bars[3]).toMatchObject({ subs: 1, bench: 1, goals: 2 });
  });

  it("fordeler mål på kvarter, med tillegg i siste kvarter", () => {
    expect(goalPeriods(sample).counts).toEqual([1, 0, 0, 0, 0, 2]);
  });

  it("finner beste kamp og første mål", () => {
    const facts = highlights(sample, { formatDate: (iso) => iso });
    expect(facts.find((fact) => fact.label === "Første mål")?.value).toBe("2005-05-01");
    expect(facts.find((fact) => fact.label === "Flest mål i én kamp")).toMatchObject({ value: "2 mål", href: "/kamp/m" });
  });

  it("regner resultatene bare på kamper med kjent oppstilling", () => {
    const withOld = [...sample, match({ matchId: "x", date: "1965-05-01", season: 1965, role: "unlisted", lineupKnown: false })];
    const fact = highlights(withOld, { formatDate: (iso) => iso }).find((f) => f.label.startsWith("Resultater"))!;
    expect(fact.value).toBe("1 seier, 0 uavgjort, 1 tap");
    expect(fact.detail).toContain("2 kampene med kjent oppstilling");
  });

  it("finner første og siste sesong på banen, uten benken", () => {
    expect(playedSeasonSpan(sample)).toEqual({ first: 2005, last: 2008 });
    expect(playedSeasonSpan([match({ role: "bench" })])).toBeNull();
  });

  it("leser og skriver filtrene i adressen", () => {
    const filters = filtersFromSearch("?sesong=2008&hendelse=mal&rolle=tull&bane=borte");
    expect(filters).toEqual({ sesong: 2008, hendelse: "mal", bane: "borte" });
    expect(filtersToSearch(filters)).toBe("?sesong=2008&hendelse=mal&bane=borte");
    expect(filtersToSearch({})).toBe("");
  });
});
