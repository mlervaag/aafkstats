import { afterAll, beforeAll, describe, it, expect } from "vitest";
import {
  diffStructuralAdditivity,
  runArchivePreservationAudit,
} from "../src/historical/archive-preservation.js";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checksSinceHarvest, loadHarvestExceptions } from "../src/cli/historical-harvest-check.js";
import {
  appendToExceptionArchive,
  parsePreservationExceptions,
  resolveAuthorizedExceptions,
  preservationExceptionKey,
  takeExceptionBlocks,
  type PreservationException,
} from "../src/preservation-exceptions.js";
import { repoRoot } from "../src/load.js";
import { auditSourceInventory } from "../src/historical/source-inventory.js";
import { markdownV1Parser } from "../src/historical/review-parser.js";
import {
  collectAttributedAdditions,
  findUnaccountedAdditions,
} from "../src/historical/harvest-attribution.js";
import type { Person } from "../src/person.js";
import type { HarvestFinding } from "../src/historical/harvest-finding.js";

describe("Strukturell additivitet i arkivet", () => {
  it("godtar berikelse: nye felter, nye listeelementer og utfylte tomme verdier", () => {
    const base = { id: "a", title: "Kamp", sources: [{ sourceId: "s1", page: "4" }], note: "" };
    const head = {
      id: "a",
      title: "Kamp",
      sources: [
        { sourceId: "s1", page: "4" },
        { sourceId: "s2", page: "9" },
      ],
      note: "Nå utfylt",
      venue: "Kråmyra",
    };

    expect(diffStructuralAdditivity(base, head, "")).toHaveLength(0);
  });

  it("fanger fjernet listeelement, endret skalar og tømt felt", () => {
    const base = {
      id: "a",
      title: "Kamp",
      sources: [
        { sourceId: "s1", page: "4" },
        { sourceId: "s2", page: "9" },
      ],
    };
    const head = { id: "a", title: "Trening", sources: [{ sourceId: "s1", page: "4" }] };

    const removals = diffStructuralAdditivity(base, head, "");

    expect(removals).toHaveLength(2);
    expect(removals.map((r) => r.changeType).sort()).toEqual(["mutate", "remove"]);
    expect(removals.some((r) => r.path.includes("s2"))).toBe(true);
  });

  it("skiller to kildereferanser til samme kilde på ulike sider", () => {
    const base = {
      sources: [
        { sourceId: "s1", page: "4" },
        { sourceId: "s1", page: "66" },
      ],
    };
    const head = { sources: [{ sourceId: "s1", page: "4" }] };

    const removals = diffStructuralAdditivity(base, head, "");

    expect(removals).toHaveLength(1);
    expect(removals[0]?.path).toContain("s1:66");
  });

  it("melder ikke endring når samme person står to ganger i et snapshot", () => {
    // Den som er kasserer i hovedstyret og forretningsfører i medlemsbladet
    // står som to oppføringer med samme personId. Med én verdi per identitet
    // ville den første basisoppføringen blitt sammenlignet med den siste
    // HEAD-oppføringen, og en uendret fil ville blitt meldt som mutasjon.
    const snapshot = {
      date: "1951",
      people: [
        { personId: "bjorn-aasen", observedTitle: "Kasserer", body: "Hovedstyret" },
        { personId: "bjorn-aasen", observedTitle: "Forretningsfører", body: "Medlemsbladet" },
      ],
    };

    expect(diffStructuralAdditivity(snapshot, structuredClone(snapshot), "")).toHaveLength(0);
  });

  it("melder ikke ombytting av to oppføringer med samme identitet", () => {
    // Ingenting er tapt, bare rekkefølgen er byttet. Med ren køparing ville
    // første BASE-oppføring møtt andre HEAD-oppføring og gitt to mutasjoner.
    const base = {
      people: [
        { personId: "bjorn-aasen", observedTitle: "Kasserer", body: "Hovedstyret" },
        { personId: "bjorn-aasen", observedTitle: "Forretningsfører", body: "Medlemsbladet" },
      ],
    };
    const head = {
      people: [
        { personId: "bjorn-aasen", observedTitle: "Forretningsfører", body: "Medlemsbladet" },
        { personId: "bjorn-aasen", observedTitle: "Kasserer", body: "Hovedstyret" },
      ],
    };

    expect(diffStructuralAdditivity(base, head, "")).toHaveLength(0);
  });

  it("fanger fortsatt at én av to oppføringer med samme identitet forsvinner", () => {
    const base = {
      people: [
        { personId: "bjorn-aasen", observedTitle: "Kasserer", body: "Hovedstyret" },
        { personId: "bjorn-aasen", observedTitle: "Forretningsfører", body: "Medlemsbladet" },
      ],
    };
    const head = {
      people: [{ personId: "bjorn-aasen", observedTitle: "Kasserer", body: "Hovedstyret" }],
    };

    const removals = diffStructuralAdditivity(base, head, "");

    expect(removals).toHaveLength(1);
    expect(removals[0]?.changeType).toBe("remove");
  });

  it("melder sletting av en hel entitet som destruktiv", () => {
    const result = runArchivePreservationAudit([
      {
        domain: "source_result",
        base: new Map([["sr-1", { sourceId: "sr-1", seasons: [] }]]),
        head: new Map(),
      },
    ]);

    expect(result.destructiveChanges).toBe(1);
    expect(result.filesDeleted).toBe(1);
    expect(result.changes[0]?.entity).toBe("source_result");
  });

  it("lar et godkjent unntak dekke nøyaktig den ene endringen det gjelder", () => {
    const exception: PreservationException = {
      entity: "source_result",
      id: "sr-1",
      path: "file",
      change: "delete_file",
      reason: "Kilden viste seg å være en dublett av sr-2, dokumentert i PR #200.",
      sources: [],
    };

    const result = runArchivePreservationAudit(
      [
        {
          domain: "source_result",
          base: new Map([
            ["sr-1", { sourceId: "sr-1", seasons: [] }],
            ["sr-2", { sourceId: "sr-2", seasons: [] }],
          ]),
          head: new Map([["sr-2", { sourceId: "sr-2", seasons: [] }]]),
        },
      ],
      [exception],
    );

    expect(result.destructiveChanges).toBe(0);
    expect(result.approvedExceptions).toBe(1);
  });

  it("godtar at en kamp går fra planlagt til spilt, avlyst, utsatt eller walkover", () => {
    for (const outcome of ["played", "abandoned", "awarded", "cancelled", "postponed"]) {
      const result = runArchivePreservationAudit([
        {
          domain: "match",
          base: new Map([["m-1", { id: "m-1", status: "scheduled" }]]),
          head: new Map([["m-1", { id: "m-1", status: outcome }]]),
        },
      ]);

      expect(result.destructiveChanges).toBe(0);
    }
  });

  it("stanser fortsatt en kamp som mister et konkludert utfall", () => {
    const regressedToScheduled = runArchivePreservationAudit([
      {
        domain: "match",
        base: new Map([["m-1", { id: "m-1", status: "played" }]]),
        head: new Map([["m-1", { id: "m-1", status: "scheduled" }]]),
      },
    ]);
    expect(regressedToScheduled.destructiveChanges).toBe(1);

    const swappedOutcome = runArchivePreservationAudit([
      {
        domain: "match",
        base: new Map([["m-1", { id: "m-1", status: "played" }]]),
        head: new Map([["m-1", { id: "m-1", status: "cancelled" }]]),
      },
    ]);
    expect(swappedOutcome.destructiveChanges).toBe(1);
  });

  describe("kamper kilden har flyttet", () => {
    /**
     * Viking–AaFK sto på terminlista til 29. august 2026 og ble spilt den 30.
     * Kamp-ID-en er bygget av datoen, så kampen får ny fil og den gamle blir
     * borte. Uten gjenkjenningen ville hver eneste utsatte kamp krevd en
     * manuell dispensasjon for noe som ikke er tap.
     */
    const scheduled = {
      id: "2026-08-29-viking-aalesunds-fk",
      date: "2026-08-29",
      kickoff: "18:00",
      status: "scheduled",
      home: { clubId: "viking", score: null },
      away: { clubId: "aalesunds-fk", score: null },
      venueId: "lyse-arena",
      aliases: { fotmob: "5104991" },
    };
    const played = {
      ...scheduled,
      id: "2026-08-30-viking-aalesunds-fk",
      date: "2026-08-30",
      kickoff: "17:00",
      status: "played",
      home: { clubId: "viking", score: 2 },
      away: { clubId: "aalesunds-fk", score: 1 },
    };
    const audit = (head: Record<string, unknown>, base = scheduled) => runArchivePreservationAudit([
      {
        domain: "match",
        base: new Map([[base.id, base]]),
        head: new Map([[String(head.id), head]]),
      },
    ]);

    it("kjenner igjen kampen på kildens ID og godtar den nye datoen", () => {
      const result = audit(played);
      expect(result.destructiveChanges).toBe(0);
      expect(result.filesDeleted).toBe(0);
      expect(result.approvedMatchMoves).toBe(1);
      expect(result.changes[0]).toMatchObject({
        status: "APPROVED_MATCH_MOVE",
        id: "2026-08-29-viking-aalesunds-fk",
        changeType: "delete_file",
      });
    });

    it("stanser en flytting som også mister noe", () => {
      const { venueId: _venueId, ...utenArena } = played;
      const result = audit(utenArena);
      expect(result.destructiveChanges).toBe(1);
      expect(result.approvedMatchMoves).toBe(1);
    });

    it("nekter å datere om en kamp arkivet allerede har utfallet av", () => {
      // En kamp med resultat skal ingen kjøring kunne flytte i det stille.
      const result = audit(played, { ...scheduled, status: "played" });
      expect(result.destructiveChanges).toBe(1);
      expect(result.filesDeleted).toBe(1);
      expect(result.approvedMatchMoves).toBe(0);
    });

    it("krever kildens ID, ikke bare en kamp med lignende dato", () => {
      const result = audit({ ...played, aliases: { fotmob: "9999999" } });
      expect(result.destructiveChanges).toBe(1);
      expect(result.filesDeleted).toBe(1);
      expect(result.approvedMatchMoves).toBe(0);
    });

    it("godtar ikke terminfeltene når kampen ikke er flyttet", () => {
      // Samme ID i BASE og HEAD: da er en endret dato en overskriving, ikke en
      // flytting, og skal fortsatt fanges.
      const result = runArchivePreservationAudit([
        {
          domain: "match",
          base: new Map([[scheduled.id, scheduled]]),
          head: new Map([[scheduled.id, { ...scheduled, date: "2026-08-30" }]]),
        },
      ]);
      expect(result.destructiveChanges).toBe(1);
    });
  });

  describe("planen for en kamp som ikke er spilt", () => {
    /**
     * Lillestrøm–AaFK 8. november 2026. FotMob oppga «Aaraasen Stadion» da
     * terminlista ble hentet i august, og «Åråsen Stadion» da kampen var spilt.
     * Rutinen etter kamp førte inn resultatet, og vernet stanset PR #275 på
     * arenaen alene. Det arkivet har om en kamp som ikke er spilt er kildens
     * plan, og den retter kilden til kampen går.
     */
    const terminfestet = {
      id: "2026-11-08-lillestrom-aalesunds-fk",
      date: "2026-11-08",
      kickoff: "17:00",
      status: "scheduled",
      competition: { id: "eliteserien", season: 2026, stage: "regular_season", round: 26 },
      home: { clubId: "lillestrom", score: null },
      away: { clubId: "aalesunds-fk", score: null },
      venueId: "aaraasen-stadion",
      neutralVenue: false,
      referee: "Oppsatt Dommer",
      aliases: { fotmob: "5105044" },
    };
    const spilt = {
      ...terminfestet,
      status: "played",
      home: { clubId: "lillestrom", score: 3 },
      away: { clubId: "aalesunds-fk", score: 2 },
      venueId: "arasen-stadion",
      attendance: 6646,
      referee: "Stian Røvig Sletner",
    };
    const audit = (base: Record<string, unknown>, head: Record<string, unknown>) => runArchivePreservationAudit([
      {
        domain: "match",
        base: new Map([[String(base.id), base]]),
        head: new Map([[String(head.id), head]]),
      },
    ]);

    it("godtar at arenaen og dommeren er rettet når kampen føres inn som spilt", () => {
      const result = audit(terminfestet, spilt);
      expect(result.destructiveChanges).toBe(0);
      expect(result.changes).toHaveLength(0);
    });

    it("godtar et flyttet avspark på en kamp som fortsatt står på terminlista", () => {
      // Fredrikstad–AaFK 29. november 2026: TV-oppsettet flyttet avsparket fra
      // 17:00 til 14:30. PR #258 og #261 ble stanset, og #262 måtte gi en
      // dispensasjon for én kamp og ett felt.
      const result = audit(terminfestet, { ...terminfestet, kickoff: "14:30" });
      expect(result.destructiveChanges).toBe(0);
    });

    it("godtar ny runde og nøytral bane i den samme planen", () => {
      const result = audit(terminfestet, {
        ...terminfestet,
        competition: { ...terminfestet.competition, round: 27 },
        neutralVenue: true,
      });
      expect(result.destructiveChanges).toBe(0);
    });

    it("stanser de samme feltene når arkivet allerede har utfallet", () => {
      // Arenaen og avsparket for en spilt kamp er historikk, ikke en plan.
      for (const endring of [{ venueId: "aaraasen-stadion" }, { kickoff: "14:30" }, { referee: "En Annen" }]) {
        const result = audit(spilt, { ...spilt, ...endring });
        expect(result.destructiveChanges, JSON.stringify(endring)).toBe(1);
      }
    });

    it("stanser et planfelt som forsvinner", () => {
      const { venueId: _venueId, ...utenArena } = spilt;
      const result = audit(terminfestet, utenArena);
      expect(result.destructiveChanges).toBe(1);
      expect(result.changes[0]).toMatchObject({ path: "venueId", changeType: "remove" });
    });

    it("lar lagene, konkurransen og datoen stå fast også før kampen er spilt", () => {
      const endringer: Record<string, unknown>[] = [
        { home: { clubId: "molde-fk", score: null } },
        { competition: { ...terminfestet.competition, id: "nm" } },
        { competition: { ...terminfestet.competition, season: 2027 } },
        { date: "2026-11-09" },
      ];
      for (const endring of endringer) {
        const result = audit(terminfestet, { ...terminfestet, ...endring });
        expect(result.destructiveChanges, JSON.stringify(endring)).toBe(1);
      }
    });

    it("regner en utsatt kamp som åpen: den kan terminfestes på nytt, spilles eller avlyses", () => {
      const utsatt = { ...terminfestet, status: "postponed" };
      for (const status of ["scheduled", "played", "abandoned", "awarded", "cancelled"]) {
        const result = audit(utsatt, { ...utsatt, status, kickoff: "19:00" });
        expect(result.destructiveChanges, status).toBe(0);
      }
    });

    it("kjenner igjen en utsatt kamp på kildens ID når den spilles på ny dato", () => {
      const utsatt = { ...terminfestet, status: "postponed" };
      const result = audit(utsatt, {
        ...spilt,
        id: "2026-11-11-lillestrom-aalesunds-fk",
        date: "2026-11-11",
        kickoff: "19:00",
      });
      expect(result.destructiveChanges).toBe(0);
      expect(result.filesDeleted).toBe(0);
      expect(result.approvedMatchMoves).toBe(1);
    });

    it("gir ikke planfeltene fri i et annet domene", () => {
      const result = runArchivePreservationAudit([
        {
          domain: "observation",
          base: new Map([["o-1", { id: "o-1", status: "scheduled", kickoff: "17:00", venueId: "aaraasen-stadion" }]]),
          head: new Map([["o-1", { id: "o-1", status: "scheduled", kickoff: "14:30", venueId: "arasen-stadion" }]]),
        },
      ]);
      expect(result.destructiveChanges).toBe(2);
    });
  });

  it("bruker samme fritak kun for kamper, ikke for et likelydende statusfelt i et annet domene", () => {
    const result = runArchivePreservationAudit([
      {
        domain: "source_result",
        base: new Map([["sr-1", { sourceId: "sr-1", status: "scheduled" }]]),
        head: new Map([["sr-1", { sourceId: "sr-1", status: "played" }]]),
      },
    ]);

    expect(result.destructiveChanges).toBe(1);
  });

  it("gjenkjenner en leverandørreferanse på providerId og godtar en frisk hentedato og flere felter", () => {
    const base = {
      id: "m-1",
      providers: [{ providerId: "fotmob", retrievedAt: "2026-08-09", fields: ["date", "status"] }],
    };
    const head = {
      id: "m-1",
      providers: [
        { providerId: "fotmob", retrievedAt: "2026-08-17", fields: ["date", "status", "events", "stats"] },
      ],
    };

    const result = runArchivePreservationAudit([
      { domain: "match", base: new Map([["m-1", base]]), head: new Map([["m-1", head]]) },
    ]);

    expect(result.destructiveChanges).toBe(0);
  });

  it("godtar korrigert NB-sideparameter på samme avisitem", () => {
    const base = {
      id: "m-1",
      externalReports: [{ publisher: "Sunnmørsposten", date: "1979-04-30", url: "https://www.nb.no/items/abc123?page=7" }],
      providers: [{ providerId: "nasjonalbiblioteket", url: "https://www.nb.no/items/abc123?page=7", fields: ["externalReports"] }],
    };
    const head = {
      id: "m-1",
      externalReports: [{ publisher: "Sunnmørsposten", date: "1979-04-30", url: "https://www.nb.no/items/abc123?page=6" }],
      providers: [{ providerId: "nasjonalbiblioteket", url: "https://www.nb.no/items/abc123?page=6", fields: ["externalReports"] }],
    };

    const result = runArchivePreservationAudit([
      { domain: "match", base: new Map([["m-1", base]]), head: new Map([["m-1", head]]) },
    ]);

    expect(result.destructiveChanges).toBe(0);
  });

  it("stanser NB-lenker som bytter item eller annet enn sideparameter", () => {
    const base = { id: "s-1", accessUrl: "https://www.nb.no/items/abc123?page=7&searchText=AaFK" };
    const changedItem = { id: "s-1", accessUrl: "https://www.nb.no/items/def456?page=6&searchText=AaFK" };
    const changedQuery = { id: "s-1", accessUrl: "https://www.nb.no/items/abc123?page=6&searchText=Brann" };

    for (const head of [changedItem, changedQuery]) {
      const result = runArchivePreservationAudit([
        { domain: "source", base: new Map([["s-1", base]]), head: new Map([["s-1", head]]) },
      ]);
      expect(result.destructiveChanges).toBe(1);
    }
  });

  it("melder fortsatt en leverandørreferanse som reelt er borte", () => {
    const base = {
      id: "m-1",
      providers: [
        { providerId: "fotmob", retrievedAt: "2026-08-09", fields: ["date"] },
        { providerId: "rsssf", retrievedAt: "2020-01-01", fields: ["date"] },
      ],
    };
    const head = {
      id: "m-1",
      providers: [{ providerId: "fotmob", retrievedAt: "2026-08-17", fields: ["date"] }],
    };

    const result = runArchivePreservationAudit([
      { domain: "match", base: new Map([["m-1", base]]), head: new Map([["m-1", head]]) },
    ]);

    expect(result.destructiveChanges).toBe(1);
    expect(result.changes[0]?.path).toContain("rsssf");
  });
});

