import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import {
  KRETSMESTER, MILESTONES, computeClubHistory, cupEdition, displayDate, eraOf, scoreLine, sentence,
  type ClubHistory,
} from "../lib/club-history.js";

let history: ClubHistory;
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-club-history-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  const db = open(dbPath);
  try { history = computeClubHistory(db, 2026); } finally { db.close(); }
}, 30_000);
afterAll(() => undefined);

describe("historiesiden mot hele arkivet", () => {
  // Milepælene er henvisninger. En kamp-ID som endres i data/, ville ellers
  // forsvunnet stille fra siden.
  it("finner alle milepælene og kretsmesterskapene den peker på", () => {
    const shown = history.eras.flatMap((era) => era.milestones).length;
    expect(shown).toBe(MILESTONES.length);
    expect(history.kretsmester.map((k) => k.year)).toEqual(KRETSMESTER.map((k) => k.year));
  });

  it("vet hvilke år som ikke har noen sesongside", () => {
    // Fem lenker på hundreårslinja ga 404.
    expect(history.years.filter((y) => !y.hasPage).map((y) => y.year)).toEqual([1914, 1941, 1942, 1943, 1944]);
  });

  it("har de to cupgullene med riktige resultater", () => {
    const golds = history.cupRuns.filter((r) => r.stage === "final" && r.won);
    expect(golds.map((g) => [g.edition, g.opponent, g.score])).toEqual([
      ["2009", "Molde FK", "2–2 e.o., 5–4 på straffer"],
      ["2011", "SK Brann", "2–1"],
    ]);
  });

  it("holder Norgesserien 1947–48 utenfor beste plassering på øverste nivå", () => {
    expect(history.bestTopTier).toEqual({ position: 4, years: [2010, 2013] });
  });

  it("legger hver milepæl i kapitlet årstallet hører til", () => {
    for (const era of history.eras) {
      for (const m of era.milestones) expect(eraOf(Number(m.date.slice(0, 4)))).toBe(era.id);
    }
  });

  it("har hjemmebanene i rekkefølge uten overlapp", () => {
    const grounds = history.grounds;
    expect(grounds.map((g) => g.id)).toEqual(["norvebana", "aksla-stadion", "kramyra-stadion", "color-line-stadion"]);
    for (let i = 1; i < grounds.length; i += 1) expect(grounds[i]!.from).toBeGreaterThanOrEqual(grounds[i - 1]!.to!);
  });
});

describe("hjelpefunksjonene", () => {
  it("skriver resultatet med ekstraomganger og straffer", () => {
    expect(scoreLine({ aafk_score: 2, opponent_score: 2, after_extra_time: 1, decided_on_penalties: 1, won_on_penalties: 1, pen_aafk: 5, pen_opp: 4 }))
      .toBe("2–2 e.o., 5–4 på straffer");
    expect(scoreLine({ aafk_score: 1, opponent_score: 0, after_extra_time: 0, decided_on_penalties: 0, won_on_penalties: null }))
      .toBe("1–0");
  });

  it("gir høstcupen to årstall, som sesongsidene", () => {
    expect(cupEdition(2025, "2026-04-22")).toBe("2025/26");
    expect(cupEdition(2025, "2025-06-25")).toBe("2025");
    expect(cupEdition(2011, "2011-11-06")).toBe("2011");
  });

  it("viser datoen så nøyaktig som kilden har den", () => {
    expect(displayDate("1914-06-25")).toBe("25. juni 1914");
    expect(displayDate("1977-04")).toBe("april 1977");
    expect(displayDate("1917")).toBe("1917");
  });

  it("dobler ikke punktum etter «e.o.»", () => {
    expect(sentence("Gjøvik/Lyn–AaFK 3–2 e.o.")).toBe("Gjøvik/Lyn–AaFK 3–2 e.o.");
    expect(sentence("AaFK–Rollon 2–2")).toBe("AaFK–Rollon 2–2.");
  });
});
