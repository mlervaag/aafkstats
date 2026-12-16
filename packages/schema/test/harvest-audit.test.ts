import { describe, it, expect } from "vitest";
import { auditHarvestBatch, type HarvestAuditContext } from "../src/historical/harvest-audit-engine.js";
import type { HarvestBatchManifest } from "../src/historical/harvest-manifest.js";
import type { Source } from "../src/source.js";
import type { Person } from "../src/person.js";
import type { Match } from "../src/match.js";
import type { SourceResultCollection } from "../src/source-result.js";
import type { OrganizationSnapshot } from "../src/organization.js";
import type { HistoricalObservation } from "../src/historical-observation.js";

/**
 * @param options.archiveUnchanged Når true er BASE lik HEAD, altså ingen nye
 *   opplysninger i arkivet. Brukes av tester der funnene ikke skal produsere
 *   data (f.eks. uavklart identitet).
 */
function createMinimalContext(
  manifest: HarvestBatchManifest,
  options: { archiveUnchanged?: boolean } = {},
): HarvestAuditContext {
  const allSources = new Map<string, Source>([
    [
      "nff-arbok-1923",
      {
        id: "nff-arbok-1923",
        title: "NFF Årbok 1923",
        sourceType: "yearbook",
        year: 1923,
        providers: [],
      },
    ],
  ]);

  for (const item of manifest.sourceInventory) {
    if (!allSources.has(item.sourceId)) {
      allSources.set(item.sourceId, {
        id: item.sourceId,
        title: item.sourceId,
        sourceType: "yearbook",
        year: 1923,
        providers: [],
      });
    }
  }

  const headPeople = new Map<string, Person>([
    [
      "nils-jangaard",
      {
        id: "nils-jangaard",
        name: "Nils Jangaard",
        names: [],
        squadNumbers: [],
        coachSpells: [],
        roles: [
          {
            id: "nff-delegat-1923",
            category: "board",
            title: "Delegat til NFFs Forbundsting",
            from: "1923",
            to: "1923",
            sources: [{ sourceId: "nff-arbok-1923", page: "117", fields: ["roles"] }],
          },
        ],
        providers: [],
        sources: [{ sourceId: "nff-arbok-1923", page: "117", fields: ["roles"] }],
        conflicts: [],
      },
    ],
  ]);

  const headSourceResults = new Map<string, SourceResultCollection>([
    [
      "nff-arbok-1923",
      {
        sourceId: "nff-arbok-1923",
        scorePerspective: "aafk",
        seasons: [
          {
            year: 1923,
            page: 117,
            results: [
              {
                no: 1,
                date: "1923-08-12",
                opponent: "Rollon",
                opponentClubId: "rollon",
                score: [2, 1],
                status: "played",
                replay: false,
                extraTime: false,
                round: 1,
                matchId: null,
              },
            ],
          },
        ],
      },
    ],
  ]);

  const headMatches = new Map<string, Match>();
  const headSnapshots = new Map<string, OrganizationSnapshot>();
  const headObservations = new Map<string, HistoricalObservation>();

  return {
    manifest,
    allSources,
    allProviders: new Map(),
    allExtractions: new Map(),
    allSourceResults: headSourceResults,
    basePeople: options.archiveUnchanged ? headPeople : new Map(),
    headPeople,
    baseSourceResults: options.archiveUnchanged ? headSourceResults : new Map(),
    headSourceResults,
    baseSnapshots: new Map(),
    headSnapshots,
    baseObservations: new Map(),
    headObservations,
    baseMatches: new Map(),
    headMatches,
    exceptions: [],
  };
}