describe("Unntak kan ikke godkjennes av endringen som bruker dem", () => {
  const exception: PreservationException = {
    entity: "person",
    id: "lauritz-giske",
    path: "roles/formann-1924",
    change: "remove",
    reason: "Rollen tilhørte feil person, bekreftet mot faksimile side 12.",
    sources: [],
  };

  it("regner et unntak som fantes i BASE som godkjent", () => {
    const result = resolveAuthorizedExceptions([exception], [exception]);
    expect(result.authorized).toHaveLength(1);
    expect(result.selfApproved).toHaveLength(0);
  });

  it("regner et unntak som først dukker opp i HEAD som selvgodkjent", () => {
    const result = resolveAuthorizedExceptions([], [exception]);
    expect(result.authorized).toHaveLength(0);
    expect(result.selfApproved).toHaveLength(1);
  });

  it("lar begrunnelsen endres uten at dispensasjonen regnes som en ny", () => {
    const reworded = { ...exception, reason: "Omformulert begrunnelse, samme dispensasjon." };
    const result = resolveAuthorizedExceptions([exception], [reworded]);
    expect(result.authorized).toHaveLength(1);
    expect(result.selfApproved).toHaveLength(0);
  });

  it("lar endringen som bruker et godkjent unntak, ta det ut av fila", () => {
    const result = resolveAuthorizedExceptions([exception], []);
    expect(result.authorized).toEqual([exception]);
    expect(result.consumed).toEqual([exception]);
    expect(result.selfApproved).toHaveLength(0);
  });

  it("flytter bare blokkene som er brukt, og lar resten stå som skrevet", () => {
    const text = [
      "# Topptekst som skal stå.",
      "exceptions:",
      "  - entity: person",
      "    id: lauritz-giske",
      "    path: roles/formann-1924",
      "    change: remove",
      "    reason: >",
      "      Rollen tilhørte feil person,",
      "      bekreftet mot faksimile side 12.",
      "    sources: []",
      "  - entity: match",
      "    id: 2013-10-06-lillestrom-aalesunds-fk",
      "    path: conflicts[0]",
      "    change: remove",
      "    reason: Konflikten avgjøres med en tredje kilde.",
      "    sources: []",
      "",
    ].join("\n");
    const { kept, taken } = takeExceptionBlocks(text, new Set(["match|2013-10-06-lillestrom-aalesunds-fk|conflicts/0|remove"]));
    expect(taken).toHaveLength(1);
    expect(taken[0]).toContain("id: 2013-10-06-lillestrom-aalesunds-fk");
    expect(kept).toContain("# Topptekst som skal stå.");
    expect(kept).toContain("      bekreftet mot faksimile side 12.");
    expect(parsePreservationExceptions(kept).map((ex) => ex.id)).toEqual(["lauritz-giske"]);

    const archive = appendToExceptionArchive(null, taken);
    expect(parsePreservationExceptions(archive).map((ex) => ex.id)).toEqual(["2013-10-06-lillestrom-aalesunds-fk"]);
    const twice = appendToExceptionArchive(archive, takeExceptionBlocks(kept, new Set(["person|lauritz-giske|roles/formann-1924|remove"])).taken);
    expect(parsePreservationExceptions(twice)).toHaveLength(2);
  });

  it("skriver en tom liste når alle unntak er brukt", () => {
    const text = "# Topp\nexceptions:\n  - entity: person\n    id: lauritz-giske\n    path: name\n    change: mutate\n    reason: Navnet var feil skrevet i kilden.\n";
    const { kept } = takeExceptionBlocks(text, new Set(["person|lauritz-giske|name|mutate"]));
    expect(kept).toBe("# Topp\nexceptions: []\n");
    expect(parsePreservationExceptions(kept)).toEqual([]);
  });

  it("leser arkivfila med samme skjema som unntaksfila", async () => {
    // Samme sti kan trenge et nytt unntak senere, så de to filene kan ha like
    // nøkler. Det arkivfila skal være, er lesbar og fullstendig.
    const dir = join(repoRoot(), "data");
    const live = parsePreservationExceptions(await readFile(join(dir, "preservation-exceptions.yaml"), "utf8"));
    const archived = parsePreservationExceptions(await readFile(join(dir, "preservation-exceptions-archive.yaml"), "utf8"));
    expect(archived.length).toBeGreaterThanOrEqual(318);
    expect(Array.isArray(live)).toBe(true);
  });

  it("skiller unntak som gjelder ulik sti eller endringstype", () => {
    const otherPath = { ...exception, path: "roles/kasserer-1930" };
    expect(preservationExceptionKey(exception)).not.toBe(preservationExceptionKey(otherPath));
    expect(resolveAuthorizedExceptions([exception], [otherPath]).selfApproved).toHaveLength(1);
  });
});

