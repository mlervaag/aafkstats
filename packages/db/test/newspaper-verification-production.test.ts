import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crossValidate, loadArchive } from "@aafkstats/schema/load";
import type { Archive } from "@aafkstats/schema/load";
import { all, open } from "../src/index.js";
import { loadValidateAndBuild } from "../src/build.js";

const dataRoot = resolve(import.meta.dirname, "../../../data");
let archive: Archive;
let databaseDir: string;
let databasePath: string;

beforeAll(async () => {
  archive = await loadArchive(dataRoot);
  databaseDir = mkdtempSync(join(tmpdir(), "aafk-newspaper-production-"));
  databasePath = join(databaseDir, "archive.sqlite");
  await loadValidateAndBuild(dataRoot, databasePath);
}, 60_000);

afterAll(() => rmSync(databaseDir, { recursive: true, force: true }));

describe("produksjonskøen for avisverifisering", () => {
  it("laster manifestet sammen med manuelle saker uten duplikater", () => {
    expect([...archive.issues, ...crossValidate(archive)]).toEqual([]);
    const newspaperCases = archive.verificationCases.filter((item) => item.newspaper);
    // Den åpne saken om Os 1–2 fra 1963 er trukket: raden er koblet direkte til kampen. Det
    // samme gjelder seks rader fra 1962, to av dem åpne, og de åpne sakene om Brage 2–1 og Østsiden 3–2 fra 1961.
    // Den åpne saken om Rollon 2–0 i årsrapporten 1958 er også trukket: raden er semifinalen i vårcupen.
    // Det samme gjelder de åpne sakene om Ørsta 1952 og Rollon 1953: radene er koblet til kampene
    // som Sunnmørsposten daterer. Utkastet om Herd 5–4 i medlemsbladet 1958 er trukket, fordi raden
    // er koblet til kampen 4. juli. Det samme gjelder utkastet om Måløy 4–1 i 1965-bladet, som er
    // koblet til kampen 14. juni 1958. Den åpne saken om Eid 1–2 i årsrapporten 1957 og utkastet om
    // Herd 0–1 i medlemsbladet 1957 er trukket, fordi radene er koblet til kampene 9. juni og 16. juli.
    // Den åpne saken om Eid 2–3 i 1965-bladet er trukket, fordi raden er koblet til kampen 11. oktober 1964.
    // Det samme gjelder utkastet om Aksla 5–2, som er koblet til kampen 28. april 1964.
    expect(newspaperCases).toHaveLength(196);
    expect(newspaperCases.filter((item) => item.status === "open")).toHaveLength(11);
    expect(newspaperCases.filter((item) => item.status === "draft")).toHaveLength(185);
    expect(new Set(archive.verificationCases.map((item) => item.id)).size).toBe(archive.verificationCases.length);
    expect(new Set(archive.verificationCases.map((item) => `${item.target.type}|${item.target.id}|${item.target.field}`)).size)
      .toBe(archive.verificationCases.length);
    expect(newspaperCases.every((item) => item.revision.match(/^sha256:[a-f0-9]{64}$/))).toBe(true);
    // Forskningssaken om Aalesund–Nessegutten 0–1 i 1976 er trukket: raden i årsrapporten er
    // koblet til kvalifiseringskampen 17. oktober, som Sunnmørsposten daterer.
    // Forskningssakene om Herd og Langevåg høsten 1965 er også trukket: radene i medlemsbladet
    // 1965 er koblet til kampene som Sunnmørsposten daterer.
    const researchCases = archive.verificationCases.filter((item) => item.researchTask);
    expect(researchCases).toHaveLength(6);
    expect(researchCases.filter((item) => item.status === "open")).toHaveLength(6);
    expect(archive.verificationCases.filter((item) => !item.newspaper && !item.researchTask)).toHaveLength(31);
    const casesById = new Map(archive.verificationCases.map((item) => [item.id, item]));
    expect([
      "nb-avis-1946-23-e5805ff7ec",
      "nb-avis-1947-8-2baa8fe66e",
      "nb-avis-1955-1-7874478aa3",
    ].map((id) => casesById.get(id)?.status)).toEqual(["draft", "draft", "draft"]);
    expect(casesById.get("nb-research-medlemsblad-for-aalesunds-fotb-1965-a2c9-1954-7-score-conflict")?.status).toBe("resolved");
  });

  it("bygger alle genererte saker, men gjør bare åpne saker offentlige", () => {
    const db = open(databasePath);
    try {
      const newspaperRows = all<{ status: string }>(db, "SELECT status FROM verification_cases WHERE newspaper IS NOT NULL");
      const publicRows = all<{ status: string }>(db, "SELECT status FROM verification_cases WHERE newspaper IS NOT NULL AND status = 'open'");
      const researchRows = all<{ status: string }>(db, "SELECT status FROM verification_cases WHERE research_task IS NOT NULL");
      expect(newspaperRows).toHaveLength(196);
      expect(publicRows).toHaveLength(11);
      expect(newspaperRows.filter((item) => item.status === "draft")).toHaveLength(185);
      expect(researchRows).toHaveLength(6);
    } finally {
      db.close();
    }
  });
});
