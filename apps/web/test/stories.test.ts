import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import { getStoryMentions } from "../lib/story-mentions";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import { archivePathExists } from "../lib/archive-link.js";
import { playedSeasonSpan, totals } from "../lib/player-career.js";
import { featuredStories, loadStories, parseInline, runChecks, storyLinks, storyReferences, type Story } from "../lib/stories.js";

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

const checkAll = (db: ReturnType<typeof open>) => {
  const playerTotals = (personId: string) => {
    const matches = getPlayerMatches({ personId });
    const t = totals(matches);
    const span = playedSeasonSpan(matches);
    return { played: t.played, goals: t.goals, seasons: t.seasons, first: span?.first ?? null, last: span?.last ?? null };
  };
  return stories.flatMap((story) => runChecks(db, story, playerTotals));
};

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
      const slugs = new Set(stories.map((story) => story.slug));
      const has = (sql: string, id: string) => db.prepare(sql).get(id) !== undefined;
      for (const story of stories) {
        const refs = storyReferences(story);
        for (const id of refs.matches) if (!has("SELECT 1 FROM matches WHERE match_id = ?", id)) missing.push(`${story.slug}: kamp ${id}`);
        for (const id of refs.people) if (!has("SELECT 1 FROM core_people WHERE id = ?", id)) missing.push(`${story.slug}: person ${id}`);
        for (const id of refs.observations) if (!has("SELECT 1 FROM core_historical_observations WHERE id = ?", id)) missing.push(`${story.slug}: observasjon ${id}`);
        for (const id of refs.sources) if (!has("SELECT 1 FROM core_sources WHERE id = ?", id)) missing.push(`${story.slug}: kilde ${id}`);
        for (const path of storyLinks(story)) {
          // Historiene ligger i filer, ikke i arkivet, så lenker mellom dem slås opp her.
          const known = path.startsWith("/historier/") ? slugs.has(path.slice("/historier/".length)) : archivePathExists(db, path, appDir);
          if (!known) missing.push(`${story.slug}: lenke ${path}`);
        }
      }
      expect(missing).toEqual([]);
    } finally { db.close(); }
  });

  it("har påstander som holder mot dataene", () => {
    const db = open(dbPath);
    try {
      expect(checkAll(db)).toEqual([]);
    } finally { db.close(); }
  });

  it("holder også når den neste seriekampen er spilt", () => {
    // «Flest av 40 sesonger» sto uten sluttår, og ville gitt rød CI den dagen
    // første kamp i 2027 ble ført inn. En påstand om en avsluttet sesong skal
    // ikke falle på et vanlig resultat i en ny.
    const later = join(mkdtempSync(join(tmpdir(), "aafk-neste-kamp-")), "archive.sqlite");
    copyFileSync(dbPath, later);
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
    const writable = new DatabaseSync(later);
    writable.exec(`UPDATE core_matches
      SET status = 'played', home_score = 0, away_score = 0, aafk_score = 0, opponent_score = 0, goal_difference = 0, result = 'U',
          stats = (SELECT stats FROM core_matches WHERE status = 'played' AND stats IS NOT NULL ORDER BY match_date DESC LIMIT 1)
      WHERE id = (SELECT m.id FROM core_matches m JOIN core_competitions c ON c.id = m.competition_id
                   WHERE m.status = 'scheduled' AND c.type = 'league' ORDER BY m.match_date LIMIT 1)`);
    writable.close();
    const db = open(later);
    try {
      expect(checkAll(db)).toEqual([]);
    } finally { db.close(); }
  });

  it("har kontroller for hver historie", () => {
    for (const story of stories) expect(story.checks.length, story.slug).toBeGreaterThan(0);
  });
});

/** Historiene er åpne: i sitemapet, uten noindex, og med et nøkkeltall som står i teksten. */
describe("historiesidene er åpne", () => {
  it("står i sitemapet og ber ikke søkemotorene la dem være", () => {
    expect(readFileSync(join(appDir, "sitemap.ts"), "utf8")).toContain("/historier");
    for (const file of ["historier/page.tsx", "historier/[slug]/page.tsx"]) {
      expect(readFileSync(join(appDir, file), "utf8"), file).not.toMatch(/index: false/);
    }
  });

  it("tar med historiefilene i funksjonsbunten, så delingsbildene finner dem i produksjon", () => {
    expect(readFileSync(resolve(appDir, "../next.config.mjs"), "utf8")).toContain("content/historier/*.yaml");
  });

  it("har et nøkkeltall på delingsbildet som står i ingressen eller et avsnitt", () => {
    for (const story of stories) {
      const texts = [story.lede, ...story.blocks.flatMap((block) => ("text" in block ? [block.text] : []))].map((t) => t.replace(/\s+/g, " "));
      expect(texts.some((t) => t.includes(story.card.value)), story.slug).toBe(true);
    }
  });
});

describe("historiene på andre sider", () => {
  it("knytter kamper, personer og sesonger til historiene som handler om dem", () => {
    expect(getStoryMentions("/kamp/2026-08-16-aalesunds-fk-valerenga").map((m) => m.slug)).toContain("nedrykket-2026");
    expect(getStoryMentions("/personer/marcus-haagensen-reed").map((m) => m.slug)).toContain("reed-2026");
    expect(getStoryMentions("/sesong/1994").map((m) => m.slug)).toEqual(["klausen-og-ytterland-1994"]);
    // Kamper som bare står i kontrollene, gjør ikke det.
    expect(getStoryMentions("/kamp/2026-04-12-aalesunds-fk-kfum")).toEqual([]);
  });
});

describe("lenkene i teksten", () => {
  it("deler opp tekst og lenker", () => {
    expect(parseInline("Tapte [1–6 for Skarbøvik](/kamp/x) i regn.")).toEqual([
      { text: "Tapte " }, { text: "1–6 for Skarbøvik", href: "/kamp/x" }, { text: " i regn." },
    ]);
  });
});

describe("featuredStories", () => {
  const stories = loadStories();

  it("setter historien fra denne uka i et tidligere år først", () => {
    const story = stories.at(-1)!;
    const anniversary = `2030-${story.date.slice(5)}`;
    const near = stories.filter((s) => s.date.slice(5, 7) === story.date.slice(5, 7));
    expect(near.map((s) => s.slug)).toContain(featuredStories(stories, anniversary, 3)[0]!.slug);
  });

  it("gir ulike historier uke for uke, uten gjentak i samme utvalg", () => {
    const a = featuredStories(stories, "2030-01-07", 3).map((s) => s.slug);
    const b = featuredStories(stories, "2030-01-14", 3).map((s) => s.slug);
    expect(new Set(a).size).toBe(3);
    expect(a).not.toEqual(b);
  });
});