describe("Batch-sjekken leser unntakene slik bevaringskontrollen gjør", () => {
  // Et eget git-repo med to commits: BASE har unntaket, HEAD har brukt det og flyttet det
  // til arkivfila, og har lagt inn et nytt. Konfigurasjonen holdes utenfor brukerens egen.
  const unntak = (id: string) =>
    `  - entity: person\n    id: ${id}\n    path: name\n    change: mutate\n    reason: Navnet var feil skrevet i kilden.\n`;
  let dir: string;
  let base: string;
  let head: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "aafk-harvest-unntak-"));
    const tomConfig = join(dir, "tom.gitconfig");
    writeFileSync(tomConfig, "");
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...args], {
        cwd: dir,
        env: { ...process.env, GIT_CONFIG_GLOBAL: tomConfig, GIT_CONFIG_NOSYSTEM: "1" },
        encoding: "utf8",
      }).trim();
    git("init", "-q");
    mkdirSync(join(dir, "data"));
    writeFileSync(join(dir, "data", "preservation-exceptions.yaml"), `exceptions:\n${unntak("lauritz-giske")}`);
    git("add", "data");
    git("commit", "-q", "-m", "base");
    base = git("rev-parse", "HEAD");
    writeFileSync(join(dir, "data", "preservation-exceptions.yaml"), `exceptions:\n${unntak("ny-person")}`);
    writeFileSync(join(dir, "data", "preservation-exceptions-archive.yaml"), `exceptions:\n${unntak("lauritz-giske")}`);
    git("add", "data");
    git("commit", "-q", "-m", "head");
    head = git("rev-parse", "HEAD");
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("godtar et unntak som endringen har brukt og flyttet til arkivfila", async () => {
    const exceptions = await loadHarvestExceptions(base, head, dir);
    expect(exceptions.map((ex) => ex.id)).toContain("lauritz-giske");
  });

  it("godtar ikke et unntak som er lagt inn i samme endring", async () => {
    const exceptions = await loadHarvestExceptions(base, head, dir);
    expect(exceptions.map((ex) => ex.id)).not.toContain("ny-person");
  });

  it("leser HEAD fra arbeidstreet når sjekken kjøres lokalt", async () => {
    const exceptions = await loadHarvestExceptions(base, "working-tree", dir);
    expect(exceptions.map((ex) => ex.id)).toEqual(["lauritz-giske"]);
  });
});

