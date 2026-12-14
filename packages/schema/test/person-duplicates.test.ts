import { describe, expect, it } from "vitest";
import { person, type Person, type Transfer } from "../src/person.js";
import {
  duplicateTransfers,
  missingFromPerson,
  similarNameForms,
  suspectedDuplicatePeople,
  uncertainTransferPairs,
} from "../src/person-duplicates.js";
import { runPreservationAudit } from "../src/historical/preservation.js";

const make = (value: Record<string, unknown>): Person => person.parse(value);

const loan = (id: string, extra: Partial<Transfer> = {}): Transfer => ({
  id,
  direction: "in",
  kind: "loan",
  club: "Viking",
  clubId: "viking",
  date: "2008",
  sources: [],
  providers: [{ providerId: "wikipedia", url: "https://en.wikipedia.org/wiki/Razak_Pimpong", fields: [] }],
  ...extra,
});

describe("samme overgang to ganger", () => {
  it("finner Pimpongs lån fra Viking ført av to innlesinger", () => {
    const p = make({
      id: "razak-pimpong",
      name: "Razak Pimpong",
      transfers: [
        loan("inn-viking-2008"),
        loan("inn-lan-viking-2008", { providers: [], sources: [{ sourceId: "quiz", page: "74", fields: [] }] }),
      ],
    });
    expect(duplicateTransfers(p).map(([a, b]) => [a.id, b.id])).toEqual([["inn-viking-2008", "inn-lan-viking-2008"]]);
  });

  it("ser samme klubb også når den ene kilden har med «AIF»", () => {
    const p = make({
      id: "x",
      name: "X Y",
      transfers: [
        loan("ut-mjallby-aif-2008", { direction: "out", kind: "transfer", club: "Mjällby AIF", clubId: undefined }),
        loan("ut-mjallby-2008", { direction: "out", kind: "transfer", club: "Mjällby", clubId: undefined }),
      ],
    });
    expect(duplicateTransfers(p)).toHaveLength(1);
  });

  it("lar to lån med hver sin eksakte dato stå: utlånt i mars og igjen i juli", () => {
    const p = make({
      id: "x",
      name: "X Y",
      transfers: [loan("a", { date: "2022-03-01" }), loan("b", { date: "2022-07-01" })],
    });
    expect(duplicateTransfers(p)).toEqual([]);
  });

  it("feiler ikke på lån og kjøp samme sesong, men rapporterer paret", () => {
    const p = make({
      id: "x",
      name: "X Y",
      transfers: [loan("inn-lan-rosenborg-2001"), loan("inn-rosenborg-2001", { kind: "transfer" })],
    });
    expect(duplicateTransfers(p)).toEqual([]);
    expect(uncertainTransferPairs(p)).toHaveLength(1);
  });
});

describe("lignende navn på to personfiler", () => {
  it("kjenner igjen et ekstra ord og ord i en annen rekkefølge", () => {
    expect(similarNameForms("Uba Charles", "Uba Charles Nwokoma")).toBe("mellomnavn");
    expect(similarNameForms("Hólmbert Friðjónsson", "Holmbert Aron Fridjonsson")).toBe("mellomnavn");
    expect(similarNameForms("Ebiye Moses", "Moses Ebiye")).toBe("rekkefølge");
    expect(similarNameForms("Moses Ebiye", "Moses Ebiye")).toBeNull();
    expect(similarNameForms("Bjørn Rekdal", "John Rekdal")).toBeNull();
  });

  it("godtar et par som er ført i distinctFrom", () => {
    const left = make({ id: "bjorn-riise", name: "Bjørn Riise" });
    const right = make({ id: "bjorn-helge-riise", name: "Bjørn Helge Riise" });
    expect(suspectedDuplicatePeople([left, right])).toHaveLength(1);
    const decided = make({
      id: "bjorn-riise",
      name: "Bjørn Riise",
      distinctFrom: [{ id: "bjorn-helge-riise", note: "Født 1983, den andre hadde verv fra 1951." }],
    });
    expect(suspectedDuplicatePeople([decided, right])).toEqual([]);
  });
});

describe("historikkvernet og sammenslåing", () => {
  const thin = make({
    id: "uba-charles-nwokoma",
    name: "Uba Charles Nwokoma",
    transfers: [loan("inn-lillestrom-2026", { kind: "transfer", club: "Lillestrøm", clubId: "lillestrom", date: "2026-03-19" })],
  });
  const before = make({ id: "uba-charles", name: "Uba Charles", position: "midtbane" });

  it("godtar en slettet fil når alt er flyttet og ID-en står i formerIds", () => {
    const after = make({
      ...before,
      names: ["Uba Charles Nwokoma"],
      formerIds: ["uba-charles-nwokoma"],
      transfers: thin.transfers,
    });
    expect(missingFromPerson(after, thin)).toEqual([]);
    const result = runPreservationAudit(
      new Map([[before.id, before], [thin.id, thin]]),
      new Map([[after.id, after]]),
    );
    expect(result.passed).toBe(true);
  });

  it("stopper sammenslåingen og sier hva som mangler", () => {
    const after = make({ ...before, formerIds: ["uba-charles-nwokoma"] });
    const result = runPreservationAudit(
      new Map([[before.id, before], [thin.id, thin]]),
      new Map([[after.id, after]]),
    );
    expect(result.passed).toBe(false);
    const message = result.changes.find((c) => c.id === thin.id)?.message ?? "";
    expect(message).toContain("navnet «Uba Charles Nwokoma»");
    expect(message).toContain("overgangen inn-lillestrom-2026");
  });

  it("godtar at to like overganger blir én når kildene følger med", () => {
    const base = make({
      id: "razak-pimpong",
      name: "Razak Pimpong",
      transfers: [
        loan("inn-viking-2008", { note: "Lest fra karrieretabellen." }),
        loan("inn-lan-viking-2008", { providers: [], sources: [{ sourceId: "quiz", page: "74", fields: [] }] }),
      ],
    });
    const merged = make({
      ...base,
      transfers: [loan("inn-lan-viking-2008", {
        sources: [{ sourceId: "quiz", page: "74", fields: [] }],
        note: "Lest fra karrieretabellen.",
      })],
    });
    expect(runPreservationAudit(new Map([[base.id, base]]), new Map([[base.id, merged]])).passed).toBe(true);

    const lost = make({ ...base, transfers: [base.transfers[1]!] });
    expect(runPreservationAudit(new Map([[base.id, base]]), new Map([[base.id, lost]])).passed).toBe(false);
  });
});
