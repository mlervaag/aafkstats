import { describe, expect, it } from "vitest";
import { buildDiscoveryClosureStatus } from "../src/historical/discovery-closure.js";

describe("autoritativ discovery closure-ledger", () => {
  it("avstemmer PR198 og etablerer entydige sluttkøer", async () => {
    const report = await buildDiscoveryClosureStatus();

    expect(report.decisionGate).toBe("DISCOVERY_CLOSURE_QUEUE_ESTABLISHED");
    expect(report.baseline.pr198).toEqual({
      totalHypotheses: 636,
      candidateCovered: 626,
      uncovered: 10,
      candidatePages: 2438,
    });
    expect(report.entries.filter((entry) => entry.discoveryOrigins.includes("pr198_wide_retrieval"))).toHaveLength(636);
    expect(report.integrity.orphanDiscoveryReferences).toEqual([]);
    expect(report.integrity.ambiguousInternalState).toEqual([]);
    expect(report.integrity.duplicatePrimarySourceClaimIds).toEqual([]);
    expect(report.integrity.duplicateReviewAssignments).toEqual([]);
    expect(report.totals.trueVisualReviewed).toBe(122);
    expect(report.totals.legacyAiReviewed).toBe(247);

    const queued = [
      ...report.closureQueue.needsVisualReview,
      ...report.closureQueue.requiresRevalidation,
      ...report.closureQueue.readyForCanonicalization,
      ...report.closureQueue.terminal,
    ];
    expect(new Set(queued).size).toBe(report.entries.length);
    expect(queued).toHaveLength(report.entries.length);
  }, 120_000);

  it("avslutter hypoteser som bygde på påstander trukket fra kilden", async () => {
    const report = await buildDiscoveryClosureStatus();
    const withdrawn = report.entries.filter((entry) => entry.withdrawn);

    // Medlemsbladet 1960, nr. 1–2 og 4–19: sto ikke i bladet.
    expect(withdrawn).toHaveLength(18);
    expect(withdrawn.every((entry) => entry.sourceId === "medlemsblad-for-aalesunds-fotb-1960-146a")).toBe(true);
    expect(withdrawn.map((entry) => entry.currentCoordinate.no).sort((a, b) => a - b)).toEqual([1, 2, ...Array.from({ length: 16 }, (_, index) => index + 4)]);
    expect(withdrawn.every((entry) => entry.terminalStatus === "rejected_source_mismatch" && entry.canonical.matchId === null && entry.community.status === "none")).toBe(true);
    expect(report.totals.terminal_rejected_source_mismatch).toBe(31);
    const waiting = new Set([...report.closureQueue.needsVisualReview, ...report.closureQueue.readyForCanonicalization, ...report.closureQueue.communityResearch]);
    expect(withdrawn.some((entry) => waiting.has(entry.sourceClaimId))).toBe(false);
    // De tre fellesskapskandidatene som var laget for dem, henger fortsatt på riktig oppføring.
    expect(withdrawn.filter((entry) => entry.discoveryOrigins.includes("legacy_community_queue")).map((entry) => entry.currentCoordinate.no).sort((a, b) => a - b)).toEqual([4, 5, 10]);
  }, 120_000);

  it("avslutter hypoteser som gjaldt det en rad sa før den ble rettet", async () => {
    const report = await buildDiscoveryClosureStatus();
    const corrected = report.entries.filter((entry) => entry.corrected);

    // Medlemsbladet 1959: tretten rader fra side 60 var ført med feil resultat.
    expect(corrected).toHaveLength(13);
    expect(corrected.every((entry) => entry.sourceId === "medlemsblad-for-aalesunds-fotb-1959-515a")).toBe(true);
    expect(corrected.map((entry) => entry.currentCoordinate.no).sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 25, 26, 28]);
    expect(corrected.every((entry) => entry.terminalStatus === "rejected_source_mismatch" && !entry.withdrawn)).toBe(true);
    // En hypotese om det gamle resultatet er ikke en integritetsfeil.
    expect(report.integrity.ambiguousInternalState).toEqual([]);
  }, 120_000);

  it("regner PR205-invalidering fra claim og review-koordinat", async () => {
    const report = await buildDiscoveryClosureStatus();
    const stale = report.entries.filter((entry) => entry.review.status === "stale_review");

    expect(stale).toHaveLength(17);
    expect(stale.every((entry) => entry.review.validity === "requires_revalidation")).toBe(true);
    expect(stale.every((entry) => entry.review.sourceCoordinateAtReview?.season !== entry.currentCoordinate.season)).toBe(true);
    // Åtte av de sytten gjelder 1965-bladets linjer for 1954, som nå er koblet
    // til kamper datert fra Tidens Krav. Da står de ikke lenger i køen. To til, Ørsta 1952 og
    // Rollon 1953, er koblet til kamper datert fra Sunnmørsposten.
    expect(report.closureQueue.bySelection.pilot.requiresRevalidation).toHaveLength(7);

    const wave2 = report.entries.filter((entry) => entry.selection === "wave2");
    expect(wave2.filter((entry) => entry.currentCoordinate.season >= 1945 && entry.currentCoordinate.season <= 1954)).toHaveLength(67);
    expect(wave2.filter((entry) => entry.currentCoordinate.season >= 1955 && entry.currentCoordinate.season <= 1964)).toHaveLength(100);
    expect(wave2.filter((entry) => entry.currentCoordinate.season >= 1965 && entry.currentCoordinate.season <= 1974)).toHaveLength(16);
    // Tidligere ukoblede Wave 2-påstander som nå er koblet til kanoniske kamper
    // skal ikke bli liggende i review-køen. De fire linjene for 1955 mot Rollon, Sykkylven,
    // Langevåg og Hødd er koblet til kamper lest i Sunnmørsposten, og det samme gjelder
    // linjene for høsten 1956 mot Rollon og Hødd, og for 1957 mot Molde, KFK, Langevåg (to)
    // og Spjelkavik, samt 1958-linjene som er koblet til kamper lest i Sunnmørsposten.
    // Sju andre rader fra høsten 1956 er koblet til kamper lest i Tidens Krav.
    // KFK- og Langevåg-radene fra våren 1957 i årets medlemsblad er også koblet. Det samme er to
    // rader fra kretsens vårcup i april 1958, tre fra Herds sommercup i juli 1958 og CFK-raden fra
    // høsten 1965, koblet til kampen Sunnmørsposten daterer, og to av privatkampene fra 1958. Vårcupens semifinale
    // og finale, Herds sommercup, NM mot Eid og privatkampen mot Aksla fra 1957 er også koblet.
    // Det samme er 1965-bladets rader for åtte kamper fra 1955 og privatkampen mot Aksla 1957,
    // og for åtte kamper fra 1956 og privatkampen mot Stranda 1957. Raden for Sommercup-kampen mot
    // Langevåg i juli 1956 er koblet etter at Sunnmøre Arbeideravis avgjorde resultatet.
    // Raden for Volda-kampen i september 1958 er koblet etter at samme avis ga dagen, og raden for
    // finalen i Sykkylven i juli 1956 etter at Sykkylvsbladet ga dagen. Radene fra
    // Sunnmørscupen på Vigra i april 1961 er koblet til kampen mot Valder. Radene for NM-kampen
    // mot Hødd i juni 1956 er koblet etter at Vikebladet avgjorde resultatet. 1965-bladets rader
    // for privatkampene mot Spjelkavik og Skarbøvik i juni 1958 er koblet etter at Sunnmørsposten
    // ga dagene. Begge bladenes rader for privatkampen mot Spjelkavik i august 1957 er koblet etter
    // at Sunnmørsposten og Sunnmøre Arbeideravis ga dagen. Raden for privatkampen mot Rollon i juni
    // 1957 er koblet etter at en annonse og Sunnmøre Arbeideravis ga dagen. Det samme gjelder
    // radene for Rollon 4–1 og Aksla 2–2 våren 1957, som avisene daterte til 27.4 og 23.5, og
    // radene for de to Guard-kampene i vår- og sommercupen 1957, der Sunnmøre Arbeideravis avgjorde.
    expect(report.closureQueue.bySelection.wave2.needsVisualReview).toHaveLength(17);
  }, 120_000);
});
