import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import { archivePathExists } from "../lib/archive-link.js";
import {
  accountLinks, getMatchAccount, loadMatchAccounts, plainAccountText, runAccountChecks, uncoveredClaims, unknownAccountSources,
  type MatchAccount,
} from "../lib/match-accounts.js";
import { playedSeasonSpan, totals } from "../lib/player-career.js";
import type { PlayerTotalsFor } from "../lib/stories.js";

const appDir = resolve(import.meta.dirname, "../app");
const accountsDir = resolve(import.meta.dirname, "../content/kampomtaler");
const previousDbPath = process.env.AAFK_DB_PATH;
let db: DatabaseSync;
let accounts: MatchAccount[];

const playerTotals: PlayerTotalsFor = (personId) => {
  const matches = getPlayerMatches({ personId });
  const t = totals(matches);
  const span = playedSeasonSpan(matches);
  return { played: t.played, goals: t.goals, seasons: t.seasons, first: span?.first ?? null, last: span?.last ?? null };
};

beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-accounts-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
  db = open(dbPath);
  accounts = loadMatchAccounts(accountsDir);
}, 60_000);

afterAll(() => {
  db.close();
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

/**
 * Omtalene er skrevet for hånd ut fra dataene. Rettes en målscorer, et minutt
 * eller en tabell, skal setningen som bygger på det, feile her og ikke bli
 * stående på kampsiden.
 */
describe("kampomtalene mot hele arkivet", () => {
  it("finner omtalene, og hver kamp har høyst én", () => {
    expect(accounts.length).toBeGreaterThan(0);
    expect(new Set(accounts.map((account) => account.match)).size).toBe(accounts.length);
  });

  it("har påstander som holder mot dataene", () => {
    expect(accounts.flatMap((account) => runAccountChecks(db, account, playerTotals))).toEqual([]);
  });

  it("har en kontroll for hvert tall og hver superlativ i teksten", () => {
    expect(accounts.flatMap(uncoveredClaims)).toEqual([]);
  });

  it("lenker bare til sider som finnes, og spilleren heter det samme der", () => {
    const wrong: string[] = [];
    for (const account of accounts) {
      for (const { text, href } of accountLinks(account)) {
        if (!archivePathExists(db, href, appDir)) wrong.push(`${account.match}: ${href}`);
        const personId = /^\/personer\/(.+)$/.exec(href)?.[1];
        if (!personId) continue;
        const person = db.prepare("SELECT name FROM core_people WHERE id = ?").get(personId) as { name: string } | undefined;
        if (person?.name !== text) wrong.push(`${account.match}: «${text}» er ${person?.name}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("oppgir bare kilder kampen eller kilderegisteret har", () => {
    expect(accounts.flatMap((account) => unknownAccountSources(db, account))).toEqual([]);
  });
});

/** Kontrollene er bare verdt noe når de faktisk slår ut på feil. */
describe("kontrollene finner feil", () => {
  const final = "2009-11-08-aalesunds-fk-molde-fk";
  const account = (checks: MatchAccount["checks"], paragraphs = ["Tekst."]): MatchAccount => ({
    match: final, title: "Tittel", paragraphs, sources: [{ name: "RSSSF", url: "http://www.rsssf.no/2009/fcup" }], checks,
  });
  const failures = (check: MatchAccount["checks"][number], match = final) =>
    runAccountChecks(db, { ...account([check]), match }, playerTotals);

  it("sier hva arkivet har når minuttet eller stillingen er feil", () => {
    expect(failures({ kind: "moment", claim: "x", minute: 114, event: "goal", team: "aafk", personId: "tor-hogne-aaroy" }))
      .toEqual([`${final}: «x» – arkivet sier 54′ Glenn Roberts 1-1, 115′ Tor Hogne Aarøy 2-2`]);
    expect(failures({ kind: "moment", claim: "x", minute: 115, event: "goal", team: "aafk", score: "1-2" })).toHaveLength(1);
  });

  it("skiller AaFKs mål fra motstanderens", () => {
    expect(failures({ kind: "moment", claim: "x", minute: 27, event: "goal", team: "aafk" })).toHaveLength(1);
    expect(failures({ kind: "moment", claim: "x", minute: 27, event: "goal", team: "opponent", score: "0-1" })).toEqual([]);
  });

  it("prøver straffespark, tabell, tilskuere og stadium", () => {
    expect(failures({ kind: "kick", claim: "x", number: 1, team: "opponent", player: "José Mota", outcome: "scored" })).toHaveLength(1);
    expect(failures({ kind: "kick", claim: "x", number: 9, team: "opponent", player: "Pape Pate Diouf", outcome: "scored", last: true })).toHaveLength(1);
    expect(failures({ kind: "table", claim: "x", season: 2009, team: "molde-fk", position: 1 })).toHaveLength(1);
    expect(failures({ kind: "facts", claim: "x", attendance: 25000, fullTime: "2-2" })).toHaveLength(2);
    expect(failures({ kind: "firstAtStage", claim: "x", stage: "semi_final" }).length).toBeGreaterThan(0);
    expect(failures({ kind: "pointsBeforeLastRound", claim: "x", aafk: 36, opponent: 56, team: "molde-fk" })).toHaveLength(1);
  });

  it("prøver rekkefølge: første, siste, flest og antall dager", () => {
    expect(failures({ kind: "winsAtStage", claim: "x", stage: "final", count: 1 })).toEqual([]);
    expect(failures({ kind: "winsAtStage", claim: "x", stage: "final", count: 2 })).toHaveLength(1);
    expect(failures({ kind: "firstOfType", claim: "x", type: "national_cup" })).toHaveLength(1);
    expect(failures({ kind: "firstAtVenue", claim: "x", venue: "Color Line Stadion" }).length).toBeGreaterThan(0);
    expect(failures({ kind: "lastAtVenue", claim: "x", venue: "Kråmyra stadion", match: "2004-10-20-aalesunds-fk-start" }))
      .toEqual([`${final}: «x» – arkivet sier 2004-10-24-aalesunds-fk-kongsvinger etter den`]);
    expect(failures({ kind: "mostGoalsAtTier", claim: "x", tier: 1, goals: 2 }).length).toBeGreaterThan(0);
    expect(failures({ kind: "daysSince", claim: "x", match: "2009-08-22-molde-fk-aalesunds-fk", days: 78 })).toEqual([]);
    expect(failures({ kind: "daysSince", claim: "x", match: "2009-08-22-molde-fk-aalesunds-fk", days: 77 })).toHaveLength(1);
  });

  it("prøver hvem som startet i to kamper, og hendelser i en annen kamp", () => {
    const second = "2011-11-06-sk-brann-aalesunds-fk";
    expect(failures({ kind: "startedBoth", claim: "x", match: second, personIds: ["jonatan-tollas-nation"] })).toEqual([]);
    // Phillips begynte på benken i 2009, så han skal ikke telle med.
    expect(failures({ kind: "startedBoth", claim: "x", match: second, personIds: ["demar-phillips", "jonatan-tollas-nation"] })).toHaveLength(1);
    expect(failures({ kind: "moment", claim: "x", match: second, minute: 38, event: "goal", team: "aafk", score: "2-1" })).toEqual([]);
    expect(failures({ kind: "moment", claim: "x", minute: 38, event: "goal", team: "aafk" })).toHaveLength(1);
  });

  it("prøver hvilke kamper laget har spilt på et stadium", () => {
    const [first, semi] = ["2002-09-21-valerenga-aalesunds-fk", "2009-09-24-aalesunds-fk-odds-ballklubb"];
    expect(failures({ kind: "stageMatches", claim: "x", stage: "semi_final", matchIds: [first, semi] }, semi)).toEqual([]);
    expect(failures({ kind: "stageMatches", claim: "x", stage: "semi_final", matchIds: [semi] }, semi))
      .toEqual([`${semi}: «x» – arkivet sier ${first}, ${semi}`]);
    expect(failures({ kind: "firstAtStage", claim: "x", stage: "final", match: final }, semi)).toEqual([]);
    expect(failures({ kind: "firstAtStage", claim: "x", stage: "final", match: "2011-11-06-sk-brann-aalesunds-fk" }, semi)).toHaveLength(1);
    expect(failures({ kind: "winsAtStage", claim: "x", stage: "final", count: 1, match: final }, semi)).toEqual([]);
    expect(failures({ kind: "nextAtStage", claim: "x", stage: "final", match: "2011-11-06-sk-brann-aalesunds-fk" })).toEqual([]);
    expect(failures({ kind: "nextAtStage", claim: "x", stage: "final", match: semi })).toHaveLength(1);
  });

  it("prøver rekorder mot hele arkivet, også kampene som kom etterpå", () => {
    const tirana = "2012-07-26-aalesunds-fk-kf-tirana";
    expect(failures({ kind: "largestWinOfType", claim: "x", margin: 5 }, tirana)).toEqual([]);
    // 4–0 over Elfsborg var størst da den ble spilt, men ikke etter kampen mot Tirana.
    expect(failures({ kind: "largestWinOfType", claim: "x", margin: 4 }, "2011-07-28-aalesunds-fk-elfsborg"))
      .toEqual([`2011-07-28-aalesunds-fk-elfsborg: «x» – arkivet sier en like stor seier i ${tirana}`]);
    const bislett = "1940-09-22-skeid-aalesunds-fk";
    expect(failures({ kind: "attendanceRecordUntil", claim: "x", until: "2005-04-10-rosenborg-bk-aalesunds-fk" }, bislett)).toEqual([]);
    expect(failures({ kind: "attendanceRecordUntil", claim: "x", until: "2009-11-08-aalesunds-fk-molde-fk" }, bislett)).toHaveLength(1);
    expect(failures({ kind: "attendanceRecordUntil", claim: "x", until: "2011-11-06-sk-brann-aalesunds-fk" }, tirana)).toHaveLength(1);
    expect(failures({ kind: "onlyResult", claim: "x", score: "5-5" }, "2026-08-16-aalesunds-fk-valerenga")).toEqual([]);
    expect(failures({ kind: "onlyResult", claim: "x", score: "2-2" }).length).toBeGreaterThan(0);
  });

  it("prøver den første seieren og sesongene i en turnering", () => {
    const molde = "2003-06-22-molde-fk-aalesunds-fk";
    expect(failures({ kind: "firstWinInCompetition", claim: "x", competition: "eliteserien", winless: 10 }, molde)).toEqual([]);
    expect(failures({ kind: "firstWinInCompetition", claim: "x", competition: "eliteserien", winless: 9 }, molde)).toHaveLength(1);
    expect(failures({ kind: "firstWinInCompetition", claim: "x", competition: "eliteserien", winless: 11 }, "2003-06-29-aalesunds-fk-stabaek").length)
      .toBeGreaterThan(0);
    const tirana = "2012-07-26-aalesunds-fk-kf-tirana";
    expect(failures({ kind: "typeSeasons", claim: "x", type: "european", seasons: [2010, 2011, 2012] }, tirana)).toEqual([]);
    expect(failures({ kind: "typeSeasons", claim: "x", type: "european", seasons: [2011, 2012] }, tirana)).toHaveLength(1);
  });

  it("finner et mål uten minutt bare når kontrollen sier at minuttet mangler", () => {
    const bislett = "1940-09-22-skeid-aalesunds-fk";
    const goal = { kind: "moment", claim: "x", event: "goal", team: "aafk", personId: "thor-refsnes" } as const;
    expect(failures({ ...goal, minute: null }, bislett)).toEqual([]);
    expect(failures({ ...goal, minute: 35 }, bislett)).toHaveLength(1);
  });

  it("krever at en uenighet teksten nevner, er ført på kampen", () => {
    expect(failures({ kind: "disagreement", claim: "x", field: "attendance", value: "1" })).toHaveLength(1);
  });

  it("krever at boka bak en observasjon står under teksten", () => {
    expect(failures({ kind: "observation", claim: "x", id: "rekdal-2009-cupfinalen", contains: ["4-4-2"] }))
      .toEqual([`${final}: «x» – arkivet sier at kilden bak observasjonen ikke står under teksten`]);
  });

  it("finner tall og superlativer uten kontroll, og påstander som er borte fra teksten", () => {
    const text = ["Roberts scoret i det 54. minutt, [hans første](/personer/glenn-roberts) på to år."];
    const check = { kind: "moment", claim: "scoret i det 54. minutt", minute: 54, event: "goal", team: "aafk" } as const;
    expect(uncoveredClaims(account([check], text)).map((problem) => /«([^»]+)»/.exec(problem)?.[1])).toEqual(["første", "to"]);
    expect(uncoveredClaims(account([{ ...check, claim: "Roberts utlignet" }], ["Roberts scoret."])))
      .toEqual([`${final}: påstanden «Roberts utlignet» står ikke i teksten`]);
  });
});

describe("filene", () => {
  it("gir ingenting for en kamp uten omtale", () => {
    expect(getMatchAccount("1914-01-01-finnes-ikke", accountsDir)).toBeUndefined();
  });

  it("avviser en fil med feil navn eller ukjent felt", () => {
    const dir = mkdtempSync(join(tmpdir(), "aafk-omtale-"));
    const body = "title: T\nparagraphs: [Tekst.]\nsources: [{ name: RSSSF, url: \"http://www.rsssf.no/\" }]\nchecks: [{ kind: facts, claim: Tekst, final: 1-0 }]\n";
    writeFileSync(join(dir, "a.yaml"), `match: b\n${body}`);
    expect(() => loadMatchAccounts(dir)).toThrow("filnavnet");
    writeFileSync(join(dir, "a.yaml"), `match: a\n${body}extra: 1\n`);
    expect(() => loadMatchAccounts(dir)).toThrow("a.yaml");
  });

  it("leser teksten uten lenkeadresser", () => {
    const final = accounts.find((account) => account.match === "2009-11-08-aalesunds-fk-molde-fk")!;
    expect(plainAccountText(final)).toContain("fikk Fredrik Carlsen sitt andre gule kort");
    expect(plainAccountText(final)).not.toContain("/personer/");
  });
});