describe("Batch-sjekken etter push ser bakover fra høstingen", () => {
  // Tre commits på main, slik det går til: batchen høstes, et unntak godkjennes i en egen
  // PR, og endringen som bruker det, flytter det til arkivfila med --consume. Etter push
  // sjekker CI batchen mot revisjonen den ble høstet fra, og da står unntaket verken der
  // eller i unntaksfila. Fra #327 til denne rettelsen ble main rød av det.
  const unntak = (id: string) =>
    `  - entity: match\n    id: ${id}\n    path: referee\n    change: mutate\n    reason: Dommeren var feil skrevet i kilden.\n`;
  let dir: string;
  let hosting: string;
  let godkjent: string;
  let brukt: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "aafk-harvest-push-"));
    const tomConfig = join(dir, "tom.gitconfig");
    writeFileSync(tomConfig, "");
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...args], {
        cwd: dir,
        env: { ...process.env, GIT_CONFIG_GLOBAL: tomConfig, GIT_CONFIG_NOSYSTEM: "1" },
        encoding: "utf8",
      }).trim();
    const commit = (message: string) => {
      git("add", "data");
      git("commit", "-q", "-m", message);
      return git("rev-parse", "HEAD");
    };
    git("init", "-q");
    mkdirSync(join(dir, "data"));
    writeFileSync(join(dir, "data", "preservation-exceptions.yaml"), "exceptions: []\n");
    hosting = commit("høsting");
    writeFileSync(join(dir, "data", "preservation-exceptions.yaml"), `exceptions:\n${unntak("2017-05-06-molde-fk-aalesunds-fk")}`);
    godkjent = commit("unntak");
    writeFileSync(join(dir, "data", "preservation-exceptions.yaml"), "exceptions: []\n");
    writeFileSync(
      join(dir, "data", "preservation-exceptions-archive.yaml"),
      `exceptions:\n${unntak("2017-05-06-molde-fk-aalesunds-fk")}`,
    );
    brukt = commit("endring");
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("godtar et unntak som er godkjent og brukt etter høstingen", async () => {
    const exceptions = await loadHarvestExceptions(hosting, brukt, dir, { sinceHarvest: true });
    expect(exceptions.map((ex) => ex.id)).toEqual(["2017-05-06-molde-fk-aalesunds-fk"]);
  });

  it("godtar også et unntak som er godkjent, men ennå ikke brukt", async () => {
    const exceptions = await loadHarvestExceptions(hosting, godkjent, dir, { sinceHarvest: true });
    expect(exceptions.map((ex) => ex.id)).toEqual(["2017-05-06-molde-fk-aalesunds-fk"]);
  });

  it("leser bare BASE når sjekken avgjør en ny endring", async () => {
    expect(await loadHarvestExceptions(hosting, brukt, dir)).toEqual([]);
    const pr = await loadHarvestExceptions(godkjent, brukt, dir);
    expect(pr.map((ex) => ex.id)).toEqual(["2017-05-06-molde-fk-aalesunds-fk"]);
  });

  it("ser bakover bare når --base mangler og batchen har en høsterevisjon", () => {
    expect(checksSinceHarvest({}, hosting)).toBe(true);
    expect(checksSinceHarvest({ base: "origin/main" }, hosting)).toBe(false);
    expect(checksSinceHarvest({}, undefined)).toBe(false);
  });
});

