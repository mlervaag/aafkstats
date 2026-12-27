import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { loadArchive } from "@aafkstats/schema/load";
import { loadMatchIndex, loadOpponents } from "../lib/archive.js";
import { getDerivedPlayers } from "../lib/derived-players.js";
import { getPersonIds } from "../lib/people.js";
import { resolveRetiredMatchId, type MatchIdEntry } from "../lib/retired-match.js";
import nextConfig from "../next.config.mjs";
import retiredPaths from "../retired-paths.json";

/**
 * En adresse som har eksistert, skal fortsette å virke.
 *
 * Arkivet hadde 71 adresser som ga 404 etter at klubber var slått sammen,
 * personfiler rettet og kamper flyttet. Sju av dem var viderekoblet for hånd.
 */

const entry = (matchId: string): MatchIdEntry => ({ matchId, date: matchId.slice(0, 10) });

describe("utgått kampadresse", () => {
  const index = [
    entry("2004-04-12-aalesunds-fk-fk-haugesund"),
    entry("2020-06-24-aalesunds-fk-sk-brann"),
    entry("2026-08-30-viking-aalesunds-fk"),
    entry("2026-05-29-aalesunds-fk-hamarkameratene"),
    // To kamper samme dag: turneringsdager fantes i arkivets eldste år.
    entry("1925-06-07-aalesunds-fk-rollon"),
    entry("1925-06-07-aalesunds-fk-kfk"),
    // Samme to lag igjen senere i sesongen — ikke en flyttet kamp.
    entry("1987-05-16-aalesunds-fk-hodd"),
  ];

  it("finner kampen når klubben har fått ny id", () => {
    expect(resolveRetiredMatchId("2004-04-12-aalesunds-fk-haugesund", index)).toBe(
      "2004-04-12-aalesunds-fk-fk-haugesund",
    );
    expect(resolveRetiredMatchId("2020-06-24-aalesunds-fk-brann", index)).toBe(
      "2020-06-24-aalesunds-fk-sk-brann",
    );
  });

  it("finner kampen når den er flyttet en dag", () => {
    expect(resolveRetiredMatchId("2026-08-29-viking-aalesunds-fk", index)).toBe(
      "2026-08-30-viking-aalesunds-fk",
    );
  });

  it("tåler tegn som fulgte med da lenka ble limt inn i tekst", () => {
    expect(resolveRetiredMatchId("2026-05-29-aalesunds-fk-hamarkameratene:", index)).toBe(
      "2026-05-29-aalesunds-fk-hamarkameratene",
    );
    expect(resolveRetiredMatchId("2026-05-29-aalesunds-fk-hamarkameratene%3A", index)).toBe(
      "2026-05-29-aalesunds-fk-hamarkameratene",
    );
  });

  it("lar klubbnavnet avgjøre når det ble spilt flere kamper samme dag", () => {
    expect(resolveRetiredMatchId("1925-06-07-rollon-aalesunds-fk", index)).toBe(
      "1925-06-07-aalesunds-fk-rollon",
    );
  });

  it("gjetter ikke", () => {
    // To kamper den dagen, og adressen peker ikke på noen av dem.
    expect(resolveRetiredMatchId("1925-06-07-aalesunds-fk-kristiansund", index)).toBeNull();
    // Samme lag, men flere uker unna: en annen kamp, ikke en flyttet.
    expect(resolveRetiredMatchId("1987-06-24-aalesunds-fk-hodd", index)).toBeNull();
    // Ingen kamp den dagen, og ingen med de lagene i nærheten.
    expect(resolveRetiredMatchId("1985-08-21-faaberg-aalesunds-fk", index)).toBeNull();
    expect(resolveRetiredMatchId("ikke-en-kamp", index)).toBeNull();
    expect(resolveRetiredMatchId("2026-13-45-aalesunds-fk-viking", index)).toBeNull();
    expect(resolveRetiredMatchId("%E0%A4%A", index)).toBeNull();
  });
});

