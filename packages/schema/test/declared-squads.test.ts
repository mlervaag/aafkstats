import { describe, expect, it } from "vitest";
import { declaredSquad } from "../src/declared-squads.js";

const valid = {
  id: "2006-nff-adressebok-2006",
  season: 2006,
  date: "2006-04-01",
  sources: [{ sourceId: "nff-adressebok-2006", page: "128" }],
  players: [{ name: "Rune Sunde", personId: "rune-sunde", number: 9, position: "angrep" }],
};

describe("Stallister fra kildene", () => {
  it("godtar en gyldig liste", () => {
    expect(declaredSquad.safeParse(valid).success).toBe(true);
  });

  it("krever at id begynner med sesongen", () => {
    expect(declaredSquad.safeParse({ ...valid, id: "nff-adressebok-2006" }).success).toBe(false);
  });

  it("krever minst én kilde", () => {
    expect(declaredSquad.safeParse({ ...valid, sources: [] }).success).toBe(false);
  });

  it("godtar navn uten personfil", () => {
    expect(declaredSquad.safeParse({ ...valid, players: [{ name: "Ukjent Spiller" }] }).success).toBe(true);
  });
});