describe("Tomt utvalg er ikke en bestått audit", () => {
  it("feiler når scope ikke traff en eneste kilde", () => {
    const result = auditSourceInventory(
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      { parentSourceId: "skrivefeil-i-kildenavnet", requireCompleteReview: true },
    );

    expect(result.summary.inScope).toBe(0);
    expect(result.scopeIsEmpty).toBe(true);
    expect(result.allSourcesPassed).toBe(false);
  });
});

describe("Review-parseren", () => {
  it("lar seg ikke slå av ved å nevne parserens egne konstanter", () => {
    const doc = [
      "# Review",
      "",
      "Denne linjen nevner APPROVED_DISPOSITIONS og inneholder <PLACEHOLDER>.",
    ].join("\n");

    const result = markdownV1Parser.parseReview(doc);

    expect(result.placeholdersFound.length).toBeGreaterThan(0);
    expect(result.passed).toBe(false);
  });

  it("summerer sidekontroll over alle årganger i stedet for bare den første", () => {
    const doc = [
      "# Review",
      "",
      "Sidekontroll 1961: 40/40",
      "Sidekontroll 1962: 10/62",
    ].join("\n");

    const result = markdownV1Parser.parseReview(doc);

    expect(result.pagesReviewedClaim).toEqual({ reviewed: 50, total: 102, isFull: false });
    expect(result.passed).toBe(false);
  });

  it("finner kildekolonnen når overskriften har en presisering", () => {
    const doc = [
      "| Kilde (sourceId) | Disposisjon / handling |",
      "|---|---|",
      "| medlemsblad-1962 | `reviewed` |",
    ].join("\n");

    const result = markdownV1Parser.parseReview(doc, {
      knownSourceIds: new Set(["medlemsblad-1962"]),
    });

    expect(result.sourceIdsFound).toEqual(["medlemsblad-1962"]);
    expect(result.sourceReviewStatuses.get("medlemsblad-1962")).toBe("reviewed");
    expect(result.issues).toHaveLength(0);
  });

  it("godtar en disposisjon med forklarende parentes", () => {
    const doc = [
      "| SourceId | Disposisjon |",
      "|---|---|",
      "| medlemsblad-1962 | `reviewed` (kontrollert mot faksimile) |",
    ].join("\n");

    const result = markdownV1Parser.parseReview(doc, {
      knownSourceIds: new Set(["medlemsblad-1962"]),
    });

    expect(result.issues.filter((i) => i.type === "invalid_disposition")).toHaveLength(0);
    expect(result.dispositionsFound).toContain("reviewed");
  });

  it("forkaster ikke en ugyldig kilde-ID i stillhet", () => {
    const doc = [
      "| SourceId | Disposisjon |",
      "|---|---|",
      "| AaFK Medlemsblad 1962 | `reviewed` |",
    ].join("\n");

    const result = markdownV1Parser.parseReview(doc, {
      knownSourceIds: new Set(["medlemsblad-1962"]),
    });

    expect(result.issues.some((i) => i.type === "unknown_source")).toBe(true);
    expect(result.passed).toBe(false);
  });
});