/** Et gyldig complete-manifest der bare funnlisten varierer. */
function completeManifestWithFindings(findings: HarvestBatchManifest["findings"]): HarvestBatchManifest {
  return {
    version: 1,
    id: "nff-1923",
    title: "NFF Årbok 1923",
    profile: "yearbook",
    mode: "initial",
    status: "complete",
    scope: { sourceIds: ["nff-arbok-1923"] },
    sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
    coverage: { mode: "pages", expected: 100, reviewed: 100 },
    passes: {
      facsimile_review: { status: "complete", findings: 1 },
      explicit_results: { status: "complete", findings: 1 },
      people_and_roles: { status: "complete", findings: 1 },
      organization: { status: "complete", findings: 0 },
      retrospectives_and_claims: { status: "complete", findings: 0 },
      observations: { status: "complete", findings: 0 },
    },
    findings,
    unresolved: [],
    notes: [],
  };
}

describe("Cross-Layer Harvest Audit Engine", () => {
  it("godkjenner en fullstendig og gyldig batch med status complete", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 1 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-001",
          source: { sourceId: "nff-arbok-1923", page: 117 },
          type: "person_role",
          claim: { text: "Delegat" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/nff-delegat-1923" }],
          status: "normalized",
          notes: [],
        },
        {
          id: "f-002",
          source: { sourceId: "nff-arbok-1923", page: 117 },
          type: "match_result",
          claim: { text: "AaFK - Rollon 2-1" },
          disposition: "source_result_created",
          targets: [{ entity: "source_result", id: "nff-arbok-1923" }],
          status: "normalized",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(true);
    expect(report.unaccountedAdditions).toHaveLength(0);
    expect(report.issues.filter((i) => i.type === "error")).toHaveLength(0);
    expect(report.targetsSummary.roles).toBe(1);
    expect(report.targetsSummary.personTargets).toBe(1);
  });

  it("feiler når arkivet har fått data som ingen funn gjør rede for", () => {
    // Manifestet gjør rede for rollen, men ikke for kilderesultatet som også
    // siterer batchens kilde. Uten den omvendte kontrollen ville et manifest
    // med ett funn kunne ledsage vilkårlig mye udokumentert data.
    const manifest = completeManifestWithFindings([
      {
        id: "f-001",
        source: { sourceId: "nff-arbok-1923", page: 117 },
        type: "person_role",
        claim: { text: "Delegat" },
        disposition: "role_created",
        targets: [{ entity: "person", id: "nils-jangaard", path: "roles/nff-delegat-1923" }],
        status: "normalized",
        notes: [],
      },
    ]);

    const report = auditHarvestBatch(createMinimalContext(manifest));

    expect(report.passed).toBe(false);
    expect(report.unaccountedAdditions).toHaveLength(1);
    expect(report.unaccountedAdditions[0]?.entity).toBe("source_result");
    expect(
      report.issues.some((i) => i.type === "error" && i.category === "coverage"),
    ).toBe(true);
  });

  it("tilskriver ikke batchen data som siterer en helt annen kilde", () => {
    // En ferdig batch skal ikke felles av at en senere PR legger til data fra
    // et annet verk. Bare det som siterer batchens egne kilder er dens ansvar.
    const manifest = completeManifestWithFindings([
      {
        id: "f-001",
        source: { sourceId: "nff-arbok-1923", page: 117 },
        type: "person_role",
        claim: { text: "Delegat" },
        disposition: "role_created",
        targets: [{ entity: "person", id: "nils-jangaard", path: "roles/nff-delegat-1923" }],
        status: "normalized",
        notes: [],
      },
      {
        id: "f-002",
        source: { sourceId: "nff-arbok-1923", page: 117 },
        type: "match_result",
        claim: { text: "AaFK - Rollon 2-1" },
        disposition: "source_result_created",
        targets: [{ entity: "source_result", id: "nff-arbok-1923" }],
        status: "normalized",
        notes: [],
      },
    ]);

    const ctx = createMinimalContext(manifest);
    ctx.headObservations = new Map([
      [
        "fremmed-observasjon",
        {
          id: "fremmed-observasjon",
          title: "Fra et annet verk",
          text: "Denne opplysningen kommer fra en kilde utenfor batchen.",
          date: "1930",
          seasonYears: [],
          sources: [{ sourceId: "en-helt-annen-kilde", page: "4" }],
        } as HistoricalObservation,
      ],
    ]);

    const report = auditHarvestBatch(ctx);

    expect(report.unaccountedAdditions).toHaveLength(0);
    expect(report.passed).toBe(true);
  });

  it("feiler dersom status er complete men person-target mangler", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-001",
          source: { sourceId: "nff-arbok-1923", page: 117 },
          type: "person_role",
          claim: { text: "Delegat" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "ikke-eksisterende-person", path: "roles/nff-delegat-1923" }],
          status: "normalized",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "target" && i.message.includes("ikke-eksisterende-person"))).toBe(true);
  });

  it("godkjenner zero-target disposisjoner (f.eks. identity_uncertain) med tomme targets", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-002",
          source: { sourceId: "nff-arbok-1923", page: 118 },
          type: "person",
          claim: { text: "Ukjent spiller nevnt som Olsen" },
          disposition: "identity_uncertain",
          targets: [],
          status: "unresolved",
          notes: [],
        },
      ],
      unresolved: [
        {
          findingId: "f-002",
          type: "identity_uncertain",
          note: "Fornavn mangler i årboken.",
        },
      ],
      notes: [],
    };

    const ctx = createMinimalContext(manifest, { archiveUnchanged: true });
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(true);
    expect(report.findingsSummary.unresolved).toBe(1);
  });

  it("feiler dersom en target-required disposisjon oppgis uten targets", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-003",
          source: { sourceId: "nff-arbok-1923", page: 118 },
          type: "person_role",
          claim: { text: "Styreverv" },
          disposition: "role_created",
          targets: [],
          status: "normalized",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "target" && i.message.includes("krever minst ett target"))).toBe(true);
  });

  it("feiler dersom status er complete og et funn står igjen som ubehandlet observed", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-004",
          source: { sourceId: "nff-arbok-1923", page: 119 },
          type: "match_result",
          claim: { text: "Kampresultat" },
          disposition: "source_result_created",
          targets: [{ entity: "source_result", id: "nff-arbok-1923" }],
          status: "observed",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "lifecycle" && i.message.includes("observed"))).toBe(true);
  });

  it("feiler dersom status er complete og et funn står som reviewed (ikke-terminal)", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-005",
          source: { sourceId: "nff-arbok-1923", page: 119 },
          type: "person_role",
          claim: { text: "Gjennomgått person" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/nff-delegat-1923" }],
          status: "reviewed",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "lifecycle" && i.message.includes("reviewed"))).toBe(true);
  });

  it("feiler dersom status er complete og coverage mangler helt", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      // coverage mangler helt
      passes: {
        facsimile_review: { status: "complete", findings: 0 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 0 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "coverage" && i.message.includes("krever eksplisitt coverage"))).toBe(true);
  });

  it("feiler dersom status er complete og coverage.expected er 0 ved facsimile required", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 0, reviewed: 0 },
      passes: {
        facsimile_review: { status: "complete", findings: 0 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 0 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "coverage" && i.message.includes("expected: 0"))).toBe(true);
  });

  it("feiler dersom en kilde i scope mangler i frosset sourceInventory ved complete", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923", "nff-arbok-1924"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }], // mangler 1924
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 0 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 0 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "inventory" && i.message.includes("nff-arbok-1924"))).toBe(true);
  });

  it("feiler dersom source-result target path ikke resolve til en reell oppføring", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 1 },
        people_and_roles: { status: "complete", findings: 0 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-006",
          source: { sourceId: "nff-arbok-1923", page: 117 },
          type: "match_result",
          claim: { text: "Ugyldig resultatsti" },
          disposition: "source_result_created",
          targets: [{ entity: "source_result", id: "nff-arbok-1923", path: "seasons/1923/results/999999" }],
          status: "normalized",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "target" && i.message.includes("999999"))).toBe(true);
  });

  it("varsler dersom proveniens har samme sourceId men avvikende sidetall", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "f-007",
          source: { sourceId: "nff-arbok-1923", page: 200 }, // Side 200, mens rollen har side 117
          type: "person_role",
          claim: { text: "Delegat" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/nff-delegat-1923" }],
          status: "normalized",
          notes: [],
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.issues.some((i) => i.category === "provenance" && i.message.includes("side-avvik"))).toBe(true);
  });

  it("feiler dersom en kilde i sourceInventory ikke tilhører scope og ikke er merket out_of_scope ved complete", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [
        { sourceId: "nff-arbok-1923", reviewStatus: "reviewed" },
        { sourceId: "nff-arbok-1999", reviewStatus: "reviewed" }, // Ikke i scope og ikke out_of_scope
      ],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 0 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 0 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(report.issues.some((i) => i.category === "inventory" && i.message.includes("nff-arbok-1999") && i.message.includes("out_of_scope"))).toBe(true);
  });

  it("feiler dersom duplicate_or_reprint mangler duplicateOf eller refererer til original som ikke er reviewed i inventory", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923", "nff-arbok-1923-dup"] },
      sourceInventory: [
        { sourceId: "nff-arbok-1923", reviewStatus: "unavailable" },
        { sourceId: "nff-arbok-1923-dup", reviewStatus: "duplicate_or_reprint", duplicateOf: "nff-arbok-1923" },
      ],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 0 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 0 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    const report = auditHarvestBatch(ctx);

    expect(report.passed).toBe(false);
    expect(
      report.issues.some(
        (i) =>
          i.category === "inventory" &&
          i.message.includes("nff-arbok-1923-dup") &&
          i.message.includes("originalen er ikke"),
      ),
    ).toBe(true);
  });

  it("feiler dersom role_created brukes på en rolle som allerede finnes i BASE ved status complete", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "role-001",
          source: { sourceId: "nff-arbok-1923" },
          type: "person_role",
          claim: { text: "Nils Jangaard: Formann 1924" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/formann-1924" }],
          status: "normalized",
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    // Nils Jangaard har formann-1924 i basePeople:
    ctx.basePeople.set("nils-jangaard", {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [
        {
          id: "formann-1924",
          title: "Formann",
          category: "board",
          year: 1924,
          sources: [{ sourceId: "nff-arbok-1923" }],
        },
      ],
      providers: [],
      sources: [{ sourceId: "nff-arbok-1923" }],
      conflicts: [],
    });
    ctx.headPeople.set("nils-jangaard", ctx.basePeople.get("nils-jangaard")!);

    const report = auditHarvestBatch(ctx);
    expect(report.passed).toBe(false);
    expect(
      report.issues.some(
        (i) =>
          i.category === "target" &&
          i.message.includes("role_created") &&
          i.message.includes("finnes allerede i BASE"),
      ),
    ).toBe(true);
  });

  it("feiler dersom role_enriched brukes på en rolle som ikke finnes i BASE", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "role-001",
          source: { sourceId: "nff-arbok-1923" },
          type: "person_role",
          claim: { text: "Nils Jangaard: Formann 1924" },
          disposition: "role_enriched",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/formann-1924" }],
          status: "normalized",
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    // Nils Jangaard finnes i BASE men har IKKE rollen formann-1924
    ctx.basePeople.set("nils-jangaard", {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [],
      providers: [],
      sources: [],
      conflicts: [],
    });
    ctx.headPeople.set("nils-jangaard", {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [
        {
          id: "formann-1924",
          title: "Formann",
          category: "board",
          year: 1924,
          sources: [{ sourceId: "nff-arbok-1923" }],
        },
      ],
      providers: [],
      sources: [{ sourceId: "nff-arbok-1923" }],
      conflicts: [],
    });

    const report = auditHarvestBatch(ctx);
    expect(report.passed).toBe(false);
    expect(
      report.issues.some(
        (i) =>
          i.category === "target" &&
          i.message.includes("role_enriched") &&
          i.message.includes("finnes ikke i BASE"),
      ),
    ).toBe(true);
  });

  it("krever conflict_registered dersom det opprettes en ny konflikt fra en batchkilde", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "pers-001",
          source: { sourceId: "nff-arbok-1923" },
          type: "person",
          claim: { text: "Nils Jangaard" },
          disposition: "person_created",
          targets: [{ entity: "person", id: "nils-jangaard" }],
          status: "normalized",
        },
      ],
      unresolved: [],
      notes: [],
    };

    const ctx = createMinimalContext(manifest);
    ctx.headSourceResults = new Map();
    // HEAD har lagt til en konflikt med kildereferanse til nff-arbok-1923 og ingen ekstra roller
    ctx.headPeople.set("nils-jangaard", {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [],
      providers: [],
      conflicts: [
        {
          field: "birthDate",
          values: [
            { value: "1895-01-01", providerId: "manual", note: "Kilde: nff-arbok-1923 s. 10" },
            { value: "1896-01-01", providerId: "manual", note: "Annen kilde" },
          ],
          resolved: false,
          decision: "unresolved",
        },
      ],
      sources: [{ sourceId: "nff-arbok-1923" }],
    });

    // Uten et finding for konflikten fanges det opp av attribution
    const reportWithoutFinding = auditHarvestBatch(ctx);
    expect(reportWithoutFinding.unaccountedAdditions.length).toBeGreaterThan(0);
    expect(reportWithoutFinding.passed).toBe(false);

    // Med finding for conflict_registered passerer det
    manifest.findings.push({
      id: "confl-001",
      source: { sourceId: "nff-arbok-1923" },
      type: "source_conflict",
      claim: { text: "Uenighet om fødselsdato for Nils Jangaard" },
      disposition: "conflict_registered",
      targets: [{ entity: "person", id: "nils-jangaard" }],
      status: "normalized",
    });
    const reportWithFinding = auditHarvestBatch(ctx);
    expect(reportWithFinding.unaccountedAdditions.length).toBe(0);
    expect(reportWithFinding.passed).toBe(true);
  });

  it("gjentar ikke created/enriched-kontrollen for funn som allerede sto i manifestet i BASE", () => {
    const manifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "role-001",
          source: { sourceId: "nff-arbok-1923" },
          type: "person_role",
          claim: { text: "Nils Jangaard: Formann 1924" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/formann-1924" }],
          status: "normalized",
        },
      ],
      unresolved: [],
      notes: [],
    };

    const jangaard = {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [
        {
          id: "formann-1924",
          title: "Formann",
          category: "board" as const,
          year: 1924,
          sources: [{ sourceId: "nff-arbok-1923" }],
        },
      ],
      providers: [],
      sources: [{ sourceId: "nff-arbok-1923" }],
      conflicts: [],
    };

    const ctx = createMinimalContext(manifest);
    ctx.basePeople.set("nils-jangaard", jangaard);
    ctx.headPeople.set("nils-jangaard", jangaard);

    // Uten manifestet i BASE er dette den ferske batchen som feilaktig påstår
    // at den opprettet en rolle som allerede fantes.
    expect(auditHarvestBatch(ctx).passed).toBe(false);

    // Med manifestet i BASE er batchen allerede merget: BASE inneholder nå
    // batchens egne tillegg, og et ærlig «role_created» skal ikke begynne å
    // felle seg selv ved neste PR.
    ctx.baseManifests = new Map([[manifest.id, manifest]]);
    const report = auditHarvestBatch(ctx);
    expect(
      report.issues.some((i) => i.message.includes("finnes allerede i BASE")),
    ).toBe(false);
    expect(report.issues.some((i) => i.findingId === "role-001")).toBe(false);
  });

  it("håndhever fortsatt created/enriched for nye funn i en batch som finnes i BASE", () => {
    const baseManifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {},
      findings: [],
      unresolved: [],
      notes: [],
    };

    const manifest: HarvestBatchManifest = {
      ...baseManifest,
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [
        {
          id: "role-002",
          source: { sourceId: "nff-arbok-1923" },
          type: "person_role",
          claim: { text: "Nils Jangaard: Formann 1924" },
          disposition: "role_created",
          targets: [{ entity: "person", id: "nils-jangaard", path: "roles/formann-1924" }],
          status: "normalized",
        },
      ],
    };

    const jangaard = {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [
        {
          id: "formann-1924",
          title: "Formann",
          category: "board" as const,
          year: 1924,
          sources: [{ sourceId: "nff-arbok-1923" }],
        },
      ],
      providers: [],
      sources: [{ sourceId: "nff-arbok-1923" }],
      conflicts: [],
    };

    const ctx = createMinimalContext(manifest);
    ctx.basePeople.set("nils-jangaard", jangaard);
    ctx.headPeople.set("nils-jangaard", jangaard);
    // BASE-manifestet kjenner ikke role-002, så funnet er nytt i denne diffen.
    ctx.baseManifests = new Map([[baseManifest.id, baseManifest]]);

    const report = auditHarvestBatch(ctx);
    expect(
      report.issues.some(
        (i) => i.findingId === "role-002" && i.message.includes("finnes allerede i BASE"),
      ),
    ).toBe(true);
    expect(report.passed).toBe(false);
  });

  it("måler et gammelt funn på nytt dersom disposisjonen er endret under samme ID", () => {
    const baseFinding = {
      id: "role-001",
      source: { sourceId: "nff-arbok-1923" },
      type: "person_role" as const,
      claim: { text: "Nils Jangaard: Formann 1924" },
      disposition: "role_enriched" as const,
      targets: [{ entity: "person" as const, id: "nils-jangaard", path: "roles/formann-1924" }],
      status: "normalized" as const,
    };

    const baseManifest: HarvestBatchManifest = {
      version: 1,
      id: "nff-1923",
      title: "NFF Årbok 1923",
      profile: "yearbook",
      mode: "initial",
      status: "complete",
      scope: { sourceIds: ["nff-arbok-1923"] },
      sourceInventory: [{ sourceId: "nff-arbok-1923", reviewStatus: "reviewed" }],
      coverage: { mode: "pages", expected: 100, reviewed: 100 },
      passes: {},
      findings: [baseFinding],
      unresolved: [],
      notes: [],
    };

    // Samme ID, men disposisjonen er stilt om til created. Det er en ny påstand.
    const manifest: HarvestBatchManifest = {
      ...baseManifest,
      passes: {
        facsimile_review: { status: "complete", findings: 1 },
        explicit_results: { status: "complete", findings: 0 },
        people_and_roles: { status: "complete", findings: 1 },
        organization: { status: "complete", findings: 0 },
        retrospectives_and_claims: { status: "complete", findings: 0 },
        observations: { status: "complete", findings: 0 },
      },
      findings: [{ ...baseFinding, disposition: "role_created" }],
    };

    const jangaard = {
      id: "nils-jangaard",
      name: "Nils Jangaard",
      names: [],
      squadNumbers: [],
      coachSpells: [],
      roles: [
        {
          id: "formann-1924",
          title: "Formann",
          category: "board" as const,
          year: 1924,
          sources: [{ sourceId: "nff-arbok-1923" }],
        },
      ],
      providers: [],
      sources: [{ sourceId: "nff-arbok-1923" }],
      conflicts: [],
    };

    const ctx = createMinimalContext(manifest);
    ctx.basePeople.set("nils-jangaard", jangaard);
    ctx.headPeople.set("nils-jangaard", jangaard);
    ctx.baseManifests = new Map([[baseManifest.id, baseManifest]]);

    const report = auditHarvestBatch(ctx);
    expect(
      report.issues.some(
        (i) => i.findingId === "role-001" && i.message.includes("finnes allerede i BASE"),
      ),
    ).toBe(true);
  });

  it("lar et avgjort kampfunn følge kampen når den flyttes til ny dato og ny ID", () => {
    const match = (id: string, date: string) =>
      ({
        id,
        date,
        status: "played",
        competition: { id: "treningskamp", season: 1923, stage: "friendly" },
        home: { clubId: "aalesunds-fk", score: 1 },
        away: { clubId: "rollon", score: 0 },
        sources: [{ sourceId: "nff-arbok-1923", fields: ["home.score", "away.score"] }],
        providers: [],
        conflicts: [],
      }) as unknown as Match;
    const finding = (target: string): HarvestBatchManifest["findings"][number] =>
      ({
        id: "res-001",
        source: { sourceId: "nff-arbok-1923", page: "6" },
        type: "match_result",
        claim: { text: "Resultatet." },
        disposition: "canonical_enriched",
        targets: [{ entity: "match", id: target }],
        status: "normalized",
      }) as HarvestBatchManifest["findings"][number];
    const base = { ...completeManifestWithFindings([finding("1923-06-21-aalesunds-fk-rollon")]), status: "normalized" } as HarvestBatchManifest;
    const head = { ...base, findings: [finding("1923-06-22-aalesunds-fk-rollon")] } as HarvestBatchManifest;

    const ctx = createMinimalContext(head);
    ctx.baseMatches.set("1923-06-21-aalesunds-fk-rollon", match("1923-06-21-aalesunds-fk-rollon", "1923-06-21"));
    ctx.headMatches.set("1923-06-22-aalesunds-fk-rollon", match("1923-06-22-aalesunds-fk-rollon", "1923-06-22"));
    const message = "finnes ikke i BASE (bruk «canonical_created»)";

    // Den gamle kampen er borte i HEAD, og den nye er samme kamp en dag senere.
    expect(auditHarvestBatch(ctx).issues.some((i) => i.message.includes(message))).toBe(false);
    ctx.baseManifests = new Map([[base.id, base]]);
    expect(auditHarvestBatch(ctx).issues.some((i) => i.message.includes(message))).toBe(false);

    // Finnes den gamle kampen fortsatt, er det ikke en flytting.
    ctx.headMatches.set("1923-06-21-aalesunds-fk-rollon", match("1923-06-21-aalesunds-fk-rollon", "1923-06-21"));
    expect(auditHarvestBatch(ctx).issues.some((i) => i.message.includes(message))).toBe(true);
  });

  it("lar et kampfunn følge kampen når hjemmelaget rettes og lagene bytter side", () => {
    const match = (id: string, home: string, away: string) =>
      ({
        id,
        date: "1935-08-18",
        status: "played",
        competition: { id: "nm", season: 1935, stage: "regular_season" },
        home: { clubId: home, score: 3 },
        away: { clubId: away, score: 3 },
        sources: [{ sourceId: "nff-arbok-1935", fields: ["home.score", "away.score"] }],
        providers: [],
        conflicts: [],
      }) as unknown as Match;
    const finding = (target: string): HarvestBatchManifest["findings"][number] =>
      ({
        id: "res-001",
        source: { sourceId: "nff-arbok-1935", page: "111" },
        type: "match_result",
        claim: { text: "Resultatet." },
        disposition: "canonical_enriched",
        targets: [{ entity: "match", id: target }],
        status: "normalized",
      }) as HarvestBatchManifest["findings"][number];
    const head = { ...completeManifestWithFindings([finding("1935-08-18-brage-aalesunds-fk")]), status: "normalized" } as HarvestBatchManifest;

    const ctx = createMinimalContext(head);
    ctx.baseMatches.set("1935-08-18-aalesunds-fk-brage", match("1935-08-18-aalesunds-fk-brage", "aalesunds-fk", "brage"));
    ctx.headMatches.set("1935-08-18-brage-aalesunds-fk", match("1935-08-18-brage-aalesunds-fk", "brage", "aalesunds-fk"));
    const message = "finnes ikke i BASE (bruk «canonical_created»)";

    expect(auditHarvestBatch(ctx).issues.some((i) => i.message.includes(message))).toBe(false);

    // Mot et annet lag er det ikke samme kamp.
    ctx.baseMatches.set("1935-08-18-aalesunds-fk-brage", match("1935-08-18-aalesunds-fk-brage", "aalesunds-fk", "rollon"));
    expect(auditHarvestBatch(ctx).issues.some((i) => i.message.includes(message))).toBe(true);
  });
});
