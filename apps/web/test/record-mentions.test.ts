import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadValidateAndBuild } from "@aafkstats/db/build";
import { open } from "@aafkstats/db";
import { computeRecords } from "@aafkstats/query";
import { buildRecordMentions, rankText, type RecordMention } from "../lib/record-mentions.js";

let mentions: Map<string, RecordMention[]>;
beforeAll(async () => {
  const dbPath = join(mkdtempSync(join(tmpdir(), "aafk-record-mentions-")), "archive.sqlite");
  await loadValidateAndBuild(resolve(import.meta.dirname, "../../../data"), dbPath);
  const db = open(dbPath);
  try { mentions = buildRecordMentions(computeRecords(db)); } finally { db.close(); }
}, 60_000);

describe("rekordene en side står på", () => {
  it("bare peker på kamper, personer og sesonger", () => {
    for (const path of mentions.keys()) expect(path).toMatch(/^\/(kamp|personer|sesong)\//);
  });

  it("gir kampen med flest mål av én spiller samme plass som spilleren", () => {
    const player = mentions.get("/personer/ole-johnny-odegaard")?.find((m) => m.id === "flest-mal-i-en-kamp");
    const match = mentions.get("/kamp/1999-06-27-aalesunds-fk-averoykameratene")?.find((m) => m.id === "flest-mal-i-en-kamp");
    expect(player?.rank).toBe(1);
    expect(match?.rank).toBe(player?.rank);
  });

  it("står bare én gang per rekord på hver side", () => {
    for (const list of mentions.values()) {
      expect(new Set(list.map((m) => m.id)).size).toBe(list.length);
    }
  });
});

describe("rankText", () => {
  const base = { id: "x", title: "X" };
  it("skiller rekord, delt rekord og plass", () => {
    expect(rankText({ ...base, rank: 1, shared: false })).toBe("klubbrekord");
    expect(rankText({ ...base, rank: 1, shared: true })).toBe("delt klubbrekord");
    expect(rankText({ ...base, rank: 3, shared: false })).toBe("nr. 3");
    expect(rankText({ ...base, rank: 2, shared: true })).toBe("delt nr. 2");
  });
});
