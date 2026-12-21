import { beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadValidateAndBuild } from "../src/build.js";
import { one, open } from "../src/index.js";
import { runSafeSql } from "../src/safe-sql.js";

/**
 * Kjører mot en ekte arkivfil.
 *
 * Til forskjell fra Postgres-utkastet trenger dette ingen tjeneste: fixture-arkivet
 * bygges til en midlertidig fil i beforeAll og kastes etterpå. Testene kjører derfor
 * likt lokalt og i CI — ingen «hoppes over uten database».
 */
const fixtures = resolve(import.meta.dirname, "../../../fixtures/data");
let dbPath: string;

beforeAll(async () => {
  dbPath = join(mkdtempSync(join(tmpdir(), "aafk-test-")), "arkiv.sqlite");
  await loadValidateAndBuild(fixtures, dbPath);
}, 30_000);

describe("runSafeSql mot ekte arkivfil", () => {
  it("kjører en lovlig spørring og returnerer rader", async () => {
    const r = await runSafeSql("SELECT match_id, date FROM matches ORDER BY date", { dbPath });
    expect(r.rowCount).toBeGreaterThan(0);
    expect(r.columns).toEqual(["match_id", "date"]);
    expect(r.truncated).toBe(false);
  });

  it("svarer riktig på testspørsmålet", async () => {
    const r = await runSafeSql(
      `SELECT date, opponent, aafk_score, opponent_score
       FROM matches
       WHERE is_home = 1 AND result = 'T' AND goal_difference <= -6
       ORDER BY date DESC LIMIT 1`,
      { dbPath },
    );
    expect(r.rowCount).toBe(1);
    const row = r.rows[0]!;
    // Fixturen har et større, nyere bortetap (0–7) som felle. Treffer vi det, er
    // is_home-filtreringen — og dermed hele AaFK-perspektivet — feil.
    expect(row.date).toBe("2005-09-18");
    expect(row.opponent).toBe("Rosenborg BK");
  });

  it("gjør om Æ, Ø og Å til små bokstaver", async () => {
    // SQLites egen lower() folder bare A–Z. Søkene sammenligner lower(kolonne)
    // med en nål som er gjort liten i JavaScript, så uten dette fant ingen
    // Åsane eller Ørsta — verken direktesøket eller språkmodellen.
    const r = await runSafeSql(
      "SELECT lower('Åsane') AS liten, upper('ørsta') AS stor, lower('Åsane') LIKE '%åsane%' AS treff",
      { dbPath },
    );
    expect(r.rows[0]).toEqual({ liten: "åsane", stor: "ØRSTA", treff: 1 });
  });

  it("gir samme bokstavfolding på tilkoblingen nettstedet bruker", () => {
    const db = open(dbPath);
    try {
      expect(one<{ v: string }>(db, "SELECT lower('Øie') AS v")?.v).toBe("øie");
      // Tall og NULL skal gå urørt gjennom, ikke bli til tekst.
      expect(one<{ v: number | null }>(db, "SELECT lower(42) AS v")?.v).toBe(42);
      expect(one<{ v: number | null }>(db, "SELECT lower(NULL) AS v")?.v).toBeNull();
    } finally {
      db.close();
    }
  });

  it("gir datoer som rene kalenderdatoer, ikke tidsstempler", async () => {
    // I Postgres-utkastet kom datoer tilbake som JS-Date og ble til
    // «Sun Sep 18 2005 00:00:00 GMT+0000» i JSON-en modellen fikk. Med TEXT-datoer
    // i SQLite finnes ikke problemet — men det skal ikke kunne snike seg inn igjen.
    const r = await runSafeSql("SELECT date FROM matches ORDER BY date LIMIT 1", { dbPath });
    expect(r.rows[0]!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("håndhever radtaket og melder fra om at det ble kuttet", async () => {
    const r = await runSafeSql("SELECT m1.match_id FROM matches m1, matches m2", {
      dbPath,
      maxRows: 10,
    });
    expect(r.rowCount).toBe(10);
    expect(r.truncated).toBe(true);
  });

  it("melder ikke «kuttet» når treffene akkurat fyller taket", async () => {
    const r = await runSafeSql("SELECT match_id FROM matches LIMIT 3", { dbPath, maxRows: 3 });
    expect(r.rowCount).toBe(3);
    expect(r.truncated).toBe(false);
  });

  it("avbryter en treg spørring på timeout", async () => {
    // Et kryssprodukt av åtte kopier av kamptabellen. SQLite har ingen
    // statement_timeout, så dette beviser at SIGKILL-en mot child-prosessen
    // faktisk virker — en worker-tråd ville ikke latt seg avbryte her.
    await expect(
      runSafeSql(
        `SELECT count(*) FROM matches a, matches b, matches c, matches d,
                                matches e, matches f, matches g, matches h`,
        { dbPath, timeoutMs: 800 },
      ),
    ).rejects.toThrow(/for lang tid/i);
  }, 15_000);

  it("slipper ikke en sitert core_-tabell gjennom til motoren", async () => {
    // Beviser grensen der den betyr noe: ikke at validatoren kaster, men at
    // raden aldri kommer tilbake. Dette svarte tidligere med ekte data.
    await expect(runSafeSql('SELECT * FROM "core_matches" LIMIT 1', { dbPath })).rejects.toThrow(
      /core_/,
    );
    await expect(runSafeSql('SELECT name FROM "sqlite_master" LIMIT 1', { dbPath })).rejects.toThrow(
      /systemtabeller/,
    );
    await expect(runSafeSql("SELECT * FROM 'core_matches' LIMIT 1", { dbPath })).rejects.toThrow(/core_/);
  });

  it("røper ikke hvor arkivfilen ligger", async () => {
    // pragma_database_list returnerte full sti til filen på disk, og den stien
    // gikk videre både inn i modellens kontekst og ut i grensesnittet.
    await expect(runSafeSql("SELECT * FROM pragma_database_list", { dbPath })).rejects.toThrow(
      /PRAGMA/,
    );
  });

  it("holder feilmeldinger fri for absolutte stier", async () => {
    await expect(runSafeSql("SELECT finnes_ikke FROM matches", { dbPath })).rejects.toThrow(
      /no such column/,
    );
    await runSafeSql("SELECT finnes_ikke FROM matches", { dbPath }).catch((err: Error) => {
      expect(err.message).not.toContain("/");
    });
  });

  it("kutter et resultat som er stort i byte, ikke bare i rader", async () => {
    // Radtaket alene er ingen grense: én rad kan være vilkårlig stor, og
    // resultatet går rett videre inn i modellens kontekst.
    const r = await runSafeSql("SELECT hex(zeroblob(4000000)) AS stor", { dbPath });
    expect(r.truncated).toBe(true);
    expect(JSON.stringify(r.rows).length).toBeLessThan(512 * 1024);
  }, 15_000);

  it("nektes skriving av SQLite selv om kodelaget skulle svikte", async () => {
    // Går utenom validateReadOnlySql med vilje: dette tester motorgrensen alene.
    // runSafeSql validerer, så vi kjører spørringen direkte mot en readOnly-fil.
    const { createRequire } = await import("node:module");
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
    const db = new DatabaseSync(dbPath, { readOnly: true });
    expect(() => db.exec("INSERT INTO core_clubs (id, name) VALUES ('x', 'y')")).toThrow(
      /readonly/i,
    );
    db.close();
  });
});