describe("Tilskriving av nye opplysninger til en batch", () => {
  function personWithRole(sourceId: string): Person {
    return {
      id: "lauritz-giske",
      name: "Lauritz Giske",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [
        {
          id: "formann-1953",
          category: "board",
          title: "Formann",
          from: "1953",
          to: "1953",
          sources: [{ sourceId, page: "12", fields: ["roles"] }],
        },
      ],
      providers: [],
      sources: [{ sourceId, page: "12", fields: ["roles"] }],
      conflicts: [],
    };
  }

  const emptyArchive = {
    people: new Map<string, Person>(),
    sourceResults: new Map(),
    matches: new Map(),
    observations: new Map(),
    snapshots: new Map(),
  };

  it("fanger en ny person og rolle som siterer batchens kilde", () => {
    const additions = collectAttributedAdditions(
      new Set(["medlemsblad-1953"]),
      emptyArchive,
      { ...emptyArchive, people: new Map([["lauritz-giske", personWithRole("medlemsblad-1953")]]) },
    );

    expect(additions).toHaveLength(2);
    expect(additions.map((a) => a.path ?? "(hele entiteten)").sort()).toEqual([
      "(hele entiteten)",
      "roles/formann-1953",
    ]);
  });

  it("ignorerer data som siterer en kilde utenfor batchen", () => {
    const additions = collectAttributedAdditions(
      new Set(["medlemsblad-1953"]),
      emptyArchive,
      { ...emptyArchive, people: new Map([["lauritz-giske", personWithRole("en-annen-kilde")]]) },
    );

    expect(additions).toHaveLength(0);
  });

  it("lar et rollefunn stå inne for personfilen, men ikke for andre roller", () => {
    const additions = collectAttributedAdditions(
      new Set(["medlemsblad-1953"]),
      emptyArchive,
      { ...emptyArchive, people: new Map([["lauritz-giske", personWithRole("medlemsblad-1953")]]) },
    );

    const roleFinding: HarvestFinding = {
      id: "f-1",
      source: { sourceId: "medlemsblad-1953", page: 12 },
      type: "person_role",
      claim: { text: "Formann" },
      disposition: "role_created",
      targets: [{ entity: "person", id: "lauritz-giske", path: "roles/formann-1953" }],
      status: "normalized",
      notes: [],
      sources: [],
    };

    expect(findUnaccountedAdditions(additions, [roleFinding])).toHaveLength(0);

    const unrelatedRole = { ...additions[0]!, path: "roles/kasserer-1954" };
    expect(findUnaccountedAdditions([unrelatedRole], [roleFinding])).toHaveLength(1);
  });
});
