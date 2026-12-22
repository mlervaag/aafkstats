import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { providerRef } from "@aafkstats/schema";
import { askForSeason, askOfTheDay, loadWanted, loadWantedAsk } from "../lib/wanted.js";

/**
 * «Etterlyst» bygges av arkivet slik det er. Testene holder på formen, ikke på
 * hvilke hull som finnes: et hull som fylles, skal bare forsvinne fra lista.
 */
const previousDbPath = process.env.AAFK_DB_PATH;
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-wanted-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 60_000);
afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

describe("etterlyst", () => {
  it("gir hvert spørsmål en unik adresse som kan brukes i en lenke", () => {
    const { asks } = loadWanted();
    expect(asks.length).toBeGreaterThan(0);
    expect(new Set(asks.map((ask) => ask.id)).size).toBe(asks.length);
    for (const ask of asks) expect(ask.id).toMatch(/^[a-z0-9-]+$/);
  });

  it("peker hvert målscorerspørsmål på kampen det gjelder", () => {
    for (const ask of loadWanted().asks.filter((a) => a.group === "malscorer")) {
      expect(ask.scope).toBe("match");
      expect(ask.href).toBe(`/kamp/${ask.targetId}`);
      expect(ask.id.startsWith(`malscorer-${ask.targetId}-`)).toBe(true);
      expect(ask.question).toMatch(/\?/);
    }
  });

  it("stiller ett spørsmål per sesong med trenerbytte uten dato", () => {
    const coaches = loadWanted().asks.filter((a) => a.group === "trenerbytte");
    expect(new Set(coaches.map((a) => a.targetId)).size).toBe(coaches.length);
    for (const ask of coaches) {
      expect(ask.scope).toBe("season");
      expect(ask.context).toContain(" og ");
    }
  });

  it("finner spørsmålet igjen fra adressen, og ingenting for en adresse som ikke finnes", () => {
    const first = loadWanted().asks[0]!;
    expect(loadWantedAsk(first.id)).toEqual(first);
    expect(loadWantedAsk("finnes-ikke")).toBeUndefined();
  });

  it("velger samme spørsmål hele dagen og et nytt dagen etter, fra år noen kan huske", () => {
    const { asks } = loadWanted();
    const today = askOfTheDay(asks, "2026-12-22")!;
    expect(askOfTheDay(asks, "2026-12-22")).toEqual(today);
    expect(askOfTheDay(asks, "2026-12-23")!.id).not.toBe(today.id);
    expect(today.year).toBeGreaterThanOrEqual(1960);
    expect(askOfTheDay([], "2026-12-22")).toBeUndefined();
  });

  it("finner et spørsmål for sesongen, og ingenting når sesongen ikke har noen", () => {
    const first = loadWanted().asks[0]!;
    expect(askForSeason(first.season)!.season).toBe(first.season);
    expect(askForSeason(1800)).toBeUndefined();
  });

  it("holder kampene uten noen kjent målscorer utenfor spørsmålene med egen adresse", () => {
    const { asks, withoutScorers } = loadWanted();
    const asked = new Set(asks.map((a) => a.targetId));
    for (const match of withoutScorers) {
      expect(match.goals).toBeGreaterThan(0);
      expect(match.missing).toBeGreaterThan(0);
      expect(match.missing).toBeLessThanOrEqual(match.goals);
      // En kamp uten en eneste kjent målscorer har ingen hendelse å spørre ved.
      if (match.missing === match.goals) expect(asked.has(match.matchId)).toBe(false);
    }
  });

});

describe("takk til bidragsyteren", () => {
  it("tar imot et navn på et bidrag fra skjemaet", () => {
    expect(providerRef.safeParse({ providerId: "contribution", fields: ["events"], contributor: "Ola" }).success).toBe(true);
  });

  it("avviser et navn på en datakilde der det ikke er noen å takke", () => {
    expect(providerRef.safeParse({ providerId: "fotmob", fields: [], contributor: "Ola" }).success).toBe(false);
  });
});
