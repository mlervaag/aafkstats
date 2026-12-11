import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import RootImage from "../app/opengraph-image.js";
import SeasonImage, * as seasonModule from "../app/sesong/[year]/opengraph-image.js";
import * as seasonTwitter from "../app/sesong/[year]/twitter-image.js";
import MatchImage, * as matchModule from "../app/kamp/[id]/opengraph-image.js";
import * as matchTwitter from "../app/kamp/[id]/twitter-image.js";
import OpponentImage from "../app/motstander/[id]/opengraph-image.js";
import PersonImage, * as personModule from "../app/personer/[id]/opengraph-image.js";
import RecordImage from "../app/rekorder/[id]/opengraph-image.js";
import DayImage from "../app/pa-denne-dagen/[dato]/opengraph-image.js";
import FactImage, * as factModule from "../app/personer/[id]/fakta/[fakta]/opengraph-image.js";
import { loadPlayerFacts } from "../lib/player-fact.js";
import { getRecords } from "@aafkstats/query";
import { RECORD_ENTRIES, recordFacts } from "../lib/record-share.js";

/**
 * Bildene tegnes helt ut, ikke bare opprettes.
 *
 * Et `ImageResponse` tegner først når noen leser kroppen. En test som bare så
 * på statuskoden, ville sluppet gjennom et bilde som feiler i tegningen, for
 * eksempel et element bildegeneratoren ikke støtter.
 */
async function png(response: Response): Promise<Uint8Array> {
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("image/png");
  const bytes = new Uint8Array(await response.arrayBuffer());
  // PNG-signaturen.
  expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  return bytes;
}

const previousDbPath = process.env.AAFK_DB_PATH;

beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-og-test-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../fixtures/data"), dbPath);
  process.env.AAFK_DB_PATH = dbPath;
}, 30_000);

afterAll(() => {
  if (previousDbPath === undefined) delete process.env.AAFK_DB_PATH;
  else process.env.AAFK_DB_PATH = previousDbPath;
});

describe("delingsbildene", () => {
  it("tegner forsidebildet", async () => {
    await png(RootImage());
  });

  it("tegner en sesong, og et reservebilde for et år arkivet ikke har", async () => {
    await png(await SeasonImage({ params: Promise.resolve({ year: "1998" }) }));
    await png(await SeasonImage({ params: Promise.resolve({ year: "1800" }) }));
  });

  it("gir sesongbildet en alt-tekst med innholdet", async () => {
    const [meta] = await seasonModule.generateImageMetadata({ params: { year: "1998" } });
    expect(meta!.alt).toMatch(/^AaFK 1998 i /);
    expect(meta!.size).toEqual({ width: 1200, height: 630 });
  });

  it("tegner en kamp, og et reservebilde for en ukjent kamp", async () => {
    await png(await MatchImage({ params: Promise.resolve({ id: "1998-08-16-aalesunds-fk-sk-brann" }) }));
    await png(await MatchImage({ params: Promise.resolve({ id: "2024-11-24-sk-brann-aalesunds-fk" }) }));
    await png(await MatchImage({ params: Promise.resolve({ id: "finnes-ikke" }) }));
    const [meta] = await matchModule.generateImageMetadata({ params: { id: "1998-08-16-aalesunds-fk-sk-brann" } });
    expect(meta!.alt).toContain("SK Brann");
  });

  it("tegner en motstander", async () => {
    await png(await OpponentImage({ params: Promise.resolve({ id: "sk-brann" }) }));
    await png(await OpponentImage({ params: Promise.resolve({ id: "finnes-ikke" }) }));
  });

  it("tegner en spiller, en person uten kamper og et reservebilde", async () => {
    await png(await PersonImage({ params: Promise.resolve({ id: "tor-hogne-aaroy" }) }));
    await png(await PersonImage({ params: Promise.resolve({ id: "jan-jonsson" }) }));
    await png(await PersonImage({ params: Promise.resolve({ id: "finnes-ikke" }) }));
    const [meta] = await personModule.generateImageMetadata({ params: { id: "tor-hogne-aaroy" } });
    expect(meta!.alt).toContain("Tor Hogne Aarøy");
  });

  it("tegner hvert faktum om en spiller, og et reservebilde", async () => {
    const facts = loadPlayerFacts("tor-hogne-aaroy");
    expect(facts?.length).toBeGreaterThan(0);
    for (const { fact } of facts!) await png(await FactImage({ params: Promise.resolve({ id: "tor-hogne-aaroy", fakta: fact.id }) }));
    await png(await FactImage({ params: Promise.resolve({ id: "tor-hogne-aaroy", fakta: "finnes-ikke" }) }));
    await png(await FactImage({ params: Promise.resolve({ id: "finnes-ikke", fakta: "forste-kamp" }) }));
    const [meta] = await factModule.generateImageMetadata({ params: { id: "tor-hogne-aaroy", fakta: facts![0]!.fact.id } });
    expect(meta!.alt).toContain("Tor Hogne Aarøy");
  });

  it("tegner hver rekord som finnes, og et reservebilde for en ukjent", async () => {
    const facts = recordFacts(getRecords());
    expect(facts.length).toBeGreaterThan(0);
    for (const fact of facts) await png(await RecordImage({ params: Promise.resolve({ id: fact.id }) }));
    await png(await RecordImage({ params: Promise.resolve({ id: "finnes-ikke" }) }));
  });

  it("tegner «På denne dagen» for en dato med og uten kamper, og et reservebilde", async () => {
    await png(await DayImage({ params: Promise.resolve({ dato: "16-august" }) }));
    await png(await DayImage({ params: Promise.resolve({ dato: "1-januar" }) }));
    await png(await DayImage({ params: Promise.resolve({ dato: "31-april" }) }));
  });

  it("har unike rekord-ID-er som kan stå i en adresse", () => {
    const ids = RECORD_ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it("bruker samme bilde til X som til Open Graph", () => {
    expect(seasonTwitter.default).toBe(seasonModule.default);
    expect(matchTwitter.default).toBe(matchModule.default);
    expect(matchTwitter.generateImageMetadata).toBe(matchModule.generateImageMetadata);
  });
});
