import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { all, open } from "@aafkstats/db";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { getOpponentInsights, type OpponentInsights } from "@aafkstats/query";
import { getMilestonesInSight, getPendingMilestones } from "@aafkstats/query/services/match-insights";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPressMatches, PRESS_CREDIT, pressCopyText, pressFacts, pressTitle, pressWhen, type PressMatch } from "../lib/press.js";

const previousDbPath = process.env.AAFK_DB_PATH;
let databaseDir: string;

// Testene i CI kjører før arkivet er bygget, så de lager sitt eget.
beforeAll(async () => {
  databaseDir = mkdtempSync(join(tmpdir(), "aafk-press-"));
  const dbPath = join(databaseDir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
  rmSync(databaseDir, { recursive: true, force: true });
});

const tally = (wins: number, draws: number, losses: number, goalsFor = 0, goalsAgainst = 0) =>
  ({ played: wins + draws + losses, wins, draws, losses, goalsFor, goalsAgainst });
const meeting = (date: string, aafkScore: number, opponentScore: number, over = {}) => ({
  matchId: `${date}-x`, date, season: Number(date.slice(0, 4)), opponent: "Hamarkameratene", isHome: true,
  aafkScore, opponentScore, competition: "Eliteserien", url: `/kamp/${date}-x`, shootout: null, ...over,
});
const match: PressMatch = {
  matchId: "2027-03-07-hamarkameratene-aalesunds-fk", date: "2027-03-07", kickoff: "18:00", competition: "Norgesmesterskapet",
  round: 4, venue: null, isHome: false, neutralVenue: false, opponentClubId: "hamarkameratene", opponent: "HamKam",
};
const insights = (over: Partial<OpponentInsights> = {}): OpponentInsights => ({
  counted: 10, firstMeeting: null, lastMeeting: meeting("2026-08-09", 1, 1, { isHome: false }), byDecade: [],
  home: tally(3, 1, 1, 9, 5), away: tally(1, 1, 3, 4, 8), neutral: tally(0, 0, 0),
  biggestWin: meeting("2008-04-20", 5, 0), biggestDefeat: meeting("1990-09-09", 1, 4, { isHome: false }),
  longestUnbeaten: null, longestWinless: null,
  currentRun: { kind: "unbeaten", length: 3, from: meeting("2025-05-20", 2, 2, { shootout: "won" }), to: meeting("2026-08-09", 1, 1) },
  topScorers: [{ name: "Aarøy", goals: 6, url: "/personer/a" }, { name: "Castro", goals: 4, url: null }],
  goalsScored: 13, goalsWithScorer: 12, firstSeason: 1968, ...over,
});
const texts = (over: Partial<OpponentInsights> = {}, of: Partial<PressMatch> = {}) =>
  pressFacts({ ...match, ...of }, insights(over)).map((fact) => fact.text);

describe("fakta for redaksjoner", () => {
  it("skriver setninger som tåler å stå alene", () => {
    expect(texts()).toEqual([
      "AaFK og HamKam har møttes 10 ganger i serie, cup, europacup og kvalifisering: 4 seire, 2 uavgjort og 4 tap for AaFK, med 13–13 i mål.",
      "Borte mot HamKam har AaFK 1 seier, 1 uavgjort og 3 tap på 5 kamper, med 4–8 i mål.",
      "Forrige møte var HamKam–AaFK 1–1, 9. august 2026.",
      "AaFK har ikke tapt noen av de 3 siste kampene mot HamKam. Den første i rekka var AaFK–HamKam 2–2 (AaFK vant på straffer), 20. mai 2025.",
      "AaFKs største seier mot HamKam er AaFK–HamKam 5–0, 20. april 2008.",
      "AaFKs største tap mot HamKam er HamKam–AaFK 4–1, 9. september 1990.",
      "Aarøy har flest mål for AaFK mot HamKam: 6. Arkivet har en AaFK-målscorer på 12 av de 13 målene.",
    ]);
  });

  it("tier om hjemme og borte på nøytral bane, og om toppscoreren når for mange deler", () => {
    expect(texts({}, { neutralVenue: true }).some((text) => /^(Hjemme|Borte)/.test(text))).toBe(false);
    const many = ["A", "B", "C", "D"].map((name) => ({ name, goals: 2, url: null }));
    expect(texts({ topScorers: many }).some((text) => text.includes("flest mål"))).toBe(false);
    expect(texts({ topScorers: many.slice(0, 2) })).toContainEqual(expect.stringMatching(/^A og B har flest mål for AaFK mot HamKam: 2 hver\./));
  });

  it("sier det når lagene aldri har møttes", () => {
    const none = { home: tally(0, 0, 0), away: tally(0, 0, 0), lastMeeting: null, currentRun: null };
    expect(texts(none)).toEqual(["Arkivet har ingen tidligere kamp mellom AaFK og HamKam i serie eller cup."]);
  });

  it("tar med kilden på det som kopieres", () => {
    const facts = pressFacts(match, insights());
    expect(pressCopyText([facts[2]!])).toBe(`Forrige møte var HamKam–AaFK 1–1, 9. august 2026. (${PRESS_CREDIT})`);
    const whole = pressCopyText(facts, `${pressTitle(match)} · ${pressWhen(match)}`);
    expect(whole.split("\n")[0]).toBe("HamKam–AaFK · Søndag 7. mars 2027 kl. 18.00 · Norgesmesterskapet, 4. runde");
    expect(whole.endsWith(PRESS_CREDIT)).toBe(true);
  });
});

describe("siden for redaksjoner mot arkivet", () => {
  it("teller oppgjørene likt som kampene selv", () => {
    for (const upcoming of loadPressMatches("2026-01-01", 40)) {
      const found = getOpponentInsights(upcoming.opponentClubId);
      const db = open();
      const [row] = all<{ n: number; wins: number | null; losses: number | null }>(
        db,
        `SELECT count(*) AS n, sum(aafk_score > opponent_score) AS wins, sum(aafk_score < opponent_score) AS losses
           FROM matches WHERE opponent_club_id = ? AND status IN ('played', 'awarded') AND competition_type <> 'friendly'
            AND competition_type IN ('league', 'national_cup', 'european', 'playoff') AND aafk_score IS NOT NULL`,
        upcoming.opponentClubId,
      );
      db.close();
      expect(found.counted, upcoming.opponent).toBe(row!.n);
      const [first] = pressFacts(upcoming, found);
      if (row!.n > 1) expect(first!.text).toContain(`har møttes ${row!.n} ganger`);
      if (row!.n > 1) expect(first!.text).toMatch(new RegExp(`: ${row!.wins} seie?re?, \\d+ uavgjort og ${row!.losses} tap`));
      for (const fact of pressFacts(upcoming, found)) expect(fact.text).toMatch(/\.$/);
    }
  });

  it("har med de nærmeste milepælene blant dem lenger fram", () => {
    const near = getPendingMilestones();
    const far = getMilestonesInSight();
    expect(far?.matchId).toBe(near?.matchId);
    for (const milestone of near?.milestones ?? []) expect(far!.milestones).toContainEqual(milestone);
    for (const milestone of far?.milestones ?? []) {
      expect(milestone.target - milestone.count).toBeLessThanOrEqual(milestone.kind === "matches" ? 10 : 5);
    }
  });
});
