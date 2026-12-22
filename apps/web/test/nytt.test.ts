import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { nowInOslo } from "../lib/date.js";
import { INTERNAL_TERMS, groupByMonth, linkNames, loadNews, sortNews, uniqueNames, type NewsEntry } from "../lib/nytt.js";

/**
 * «Nytt i arkivet» er skrevet for hånd i hver PR. Testene her er det som holder
 * linjene i samme form og stil når mange økter skriver dem uten å se hverandres.
 */

function dirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "nytt-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

describe("linjene i content/nytt", () => {
  const entries = loadNews();

  it("leses uten feil og er ikke tomme", () => {
    expect(entries.length).toBeGreaterThan(100);
  });

  it("holder seg unna interne ord", () => {
    const offending = entries.filter((entry) =>
      INTERNAL_TERMS.some((term) => entry.text.toLowerCase().includes(term)),
    );
    expect(offending.map((entry) => entry.text)).toEqual([]);
  });

  it("har gyldige kalenderdatoer, ingen fram i tid", () => {
    // Norsk dato, ikke UTC: en linje skrevet like over midnatt skal ikke
    // regnes som fram i tid den første timen.
    const today = nowInOslo().date;
    for (const entry of entries) {
      expect(Number.isNaN(Date.parse(entry.date)), entry.date).toBe(false);
      expect(entry.date <= today, `${entry.date} ligger fram i tid`).toBe(true);
    }
  });
});

describe("loadNews", () => {
  it("leser alle yaml-filene og hopper over resten", () => {
    const dir = dirWith({
      "a.yaml": "- date: 2026-12-01\n  text: Første linje lagt inn.\n",
      "b.yaml": "- date: 2026-12-02\n  pr: 12\n  text: Andre linje lagt inn.\n",
      "README.md": "# ikke en linje",
    });
    expect(loadNews(dir).map((entry) => entry.text)).toEqual([
      "Andre linje lagt inn.",
      "Første linje lagt inn.",
    ]);
  });

  it("stopper med filnavnet når en linje mangler punktum", () => {
    const dir = dirWith({ "feil.yaml": "- date: 2026-12-01\n  text: Uten punktum til slutt\n" });
    expect(() => loadNews(dir)).toThrow(/feil\.yaml.*punktum/);
  });

  it("stopper på felt som ikke hører hjemme", () => {
    const dir = dirWith({ "feil.yaml": "- date: 2026-12-01\n  tekst: Feil feltnavn.\n" });
    expect(() => loadNews(dir)).toThrow(/feil\.yaml/);
  });

  it("stopper på en dato i feil form", () => {
    const dir = dirWith({ "feil.yaml": "- date: 1.12.2026\n  text: Dato på feil form.\n" });
    expect(() => loadNews(dir)).toThrow(/ÅÅÅÅ-MM-DD/);
  });
});

describe("sortNews", () => {
  const line = (date: string, text: string, pr?: number): NewsEntry => ({ date, text, pr });

  it("setter nyeste dato først, og høyeste PR-nummer først samme dag", () => {
    const sorted = sortNews([
      line("2026-12-01", "a.", 10),
      line("2026-12-02", "b.", 11),
      line("2026-12-02", "c.", 14),
      line("2026-12-02", "d."),
    ]);
    expect(sorted.map((entry) => entry.text)).toEqual(["d.", "c.", "b.", "a."]);
  });

  it("beholder rekkefølgen fra fila for linjer fra samme PR", () => {
    const sorted = sortNews([
      line("2026-12-02", "hovedsaken.", 12),
      line("2026-12-02", "i tillegg.", 12),
      line("2026-12-01", "eldre.", 11),
    ]);
    expect(sorted.map((entry) => entry.text)).toEqual(["hovedsaken.", "i tillegg.", "eldre."]);
  });
});

describe("groupByMonth", () => {
  it("deler opp per måned med norsk overskrift", () => {
    const months = groupByMonth([
      { date: "2026-12-02", text: "b." },
      { date: "2026-12-01", text: "a." },
      { date: "2026-11-30", text: "c." },
    ]);
    expect(months.map((month) => [month.label, month.entries.length])).toEqual([
      ["Desember 2026", 2],
      ["November 2026", 1],
    ]);
  });
});

describe("linkNames", () => {
  const people = uniqueNames([
    { id: "arne-finsnes", name: "Arne Finsnes" },
    { id: "karl-johan", name: "Karl Johan" },
    { id: "karl-johan-johannessen", name: "Karl Johan Johannessen" },
    { id: "jan-hansen-1950", name: "Jan Hansen" },
    { id: "jan-hansen-1990", name: "Jan Hansen" },
    { id: "ronaldo", name: "Ronaldo" },
  ]);

  it("lenker fullt navn og lar resten stå, også med eieform", () => {
    expect(linkNames("Med Arne Finsnes' 28 mål i 1960.", people)).toEqual([
      { text: "Med " }, { text: "Arne Finsnes", href: "/personer/arne-finsnes" }, { text: "' 28 mål i 1960." },
    ]);
  });

  it("velger det lengste navnet, og lar navn på to personer eller ett ord være", () => {
    expect(linkNames("Karl Johan Johannessen, Jan Hansen og Ronaldo.", people)).toEqual([
      { text: "Karl Johan Johannessen", href: "/personer/karl-johan-johannessen" }, { text: ", Jan Hansen og Ronaldo." },
    ]);
  });
});

describe("lenkene i content/nytt", () => {
  // En kamp-ID eller personside som endres i data/, ville ellers gitt en død
  // lenke på siden folk kommer til fra delte innlegg.
  it("peker på sider som finnes i arkivet", async () => {
    const { loadValidateAndBuild } = await import("@aafkstats/db/build");
    const { open } = await import("@aafkstats/db");
    const { archivePathExists } = await import("../lib/archive-link.js");
    const dbPath = join(mkdtempSync(join(tmpdir(), "nytt-lenker-")), "archive.sqlite");
    await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
    const db = open(dbPath);
    try {
      const appDir = resolve(import.meta.dirname, "../app");
      const dead = loadNews()
        .filter((entry) => entry.link && !archivePathExists(db, entry.link, appDir))
        .map((entry) => `${entry.date}: ${entry.link}`);
      expect(dead).toEqual([]);
    } finally {
      db.close();
    }
  }, 60_000);
});
