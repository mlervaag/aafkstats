import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { all, open } from "@aafkstats/db";
import { computePlayerIndex, type PlayerIndexEntry } from "@aafkstats/query/services/player-index";
import { computeMatchInsights, type MatchInsights } from "@aafkstats/query/services/match-insights";
import { insightRows, lineText, lineupLines, milestoneLines, tableLine } from "../lib/match-insights.js";

let insights: Map<string, MatchInsights>;
let index: PlayerIndexEntry[];
let standings: { season: number; competition_id: string; played: number; points: number }[];
let seasonOf: Map<string, number>;
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-match-insights-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  const db = open(dbPath);
  try {
    insights = computeMatchInsights(db);
    index = computePlayerIndex(db);
    standings = all(db, "SELECT season, competition_id, played, points FROM core_standings WHERE club_id = 'aalesunds-fk'");
    seasonOf = new Map(all<{ id: string; season: number }>(db, "SELECT id, season FROM core_matches").map((r) => [r.id, r.season]));
  } finally {
    db.close();
  }
}, 60_000);

const player = (name: string, id: string | null = name.toLowerCase().replace(/ /g, "-")) => ({ id, name });

describe("innsikt på kampsidene, regnet fra arkivet", () => {
  it("nevner aldri en debut før lagoppstillingene er komplette", () => {
    for (const [id, entry] of insights) {
      for (const m of entry.milestones.filter((m) => m.kind === "debut" || m.kind === "first_goal")) {
        expect(m.exact).toBe(true);
        if (m.kind === "debut") expect(Number(id.slice(0, 4))).toBeGreaterThanOrEqual(1983);
      }
    }
  });

  it("teller kamper likt med spillersidene", () => {
    const counting = new Map(index.map((e) => [e.id, e]));
    for (const entry of insights.values()) {
      for (const m of entry.milestones) {
        if (!m.player.id) continue;
        const player = counting.get(m.player.id)!;
        if (m.kind === "matches") {
          expect(m.count % 50).toBe(0);
          expect(m.count).toBeLessThanOrEqual(player.playedCounting);
        }
        if (m.kind === "goals") {
          expect(m.count % 25).toBe(0);
          expect(m.count).toBeLessThanOrEqual(player.goalsCounting);
        }
        if (m.kind === "last") expect({ id: m.player.id, count: m.count }).toEqual({ id: m.player.id, count: player.playedCounting });
      }
    }
  });

  it("gir sluttabellens poeng etter siste seriekamp", () => {
    const last = new Map<string, { played: number; points: number }>();
    for (const [id, entry] of insights) {
      if (!entry.table) continue;
      const key = String(seasonOf.get(id));
      const prev = last.get(key);
      if (!prev || entry.table.played > prev.played) last.set(key, entry.table);
    }
    expect(last.size).toBeGreaterThan(60);
    for (const [season, table] of last) {
      // En sesong kan ha to serier; tabellen med like mange kamper er den riktige.
      const rows = standings.filter((s) => s.season === Number(season) && s.played === table.played);
      expect({ season, points: rows.map((r) => r.points) }).toEqual({ season, points: expect.arrayContaining([table.points]) });
    }
  });

  it("ser at startelleveren var uendret gjennom opprykket i 2025", () => {
    const rows = insightRows(insights.get("2025-11-30-kongsvinger-aalesunds-fk"), 2025);
    expect(rows.lineup?.map(lineText)).toEqual(["Uendret for 6. seriekamp på rad"]);
  });
});

describe("teksten", () => {
  it("samler debuter i én setning og sier «registrerte» når tallet ikke er sikkert", () => {
    const lines = milestoneLines([
      { kind: "matches", player: player("Ola Nordmann"), count: 100, exact: false },
      { kind: "debut", player: player("Kari A"), count: 1, exact: true },
      { kind: "debut", player: player("Per B"), count: 1, exact: true },
    ]).map(lineText);
    expect(lines).toEqual([
      "Ola Nordmann spilte sin 100. registrerte kamp i serie og cup.",
      "Kari A og Per B spilte sin første kamp for AaFK.",
    ]);
  });

  it("sier hvor mange kamper det ble etter siste kamp", () => {
    const [line] = milestoneLines([{ kind: "last", player: player("Ola Nordmann"), count: 212, exact: true }]);
    expect(lineText(line!)).toBe("Ola Nordmann spilte sin siste kamp for AaFK. Det ble 212 kamper i serie og cup.");
  });

  it("venter med tabellen til tredje seriekamp og sier fra om to poeng for seier", () => {
    expect(tableLine({ points: 3, played: 2, position: 4 }, 2010)).toBeNull();
    expect(lineText(tableLine({ points: 32, played: 29, position: 14 }, 2010)!)).toBe("14. plass med 32 poeng etter 29 seriekamper");
    expect(lineText(tableLine({ points: 9, played: 7, position: null }, 1975)!)).toBe("9 poeng etter 7 seriekamper · to poeng for seier");
  });

  it("lister inn og ut med lenke til kampen det sammenlignes med", () => {
    const lines = lineupLines({ previousId: "x", in: [player("A"), player("B")], out: [player("C"), player("D")], sameRun: 1 })!;
    expect(lines.map(lineText)).toEqual(["Inn: A og B", "Ut: C og D", "Sammenlignet med forrige seriekamp"]);
    expect(lines.flat().find((p) => p.href === "/kamp/x")).toBeDefined();
  });
});
