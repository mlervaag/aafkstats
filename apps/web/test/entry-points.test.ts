import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import nextConfig from "../next.config.mjs";

/**
 * Inngangene til arkivet: menyen, forsiden og siden for den som vil hjelpe til.
 *
 * I desember 2026 hadde menyen 14 valg, forsiden sendte leseren til de samme
 * sidene tre ganger, og den som ville bidra, måtte velge mellom fem sider. Hver av
 * dem kom med hver sin gode grunn, og ingen test sa fra da summen ble for stor.
 */
// Next setter inn React selv i komponentene. Vitest gjør ikke det.
vi.stubGlobal("React", React);

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => path.current,
  useRouter: () => ({ push: () => {}, prefetch: () => {} }),
}));

const previousDbPath = process.env.AAFK_DB_PATH;
let dir: string;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "aafk-entry-"));
  const dbPath = join(dir, "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);
afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
  rmSync(dir, { recursive: true, force: true });
});

/** Adressene i lenkene, uten det etter «#», i den rekkefølgen de står. */
function links(html: string): string[] {
  return [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, "&"));
}
const render = (component: React.ComponentType) => renderToStaticMarkup(React.createElement(component));

describe("menyen", () => {
  it("har høyst 12 valg, og viser dem alle på både stor og liten skjerm", async () => {
    const { MobileMenu, PrimaryNavigation } = await import("../components/SiteNavigation.js");
    const large = links(render(PrimaryNavigation));
    expect(large.length).toBeLessThanOrEqual(12);
    expect(new Set(links(render(MobileMenu)))).toEqual(new Set(large));
  });

  it("samler det for utviklere under Om arkivet", async () => {
    const { PrimaryNavigation } = await import("../components/SiteNavigation.js");
    const { default: AboutPage } = await import("../app/om/page.js");
    const menu = links(render(PrimaryNavigation));
    const about = links(render(AboutPage));
    for (const href of ["/data", "/utviklere"]) {
      expect(menu, href).not.toContain(href);
      expect(about, href).toContain(href);
      path.current = href;
      expect(render(PrimaryNavigation), href).toMatch(/<a [^>]*href="\/om"[^>]*aria-current="page"/);
    }
    path.current = "/";
  });
});

describe("forsiden", () => {
  it("sender leseren til hver side bare én gang", async () => {
    const { default: Home } = await import("../app/page.js");
    const internal = links(render(Home)).filter((href) => /^\/[a-z-]+$/.test(href));
    expect(internal.length).toBeGreaterThan(8);
    expect(internal.filter((href, index) => internal.indexOf(href) !== index)).toEqual([]);
  });
});

describe("Bidra", () => {
  it("har alle spørsmålene, sakene og hullene på samme side", async () => {
    const { default: ContributePage } = await import("../app/bidra/page.js");
    const { loadWanted } = await import("../lib/wanted.js");
    const { loadVerificationCases } = await import("../lib/verifications.js");
    const { loadMissingOverview } = await import("../lib/missing.js");
    const html = render(ContributePage);
    const found = new Set(links(html));

    const { asks, withoutScorers } = loadWanted();
    expect(asks.length).toBeGreaterThan(100);
    expect(asks.filter((ask) => !found.has(`/etterlyst/${ask.id}`))).toEqual([]);
    expect(withoutScorers.filter((match) => !found.has(`/kamp/${match.matchId}`))).toEqual([]);

    const cases = loadVerificationCases("open");
    expect(cases.length).toBeGreaterThan(10);
    expect(cases.filter((item) => !found.has(item.href))).toEqual([]);

    const missing = loadMissingOverview();
    expect(missing.historicalResults.seasons.filter((row) => !found.has(`/sesong/${row.season}`))).toEqual([]);
    expect(missing.unresolvedPeople.items.filter((person) => !found.has(person.url))).toEqual([]);

    for (const id of ["sporsmal", "saker", "mangler"]) expect(html).toContain(`id="${id}"`);
  });

  it("sier ikke at kvalifiseringskampene mangler", async () => {
    // De står i serien de gjaldt opprykk til: Tromsdalen 1999, Sogndal 2008 og flere.
    const { default: ContributePage } = await import("../app/bidra/page.js");
    expect(render(ContributePage)).not.toMatch(/kvalifisering mangler/i);
  });

  it("tar imot de gamle adressene", async () => {
    const redirects = new Map(((await nextConfig.redirects?.()) ?? []).map((entry) => [entry.source, entry]));
    for (const [source, destination] of [
      ["/etterlyst", "/bidra#sporsmal"],
      ["/mangler", "/bidra#saker"],
      ["/mangler/saker", "/bidra#saker"],
      ["/mangler/oversikt", "/bidra#mangler"],
    ]) {
      expect(redirects.get(source!), source).toEqual({ source, destination, permanent: true });
    }
  });
});