describe("utgåtte adresser mot det ekte arkivet", () => {
  const previousDbPath = process.env.AAFK_DB_PATH;
  beforeAll(async () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-retired-paths-")), "archive.sqlite");
    await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
    process.env.AAFK_DB_PATH = dbPath;
  }, 30_000);
  afterAll(() => {
    if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
    else process.env.AAFK_DB_PATH = previousDbPath;
  });

  /**
   * Kampadresser arkivet har hatt, hentet fra git-historikken. De sju siste sto
   * tidligere som håndskrevne viderekoblinger; fire av dem etter 404-funn i
   * Search Console.
   */
  const RETIRED_MATCH_IDS = [
    "1927-09-11-aalesunds-fk-odd",
    "1983-05-15-mjolner-narvik-aalesunds-fk",
    "1983-09-04-aalesunds-fk-mjolner-narvik",
    "1990-06-10-aalesunds-fk-hamkam",
    "1990-09-09-hamkam-aalesunds-fk",
    "1993-06-22-aalesunds-fk-vif-fotball",
    "1996-06-29-byasen-toppfotb-aalesunds-fk",
    "1996-09-22-aalesunds-fk-byasen-toppfotb",
    "1998-06-28-odd-aalesunds-fk",
    "1998-10-18-aalesunds-fk-odd",
    "1999-05-16-skarbovik-il-fotball-aalesunds-fk",
    "1999-06-13-aalesunds-fk-orsta-il-fotball",
    "1999-07-07-volda-ti-fotball-aalesunds-fk",
    "1999-08-08-aalesunds-fk-skarbovik-il-fotball",
    "1999-09-12-orsta-il-fotball-aalesunds-fk",
    "1999-09-19-aalesunds-fk-volda-ti-fotball",
    "2000-04-24-stranda-il-fotball-aalesunds-fk",
    "2000-05-16-aalesunds-fk-skarbovik-il-fotball",
    "2000-06-25-aalesunds-fk-spjelkavik-il-fotball",
    "2000-07-16-aalesunds-fk-stranda-il-fotball",
    "2000-08-06-skarbovik-il-fotball-aalesunds-fk",
    "2000-09-24-spjelkavik-il-fotball-aalesunds-fk",
    "2001-05-24-haugesund-aalesunds-fk",
    "2001-09-02-aalesunds-fk-haugesund",
    "2002-06-19-haugesund-aalesunds-fk",
    "2002-10-06-aalesunds-fk-haugesund",
    "2004-04-12-aalesunds-fk-haugesund",
    "2004-07-11-haugesund-aalesunds-fk",
    "2006-04-17-aalesunds-fk-haugesund",
    "2006-08-06-haugesund-aalesunds-fk",
    "2010-04-14-haugesund-aalesunds-fk",
    "2010-09-26-aalesunds-fk-haugesund",
    "2020-06-24-aalesunds-fk-brann",
    "1925-08-30-aalesunds-fk-kristiansund",
    "1945-09-02-kristiansund-aalesunds-fk",
    "1993-05-12-aalesunds-fk-kristiansund",
    "2026-08-29-viking-aalesunds-fk",
    "2026-10-18-kristiansund-aalesunds-fk",
    "2026-11-01-aalesunds-fk-sandefjord",
    "2026-12-06-aalesunds-fk-bodo-glimt",
  ];

  it("fører hver gammel kampadresse til en kamp som finnes", () => {
    const index = loadMatchIndex();
    const live = new Map(index.map((match) => [match.matchId, match.date]));
    const unresolved: string[] = [];
    for (const old of RETIRED_MATCH_IDS) {
      expect(live.has(old), `${old} er i bruk igjen og skal ut av lista`).toBe(false);
      const current = resolveRetiredMatchId(old, index);
      const date = current === null ? undefined : live.get(current);
      // Målet skal være en kamp fra de samme dagene, ikke bare en kamp.
      const days = date === undefined
        ? Infinity
        : Math.abs(Date.parse(date) - Date.parse(old.slice(0, 10))) / 86_400_000;
      if (days > 3) unresolved.push(`${old} → ${current}`);
    }
    expect(unresolved).toEqual([]);
  });

  it("viderekobler personer og motstandere bare til sider som finnes", () => {
    const live = {
      personer: new Set([...getPersonIds(), ...getDerivedPlayers().map((player) => player.id)]),
      motstander: new Set(loadOpponents().map((opponent) => opponent.id)),
    };
    const problems: string[] = [];
    for (const section of ["personer", "motstander"] as const) {
      const ids: Record<string, string> = retiredPaths[section];
      for (const [from, to] of Object.entries(ids)) {
        // En kilde som finnes igjen, ville skjult den ekte siden bak viderekoblingen.
        if (live[section].has(from)) problems.push(`/${section}/${from} er i bruk og kan ikke viderekobles`);
        if (!live[section].has(to)) problems.push(`/${section}/${from} peker på /${section}/${to}, som ikke finnes`);
        if (to in ids) problems.push(`/${section}/${from} peker på en adresse som selv er utgått`);
      }
    }
    expect(problems).toEqual([]);
  });

  /**
   * En personfil som er slått sammen inn i en annen, fører den gamle ID-en i
   * `formerIds`. Adressen den hadde, kan stå i bokmerker, søkemotorer og lenker
   * fra andre sider, og den skal føre til personen den ble slått sammen med.
   */
  it("viderekobler hver tidligere person-ID til personen den ble slått sammen med", async () => {
    const archive = await loadArchive(resolve(import.meta.dirname, "../../../data"));
    const ids: Record<string, string> = retiredPaths.personer;
    const problems: string[] = [];
    for (const person of archive.people) {
      for (const former of person.formerIds ?? []) {
        if (ids[former] !== person.id) {
          problems.push(`/personer/${former} skal viderekobles til /personer/${person.id} i retired-paths.json`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("gir Next én permanent viderekobling per utgått adresse", async () => {
    // Sidene som ble en del av Bidra, videresendes også. De prøves i entry-points.test.ts.
    const sections = Object.keys(retiredPaths).map((section) => `/${section}/`);
    const redirects = ((await nextConfig.redirects?.()) ?? [])
      .filter(({ source }) => sections.some((section) => source.startsWith(section)));
    expect(redirects).toContainEqual({
      source: "/personer/olaf-bigset",
      destination: "/personer/olaf-bigseth",
      permanent: true,
    });
    expect(redirects).toContainEqual({
      source: "/motstander/haugesund",
      destination: "/motstander/fk-haugesund",
      permanent: true,
    });
    const expected = Object.values(retiredPaths).reduce((sum, ids) => sum + Object.keys(ids).length, 0);
    expect(redirects).toHaveLength(expected);
    expect(new Set(redirects.map((redirect) => redirect.source)).size).toBe(expected);
  });
});
