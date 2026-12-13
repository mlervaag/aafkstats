import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import { archivePathExists } from "../lib/archive-link.js";
import { playedSeasonSpan, totals } from "../lib/player-career.js";
import { loadStories, parseInline, runChecks, storyLinks, storyReferences, type Story } from "../lib/stories.js";

const appDir = resolve(import.meta.dirname, "../app");
const storiesDir = resolve(import.meta.dirname, "../content/historier");
const previousDbPath = process.env.AAFK_DB_PATH;
let dbPath: string;
let stories: Story[];

beforeAll(async () => {
  dbPath = join(mkdtempSync(join(tmpdir(), "aafk-stories-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
  stories = loadStories(storiesDir);
}, 60_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

/**
 * Historiene er skrevet for hånd, men hver påstand skal kunne kontrolleres.
 * Testen bygger hele arkivet og kjører kontrollene i hver fil: endres en kamp,
 * en oppstilling eller et kamptall så en setning ikke lenger stemmer, feiler den
 * her og ikke på siden.
 */
describe("historiene mot hele arkivet", () => {
  it("finner minst én historie", () => {
    expect(stories.length).toBeGreaterThan(0);
  });

  it("har unike adresser", () => {
    const slugs = stories.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("peker bare på kamper, personer, observasjoner og kilder som finnes", () => {
    const db = open(dbPath);
    try {
      const missing: string[] = [];
      const has = (sql: string, id: string) => db.prepare(sql).get(id) !== undefined;
      for (const story of stories) {
        const refs = storyReferences(story);
        for (const id of refs.matches) if (!has("SELECT 1 FROM matches WHERE match_id = ?", id)) missing.push(`${story.slug}: kamp ${id}`);
        for (const id of refs.people) if (!has("SELECT 1 FROM core_people WHERE id = ?", id)) missing.push(`${story.slug}: person ${id}`);
        for (const id of refs.observations) if (!has("SELECT 1 FROM core_historical_observations WHERE id = ?", id)) missing.push(`${story.slug}: observasjon ${id}`);
        for (const id of refs.sources) if (!has("SELECT 1 FROM core_sources WHERE id = ?", id)) missing.push(`${story.slug}: kilde ${id}`);
        for (const path of storyLinks(story)) if (!archivePathExists(db, path, appDir)) missing.push(`${story.slug}: lenke ${path}`);
      }
      expect(missing).toEqual([]);
    } finally { db.close(); }
  });

  it("har påstander som holder mot dataene", () => {
    const db = open(dbPath);
    try {
      const playerTotals = (personId: string) => {
        const matches = getPlayerMatches({ personId });
        const t = totals(matches);
        const span = playedSeasonSpan(matches);
        return { played: t.played, goals: t.goals, seasons: t.seasons, first: span?.first ?? null, last: span?.last ?? null };
      };
      expect(stories.flatMap((story) => runChecks(db, story, playerTotals))).toEqual([]);
    } finally { db.close(); }
  });

  it("har kontroller for hver historie", () => {
    for (const story of stories) expect(story.checks.length, story.slug).toBeGreaterThan(0);
  });
});

/**
 * Siden er skjult til det finnes nok historier: den kan åpnes med lenke, men
 * står ikke i menyen, i sitemapet eller i søkemotorene.
 */
describe("historiesidene er skjult", () => {
  it("står ikke i sitemapet eller i menyen", () => {
    expect(readFileSync(join(appDir, "sitemap.ts"), "utf8")).not.toContain("/historier");
    expect(readFileSync(resolve(appDir, "../components/SiteNavigation.tsx"), "utf8")).not.toContain("/historier");
  });

  it("ber søkemotorene la sidene være", () => {
    for (const file of ["historier/page.tsx", "historier/[slug]/page.tsx"]) {
      expect(readFileSync(join(appDir, file), "utf8"), file).toMatch(/robots: \{ index: false, follow: false \}/);
    }
  });
});

describe("lenkene i teksten", () => {
  it("deler opp tekst og lenker", () => {
    expect(parseInline("Tapte [1–6 for Skarbøvik](/kamp/x) i regn.")).toEqual([
      { text: "Tapte " }, { text: "1–6 for Skarbøvik", href: "/kamp/x" }, { text: " i regn." },
    ]);
  });
});
