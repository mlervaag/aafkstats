import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArchiveYaml as parseYaml } from "../src/yaml.js";
import { repoRoot } from "../src/load.js";
import type { NewspaperEnrichmentStatus } from "../src/historical/newspaper-enrichment-status.js";

// Seriekampene som Sunnmørsposten daterte sesong for sesong i desember 2026, etter
// batchen for 1980–1999. De er lest i faksimile og står med gjennomgang, men hører ikke
// til låsen for batchen.
const opprettetFraSunnmorsposten = new Set([
  // 3. divisjon avdeling E 1980. CFK–AaFK 8. juni er datert fra Tidens Krav.
  "1980-04-27-skarbovik-aalesunds-fk", "1980-05-04-aalesunds-fk-stjordals-blink", "1980-05-10-ranheim-aalesunds-fk",
  "1980-05-15-aalesunds-fk-sandane", "1980-05-18-neset-aalesunds-fk", "1980-05-26-aalesunds-fk-henning",
  "1980-06-01-aalesunds-fk-bergsoy", "1980-06-14-aalesunds-fk-tornado", "1980-06-22-sverre-aalesunds-fk",
  "1980-06-29-aalesunds-fk-orsta", "1980-08-03-aalesunds-fk-skarbovik", "1980-08-10-stjordals-blink-aalesunds-fk",
  "1980-08-16-aalesunds-fk-ranheim", "1980-08-24-sandane-aalesunds-fk", "1980-08-31-aalesunds-fk-neset",
  "1980-09-07-henning-aalesunds-fk", "1980-09-13-bergsoy-aalesunds-fk", "1980-09-20-aalesunds-fk-clausenengen",
  "1980-09-28-tornado-aalesunds-fk", "1980-10-05-aalesunds-fk-sverre", "1980-10-12-orsta-aalesunds-fk",
  // 3. divisjon avdeling E 1981. De fire andre seriekampene er datert fra Tidens Krav.
  "1981-05-03-bryn-aalesunds-fk", "1981-05-06-aalesunds-fk-fram-skatval", "1981-05-16-roros-aalesunds-fk",
  "1981-05-31-aalesunds-fk-stjordals-blink", "1981-06-06-brekken-aalesunds-fk", "1981-06-14-aalesunds-fk-namsos",
  "1981-06-21-strindheim-aalesunds-fk", "1981-06-27-aalesunds-fk-skarbovik", "1981-07-05-sverre-aalesunds-fk",
  "1981-08-02-fram-skatval-aalesunds-fk", "1981-08-08-aalesunds-fk-bryn", "1981-08-23-aalesunds-fk-roros",
  "1981-09-06-stjordals-blink-aalesunds-fk", "1981-09-13-aalesunds-fk-brekken", "1981-09-20-namsos-aalesunds-fk",
  "1981-09-27-aalesunds-fk-strindheim", "1981-10-03-skarbovik-aalesunds-fk", "1981-10-11-aalesunds-fk-sverre",
  // 3. divisjon avdeling D 1984.
  "1984-04-29-aalesunds-fk-bergsoy", "1984-05-13-aalesunds-fk-ny-krohnborg", "1984-05-15-skarbovik-aalesunds-fk",
  "1984-05-20-aalesunds-fk-halsnoy", "1984-05-23-orsta-aalesunds-fk", "1984-05-27-os-aalesunds-fk",
  "1984-06-03-aalesunds-fk-fyllingen", "1984-06-11-jotun-aalesunds-fk", "1984-06-17-sandviken-aalesunds-fk",
  "1984-06-25-aalesunds-fk-langevag", "1984-07-01-hareid-aalesunds-fk", "1984-08-05-bergsoy-aalesunds-fk",
  "1984-08-11-aalesunds-fk-orsta", "1984-08-19-ny-krohnborg-aalesunds-fk", "1984-08-22-aalesunds-fk-skarbovik",
  "1984-08-25-halsnoy-aalesunds-fk", "1984-09-02-aalesunds-fk-os", "1984-09-09-fyllingen-aalesunds-fk",
  "1984-09-16-aalesunds-fk-jotun", "1984-09-23-aalesunds-fk-sandviken", "1984-09-30-langevag-aalesunds-fk",
  "1984-10-07-aalesunds-fk-hareid",
  // 2. divisjon avdeling B 1988.
  "1988-05-01-aalesunds-fk-stromsgodset", "1988-05-08-aalesunds-fk-faaberg", "1988-05-12-namsos-aalesunds-fk",
  "1988-05-15-aalesunds-fk-strindheim", "1988-05-23-aalesunds-fk-alvdal", "1988-05-29-skarp-aalesunds-fk",
  "1988-06-05-aalesunds-fk-mjondalen", "1988-06-19-hamarkameratene-aalesunds-fk", "1988-06-26-bodo-glimt-aalesunds-fk",
  "1988-07-03-aalesunds-fk-sunndal", "1988-07-10-mjolner-aalesunds-fk", "1988-07-17-stromsgodset-aalesunds-fk",
  "1988-07-31-faaberg-aalesunds-fk", "1988-08-07-strindheim-aalesunds-fk", "1988-08-14-aalesunds-fk-namsos",
  "1988-08-21-alvdal-aalesunds-fk", "1988-08-28-aalesunds-fk-skarp", "1988-09-04-mjondalen-aalesunds-fk",
  "1988-09-11-aalesunds-fk-hamarkameratene", "1988-09-25-aalesunds-fk-bodo-glimt", "1988-10-02-sunndal-aalesunds-fk",
  "1988-10-09-aalesunds-fk-mjolner",
]);

// Kampene som Tidens Krav daterte sesong for sesong i desember 2026
// (docs/data/TIDENS_KRAV_SESONG_FOR_SESONG.md) kom etter batchene for 1915–1999.
// De står i kø og hører ikke til låsene.
const tidensKravSesongForSesong = new Set([
  // Sesongene 1948–49, 1949–50 og 1950–51, lest etter de første 108.
  "1948-09-12-clausenengen-aalesunds-fk", "1949-05-15-aalesunds-fk-molde-fk", "1949-05-22-aalesunds-fk-clausenengen",
  "1949-05-29-kfk-aalesunds-fk", "1949-08-21-kfk-aalesunds-fk", "1949-09-04-aalesunds-fk-braatt",
  "1949-09-18-aalesunds-fk-clausenengen", "1949-09-25-molde-fk-aalesunds-fk", "1950-05-07-clausenengen-aalesunds-fk",
  "1950-05-21-aalesunds-fk-kfk", "1950-05-28-braatt-aalesunds-fk", "1950-08-06-clausenengen-aalesunds-fk",
  "1950-09-17-braatt-aalesunds-fk", "1951-04-29-aalesunds-fk-clausenengen", "1951-05-13-aalesunds-fk-braatt",
  // 3. divisjon 1977 og 1978.
  "1977-05-28-aalesunds-fk-kfk", "1977-06-11-traeff-aalesunds-fk", "1977-06-26-clausenengen-aalesunds-fk",
  "1977-08-27-kfk-aalesunds-fk", "1977-09-10-aalesunds-fk-traeff", "1978-05-15-aalesunds-fk-skarbovik",
  "1978-05-20-aalesunds-fk-kfk", "1978-05-27-valder-aalesunds-fk", "1978-06-04-clausenengen-aalesunds-fk",
  "1978-06-25-aalesunds-fk-sunndal", "1978-08-05-aalesunds-fk-orsta", "1978-08-19-kfk-aalesunds-fk",
  "1978-09-02-aalesunds-fk-clausenengen", "1978-10-01-sunndal-aalesunds-fk",
  // 3. divisjon 1980 og 1981.
  "1980-06-08-clausenengen-aalesunds-fk", "1981-05-10-aalesunds-fk-clausenengen", "1981-05-23-andalsnes-aalesunds-fk",
  "1981-08-19-clausenengen-aalesunds-fk", "1981-08-29-aalesunds-fk-andalsnes",
  "1952-06-08-aalesunds-fk-kfk", "1952-08-10-clausenengen-aalesunds-fk", "1952-09-14-aalesunds-fk-kfk",
  "1952-10-12-kfk-aalesunds-fk", "1953-05-03-aalesunds-fk-molde-fk", "1953-05-10-aalesunds-fk-clausenengen",
  "1953-05-14-orsta-aalesunds-fk", "1953-05-31-traeff-aalesunds-fk", "1953-08-02-aalesunds-fk-halsa",
  "1953-08-16-molde-fk-aalesunds-fk", "1954-05-02-aalesunds-fk-molde-fk", "1954-05-09-hodd-aalesunds-fk",
  "1954-05-23-aalesunds-fk-rollon", "1954-05-27-kfk-aalesunds-fk", "1954-08-01-fk-sykkylven-aalesunds-fk",
  "1954-08-15-langevag-aalesunds-fk", "1954-08-22-aalesunds-fk-clausenengen", "1954-09-05-molde-fk-aalesunds-fk",
  "1954-09-12-aalesunds-fk-kfk", "1954-09-26-hodd-aalesunds-fk", "1954-10-17-kfk-aalesunds-fk",
  "1955-05-07-aalesunds-fk-langevag", "1955-05-22-clausenengen-aalesunds-fk", "1955-08-07-traeff-aalesunds-fk",
  "1955-09-04-aalesunds-fk-braatt", "1955-09-18-clausenengen-aalesunds-fk", "1955-10-02-aalesunds-fk-traeff",
  "1956-08-19-aalesunds-fk-braatt", "1956-09-02-aalesunds-fk-framtid", "1956-09-09-molde-fk-aalesunds-fk",
  "1956-09-23-aalesunds-fk-kfk", "1956-09-30-langevag-aalesunds-fk", "1956-10-07-aalesunds-fk-rollon",
  "1956-10-14-braatt-aalesunds-fk", "1957-07-27-aalesunds-fk-kfk", "1957-08-18-rollon-aalesunds-fk",
  "1957-08-25-braatt-aalesunds-fk", "1957-08-29-aalesunds-fk-hodd", "1957-09-15-clausenengen-aalesunds-fk",
  "1957-09-28-kfk-aalesunds-fk", "1957-10-06-aalesunds-fk-langevag", "1958-05-07-aalesunds-fk-rollon",
  "1958-06-01-aalesunds-fk-clausenengen", "1958-09-21-aalesunds-fk-molde-fk", "1958-10-05-hodd-aalesunds-fk",
  "1958-10-12-aalesunds-fk-kfk", "1961-05-14-aalesunds-fk-langevag", "1961-05-27-aalesunds-fk-braatt",
  "1961-07-30-clausenengen-aalesunds-fk", "1961-08-13-aalesunds-fk-hodd", "1961-08-27-aalesunds-fk-langevag",
  "1961-09-03-molde-fk-aalesunds-fk", "1961-09-10-aalesunds-fk-braatt", "1961-10-01-aalesunds-fk-skarbovik",
  "1963-05-12-aalesunds-fk-lillestrom", "1964-05-03-andalsnes-aalesunds-fk", "1964-06-20-molde-fk-aalesunds-fk",
  "1964-08-09-aalesunds-fk-andalsnes", "1964-09-06-aalesunds-fk-kfk", "1964-09-27-braatt-aalesunds-fk",
  "1965-05-09-nord-gossen-aalesunds-fk", "1965-05-23-kfk-aalesunds-fk", "1965-05-30-aalesunds-fk-molde-fk",
  "1965-06-13-aalesunds-fk-clausenengen", "1965-06-20-andalsnes-aalesunds-fk", "1965-08-29-molde-fk-aalesunds-fk",
  "1965-09-05-aalesunds-fk-kfk", "1965-09-26-aalesunds-fk-nord-gossen", "1965-10-03-aalesunds-fk-andalsnes",
  "1966-05-07-molde-fk-aalesunds-fk", "1966-05-30-aalesunds-fk-velledalen-ringen", "1966-06-12-aalesunds-fk-clausenengen",
  "1966-06-18-andalsnes-aalesunds-fk", "1966-08-21-langevag-aalesunds-fk", "1966-08-28-aalesunds-fk-herd",
  "1966-09-04-aalesunds-fk-braatt", "1967-05-07-aalesunds-fk-clausenengen", "1967-06-25-kfk-aalesunds-fk",
  "1967-09-17-molde-fk-aalesunds-fk", "1969-05-26-aalesunds-fk-stabaek", "1970-05-03-aalesunds-fk-aurskog",
  "1971-05-16-eidsvold-turn-aalesunds-fk", "1971-05-29-raufoss-il-aalesunds-fk", "1972-06-04-raufoss-il-aalesunds-fk",
  "1972-07-02-verdal-aalesunds-fk", "1972-08-05-aalesunds-fk-steinkjer", "1972-08-13-aalesunds-fk-clausenengen",
  "1972-08-27-molde-fk-aalesunds-fk", "1972-09-10-valerenga-aalesunds-fk", "1972-09-23-aalesunds-fk-verdal",
  "1972-10-01-brumunddal-aalesunds-fk", "1973-05-20-sogndal-aalesunds-fk", "1973-07-29-aalesunds-fk-bryne",
  "1973-09-02-vard-haugesund-aalesunds-fk", "1973-09-09-clausenengen-aalesunds-fk", "1973-09-30-steinkjer-aalesunds-fk",
  "1974-06-08-henning-aalesunds-fk", "1974-06-16-aalesunds-fk-lillestrom", "1974-08-04-clausenengen-aalesunds-fk",
  "1974-08-25-moss-aalesunds-fk", "1974-09-01-eidsvold-turn-aalesunds-fk", "1974-09-08-aalesunds-fk-frigg",
  "1974-09-29-lillestrom-aalesunds-fk", "1975-08-03-aalesunds-fk-bryne", "1975-08-30-hodd-aalesunds-fk",
  "1975-09-07-aalesunds-fk-varegg-fotball-men", "1975-09-28-florvag-aalesunds-fk", "1976-10-23-nessegutten-aalesunds-fk",
]);

// Herd-kampen i 1965 sto på 23. mai da batchen for 1963–1971 ble kjørt, med et OCR-treff i
// Sunnmørsposten 24.5. Tidens Krav flyttet den til 2. mai, og treffet gjaldt en annen kamp.
// Referatet i Sunnmørsposten 3.5 er senere lest i sunnmorsposten-1965-1967.yaml. Kampen står
// fortsatt utenfor låsen.
const flyttetEtterTidensKrav = new Set(["1965-05-02-aalesunds-fk-herd"]);

// De 34 seriekampene fra 2. divisjon 1972–1976 og den første kvalifiseringskampen i 1976 ble
// datert fra Sunnmørsposten etter batchen for 1972–1978, og lest i sunnmorsposten-1972.yaml
// til -1976.yaml. De har fått sin egen gjennomgang og hører ikke til låsene.
const datert1972Til1976 = new Set([
  "1972-06-18-stabaek-aalesunds-fk", "1972-07-30-frigg-aalesunds-fk", "1972-09-06-aalesunds-fk-raufoss-il",
  "1972-10-08-aalesunds-fk-stabaek", "1973-04-29-bryne-aalesunds-fk", "1973-05-06-aalesunds-fk-hodd",
  "1973-06-11-florvag-aalesunds-fk", "1973-06-17-aalesunds-fk-steinkjer", "1973-08-05-hodd-aalesunds-fk",
  "1973-08-15-aalesunds-fk-skarbovik", "1973-08-26-aalesunds-fk-sogndal", "1973-09-15-aalesunds-fk-florvag",
  "1973-10-07-aalesunds-fk-molde-fk", "1974-06-20-lyn-aalesunds-fk", "1974-08-11-aalesunds-fk-steinkjer",
  "1974-09-15-hodd-aalesunds-fk", "1974-09-22-aalesunds-fk-henning", "1974-10-06-aalesunds-fk-lyn",
  "1975-05-19-aalesunds-fk-hodd", "1975-06-22-aalesunds-fk-florvag", "1975-08-08-lyn-aalesunds-fk",
  "1975-08-24-aalesunds-fk-steinkjer", "1975-09-11-frigg-aalesunds-fk", "1975-09-21-aalesunds-fk-sunndal",
  "1975-10-05-aalesunds-fk-vard-haugesund", "1976-04-30-aalesunds-fk-varegg-fotball-men", "1976-05-09-stavanger-if-aalesunds-fk",
  "1976-05-23-fram-larvik-aalesunds-fk", "1976-06-06-odds-ballklubb-aalesunds-fk", "1976-06-20-os-aalesunds-fk",
  "1976-09-04-hodd-aalesunds-fk", "1976-09-12-aalesunds-fk-odds-ballklubb", "1976-09-19-sarpsborg-aalesunds-fk",
  "1976-10-03-larvik-turn-aalesunds-fk", "1976-10-17-aalesunds-fk-nessegutten",
]);

// De 26 seriekampene fra Landsdelsserien 1952–1954 og 3. divisjon Møre 1965–1966 som Tidens Krav
// hadde uten dag, ble datert fra Sunnmørsposten etter batchene for 1915–1962 og 1963–1971, og lest
// i sunnmorsposten-1952.yaml til -1954.yaml, -1965.yaml og -1966.yaml. De har fått sin egen
// gjennomgang og hører ikke til låsene.
const datert1952Til1966 = new Set([
  "1952-06-01-aalesunds-fk-molde-fk", "1952-08-03-aalesunds-fk-traeff", "1952-08-24-aalesunds-fk-orsta",
  "1952-08-31-langevag-aalesunds-fk", "1952-09-07-molde-fk-aalesunds-fk", "1952-09-21-hodd-aalesunds-fk",
  "1952-09-28-aalesunds-fk-hodd", "1953-05-25-aalesunds-fk-langevag", "1953-08-30-rollon-aalesunds-fk",
  "1953-09-20-langevag-aalesunds-fk", "1953-09-27-aalesunds-fk-orsta", "1953-10-04-orsta-aalesunds-fk",
  "1953-10-11-halsa-aalesunds-fk", "1954-05-30-aalesunds-fk-langevag", "1954-08-11-aalesunds-fk-rollon",
  "1954-10-10-aalesunds-fk-hodd", "1965-08-15-herd-aalesunds-fk", "1965-09-11-langevag-aalesunds-fk",
  "1965-09-19-clausenengen-aalesunds-fk", "1966-05-14-aalesunds-fk-langevag", "1966-05-19-herd-aalesunds-fk",
  "1966-05-22-braatt-aalesunds-fk", "1966-08-06-aalesunds-fk-molde-fk", "1966-09-11-velledalen-ringen-aalesunds-fk",
  "1966-09-25-clausenengen-aalesunds-fk", "1966-10-02-aalesunds-fk-andalsnes",
]);

// Tolv seriekamper fra 1948–49, 1949–50 og 1950–51 som Tidens Krav holdt tilbake, ble datert fra
// Sunnmørsposten og lest i sunnmorsposten-1948.yaml til -1951.yaml. Annonsene i avisa ga hjemmelaget
// i byoppgjørene. Molde–AaFK 1951 fikk dagen fra Romsdals Budstikke, fordi referatet i Sunnmørsposten
// mangler dagord. De har fått sin egen gjennomgang og hører ikke til låsene.
const datert1948Til1951 = new Set([
  "1948-08-20-aalesunds-fk-herd", "1948-10-17-herd-aalesunds-fk", "1949-05-08-aalesunds-fk-rollon",
  "1949-08-07-aalesunds-fk-rollon", "1949-08-13-aalesunds-fk-molde-fk", "1950-05-02-rollon-aalesunds-fk",
  "1950-08-13-aalesunds-fk-rollon",
  "1950-08-20-aalesunds-fk-molde-fk", "1950-09-03-hodd-aalesunds-fk", "1950-09-10-aalesunds-fk-hodd",
  "1951-05-06-molde-fk-aalesunds-fk", "1951-05-20-rollon-aalesunds-fk",
]);

// Tolv seriekamper fra 3. divisjon Møre 1977–1978 og 2. divisjon 1979 som Tidens Krav holdt
// tilbake, ble datert fra Sunnmørsposten og lest i sunnmorsposten-1977.yaml til -1979.yaml. De har
// fått sin egen gjennomgang og hører ikke til låsene. Summene for 1979 i statusfila teller likevel
// de to fra 1979, så de er to høyere enn piloten.
const datert1977Til1979 = new Set([
  "1977-06-18-aalesunds-fk-bergsoy", "1977-09-04-herd-aalesunds-fk", "1977-09-25-aalesunds-fk-clausenengen",
  "1978-04-29-aalesunds-fk-rollon", "1978-05-07-orsta-aalesunds-fk", "1978-06-16-herd-aalesunds-fk",
  "1978-07-30-rollon-aalesunds-fk", "1978-08-12-skarbovik-aalesunds-fk", "1978-08-25-aalesunds-fk-valder",
  "1978-09-23-aalesunds-fk-herd", "1979-08-12-aalesunds-fk-steinkjer", "1979-09-15-mjolner-aalesunds-fk",
]);

describe("newspaper enrichment status", () => {
  it("partisjonerer alle 39 daterte 1979-kampene deterministisk etter piloten", async () => {
    const raw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-status.yaml"), "utf8");
    const status = parseYaml(raw) as NewspaperEnrichmentStatus;
    const entries = status.entries.filter((entry) => entry.season === 1979 && !datert1977Til1979.has(entry.matchId));

    expect(status.contract).toBe("newspaper-enrichment-status@3");
    expect(status.searchPolicy).toEqual({
      initialWindowDays: 2,
      expandedWindowDays: 3,
      resultIsRequired: false,
      pipeline: "canonical_match_date_anchored",
      reviewMethod: "ocr_api",
      facsimileReviewRequired: false,
      reviewBasis: "nb_ocr_api_production_policy",
      calibration: {
        season: 1979,
        facsimileSampleMatchLinkAccuracyPercent: 100,
        allMatchesFacsimileReviewed: false,
      },
    });
    expect(entries).toHaveLength(39);
    expect(status.entries.filter((entry) => entry.season === 1979 && datert1977Til1979.has(entry.matchId))
      .map((entry) => entry.enrichmentStatus)).toEqual(["complete", "complete"]);
    expect(status.pilot1979.canonicalMatchesInScope).toBe(41);
    expect(status.pilot1979.withSmpMention).toBe(33);
    expect(status.pilot1979.matchReports).toBe(25);
    expect(status.pilot1979.postMatchEvidence).toBe(30);
    expect(status.pilot1979.ocrCorrelated).toBe(32);
    expect(status.pilot1979.noOcrCandidate).toBe(8);
    expect(status.pilot1979.enrichmentComplete).toBe(24);
    expect(status.pilot1979.residualQueue).toBe(17);
    expect(status.pilot1979.residualConflictCandidate).toBe(1);
    expect(entries.find((entry) => entry.matchId === "1979-04-29-aalesunds-fk-hodd")).toMatchObject({
      date: "1979-04-29",
      opponent: "Hødd",
      competition: "forstedivisjon",
      homeAway: "home",
      score: "0-1",
      hasSmpMention: true,
      hasMatchReport: true,
      hasPostMatchEvidence: true,
      ocrCorrelated: true,
      facsimileReviewed: true,
      reviewStatus: "ocr_correlated",
      enrichmentStatus: "complete",
      residualReason: "complete",
    });
    expect(entries.find((entry) => entry.matchId === "1979-08-18-stjordals-blink-aalesunds-fk")).toMatchObject({
      hasSmpMention: true,
      conflictCandidate: true,
      enrichmentStatus: "residual",
      residualReason: "conflict_candidate",
    });
  });

  it("den versjonerte køen inneholder ikke avis-OCR", async () => {
    const raw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-status.yaml"), "utf8");
    expect(raw).not.toMatch(/fullText|rawOcr|quote:/u);
  });

  it("låser produksjonsbatchen 1972–1978 og 1979-kalibreringen", async () => {
    const raw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-status.yaml"), "utf8");
    const status = parseYaml(raw) as NewspaperEnrichmentStatus;
    const inRange = status.entries.filter((entry) => entry.season >= 1972 && entry.season <= 1978);
    // Sunnmørsposten 1972–1976, lest med innlogget tilgang, ga tjuetre av kampene som Tidens Krav
    // daterte, en gjennomgang, og alle tjuetre ble komplette. De andre står fortsatt i kø.
    const lestSmp = new Set<string>();
    for (const year of [1972, 1973, 1974, 1975, 1976]) {
      const ledger = await readFile(
        join(repoRoot(), "data", "discovery", "facsimile-readings", `sunnmorsposten-${year}-felt.yaml`), "utf8");
      for (const reading of (parseYaml(ledger) as { readings: Array<{ matchId: string }> }).readings) {
        lestSmp.add(reading.matchId);
      }
    }
    const tidensKrav = inRange.filter((entry) => tidensKravSesongForSesong.has(entry.matchId));
    expect(tidensKrav.filter((entry) => !lestSmp.has(entry.matchId)).map((entry) => entry.reviewStatus))
      .toEqual(Array(16).fill("pending"));
    expect(tidensKrav.filter((entry) => lestSmp.has(entry.matchId))
      .map((entry) => `${entry.reviewStatus}/${entry.enrichmentStatus}`))
      .toEqual(Array(23).fill("ocr_correlated/complete"));
    expect(inRange.filter((entry) => datert1972Til1976.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(datert1972Til1976.size).fill("complete"));
    expect(inRange.filter((entry) => datert1977Til1979.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(10).fill("complete"));
    const scaled = inRange.filter((entry) => !tidensKravSesongForSesong.has(entry.matchId)
      && !datert1972Til1976.has(entry.matchId) && !datert1977Til1979.has(entry.matchId));

    expect([1972, 1973, 1974, 1975, 1976, 1977, 1978].map((year) => scaled.filter((entry) => entry.season === year).length))
      .toEqual([6, 4, 6, 11, 12, 7, 2]);
    expect(scaled).toHaveLength(48);
    // Sunnmørsposten 1972 ga fem av de seks kampene fra 1972 en gjennomgang. To av dem, mot
    // Clausenengen i mai og Brumunddal i juni, hadde ingen OCR-kandidat, og to fikk pauseresultatet.
    // Sunnmørsposten 1973 ga alle fire kampene fra 1973 en gjennomgang. Tre av dem hadde ingen
    // OCR-kandidat, og Skarbøvik borte og Clausenengen hjemme fikk pauseresultatet.
    // Sunnmørsposten 1974 ga alle seks kampene fra 1974 en gjennomgang. Moss hjemme var en
    // konfliktkandidat fordi OCR leste 3–1. Faksimilen har 2–1, så kampen ble komplett. Den og
    // Clausenengen og Steinkjer fikk pauseresultatet. Sunnmørsposten 1975 ga åtte av de elleve
    // kampene fra 1975 en gjennomgang. Tre av dem, Varegg og Vard borte og Eid i cupen, hadde ingen
    // OCR-kandidat. Lyn, Træff, Eid, Vard og Start fikk pauseresultatet. Sunnmørsposten 1976 ga ti
    // av de tolv kampene fra 1976 en gjennomgang. Tre av dem, Varegg borte og Fram og Os hjemme,
    // hadde ingen OCR-kandidat. Åtte fikk pauseresultatet, alle unntatt Moss og Hødd hjemme.
    expect(scaled.filter((entry) => entry.hasSmpMention)).toHaveLength(47);
    expect(scaled.filter((entry) => entry.canonicalLinked)).toHaveLength(47);
    expect(scaled.filter((entry) => entry.reviewStatus === "ocr_correlated")).toHaveLength(45);
    expect(scaled.filter((entry) => entry.conflictCandidate)).toHaveLength(2);
    expect(scaled.filter((entry) => entry.reviewStatus === "no_ocr_candidate")).toHaveLength(1);
    expect(scaled.filter((entry) => entry.hasMatchReport)).toHaveLength(45);
    expect(scaled.filter((entry) => entry.hasPostMatchEvidence)).toHaveLength(45);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "complete")).toHaveLength(43);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "residual")).toHaveLength(5);
    // OCR-løypa for Sunnmørsposten skrev tre pauseresultater og ingen andre fakta. De to
    // kampene mot Moss i 1976 har siden fått pause, bane, dommer og mer fra faktaboksene i
    // Moss Dagblad, lest i faksimile. Lesingen av Tidens Krav i faksimile
    // (tidens-krav-1972-1979.yaml) ga 22 kamper til i batchen målscorere, bane, tilskuertall
    // eller dommer, og 16 av dem pauseresultatet.
    const withFacts = scaled.filter((entry) => entry.lineup || entry.goalscorers || entry.arena || entry.attendance || entry.referee);
    expect(scaled.filter((entry) => entry.halfTimeScore)).toHaveLength(41);
    expect(withFacts.map((entry) => entry.matchId).sort()).toEqual([
      "1972-04-29-aalesunds-fk-frigg", "1972-05-07-steinkjer-aalesunds-fk", "1972-05-14-clausenengen-aalesunds-fk",
      "1972-05-22-aalesunds-fk-molde-fk", "1972-06-11-aalesunds-fk-valerenga", "1972-06-25-aalesunds-fk-brumunddal",
      "1973-05-13-skarbovik-aalesunds-fk", "1973-05-27-aalesunds-fk-vard-haugesund",
      "1973-06-03-aalesunds-fk-clausenengen", "1973-06-23-molde-fk-aalesunds-fk",
      "1974-04-28-aalesunds-fk-clausenengen", "1974-05-05-steinkjer-aalesunds-fk", "1974-05-12-aalesunds-fk-moss",
      "1974-05-19-aalesunds-fk-eidsvold-turn", "1974-05-26-frigg-aalesunds-fk", "1974-06-03-aalesunds-fk-hodd", "1975-04-27-bryne-aalesunds-fk", "1975-05-01-aalesunds-fk-lyn",
      "1975-05-08-steinkjer-aalesunds-fk", "1975-05-25-varegg-fotball-men-aalesunds-fk", "1975-05-29-traeff-aalesunds-fk",
      "1975-06-11-eid-il-aalesunds-fk", "1975-06-15-sunndal-aalesunds-fk", "1975-06-25-aalesunds-fk-molde-fk",
      "1975-06-29-vard-haugesund-aalesunds-fk", "1975-08-17-start-aalesunds-fk",
      "1976-05-16-aalesunds-fk-moss", "1976-05-30-aalesunds-fk-hodd", "1976-06-13-aalesunds-fk-sarpsborg",
      "1976-06-27-aalesunds-fk-larvik-turn", "1976-07-25-folldal-aalesunds-fk", "1976-07-29-aalesunds-fk-folldal",
      "1976-08-02-varegg-fotball-men-aalesunds-fk", "1976-08-08-aalesunds-fk-stavanger-if",
      "1976-08-15-aalesunds-fk-sk-brann", "1976-08-21-moss-aalesunds-fk", "1976-08-29-aalesunds-fk-fram-larvik",
      "1976-09-26-aalesunds-fk-os", "1977-09-17-bergsoy-aalesunds-fk", "1978-10-15-aalesunds-fk-neset",
    ]);

    // De to seriekampene fra 1979 i sunnmorsposten-1979.yaml ga pause, tilskuertall, bane og dommer.
    expect(status.seasons["1979"]).toMatchObject({
      canonicalMatchesInScope: 41,
      withSmpMention: 33,
      matchReports: 25,
      postMatchEvidence: 30,
      ocrCorrelated: 32,
      noOcrCandidate: 8,
      conflictCandidates: 1,
      enrichmentComplete: 24,
      residualQueue: 17,
      newHalfTimeScores: 9,
      newAttendances: 7,
      newArenas: 4,
      newReferees: 3,
    });
  });

  it("låser produksjonsbatchen 1963–1971 uten å endre senere regresjonssett", async () => {
    const raw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-status.yaml"), "utf8");
    const status = parseYaml(raw) as NewspaperEnrichmentStatus;
    const inRange = status.entries.filter((entry) => entry.season >= 1963 && entry.season <= 1971);
    // Sunnmørsposten 1965–1967 og 1968–1971, lest med innlogget tilgang, ga 21 av kampene som
    // Tidens Krav daterte, en gjennomgang, og alle 21 ble komplette. De andre står fortsatt i kø.
    const lestMedInnlogging = new Set<string>();
    for (const file of ["sunnmorsposten-1965-1967.yaml", "sunnmorsposten-1968-1971-felt.yaml"]) {
      const ledgerRaw = await readFile(join(repoRoot(), "data", "discovery", "facsimile-readings", file), "utf8");
      for (const reading of (parseYaml(ledgerRaw) as { readings: Array<{ matchId: string }> }).readings) {
        lestMedInnlogging.add(reading.matchId);
      }
    }
    const tidensKrav = inRange.filter((entry) => tidensKravSesongForSesong.has(entry.matchId));
    expect(tidensKrav.filter((entry) => !lestMedInnlogging.has(entry.matchId)).map((entry) => entry.reviewStatus))
      .toEqual(Array(8).fill("pending"));
    expect(tidensKrav.filter((entry) => lestMedInnlogging.has(entry.matchId))
      .map((entry) => `${entry.reviewStatus}/${entry.enrichmentStatus}`))
      .toEqual(Array(21).fill("ocr_correlated/complete"));
    expect(inRange.filter((entry) => flyttetEtterTidensKrav.has(entry.matchId))
      .map((entry) => `${entry.reviewStatus}/${entry.enrichmentStatus}`))
      .toEqual(["ocr_correlated/complete"]);
    // De åtte seriekampene fra 2. divisjon 1963 i sunnmorsposten-1963.yaml og de seks fra
    // 3. divisjon Møre 1964 i sunnmorsposten-1964.yaml ble lest etter at batchen ble kjørt, og
    // har fått sin egen gjennomgang. De hører ikke til låsen. AaFK–Braatt 14.6.1964 ble avbrutt
    // og er ute av omfanget, og AaFK–Herd 30.8.1964 ble ikke spilt og er slettet. Det samme
    // gjelder de fjorten privatkampene, to NM-kampene og fire turneringskampene fra 1964, og de tre
    // treningskampene, NM-kampen og de ni privatkampene fra 1963, som ble lest senere. VRF–AaFK
    // 19.4.1964 ble ikke spilt og er slettet: 1–3 er NM-kampen 6. juni. De 49 seriekampene fra
    // 2. divisjon 1968–1971 i sunnmorsposten-1968.yaml til -1971.yaml hører heller ikke til låsen.
    const lestILesefil = new Set([
      "1963-05-19-lisleby-aalesunds-fk", "1963-05-23-aalesunds-fk-ostsiden-il", "1963-05-26-aalesunds-fk-rosenborg-bk",
      "1963-06-09-greaker-aalesunds-fk", "1963-06-16-raufoss-il-aalesunds-fk", "1963-08-25-aalesunds-fk-raufoss-il",
      "1963-09-22-aalesunds-fk-lisleby", "1963-10-06-aalesunds-fk-greaker",
      "1963-03-30-aalesunds-fk-herd", "1963-04-07-aalesunds-fk-rollon", "1963-04-21-clausenengen-aalesunds-fk",
      "1963-06-03-aalesunds-fk-clausenengen", "1963-04-15-stryn-aalesunds-fk", "1963-04-28-aalesunds-fk-langevag",
      "1963-05-09-aalesunds-fk-valder", "1963-06-12-aalesunds-fk-sunnmore-juniorkretslag",
      "1963-07-10-aalesunds-fk-horsens", "1963-07-27-os-aalesunds-fk", "1963-11-03-aalesunds-fk-herd",
      "1963-08-09-langevag-aalesunds-fk", "1963-08-01-aalesunds-fk-valder",
      "1964-05-16-herd-aalesunds-fk", "1964-07-04-aalesunds-fk-braatt", "1964-08-16-hodd-aalesunds-fk",
      "1964-08-27-aalesunds-fk-herd", "1964-09-13-langevag-aalesunds-fk", "1964-10-04-aalesunds-fk-molde-fk",
      "1964-03-22-spjelkavik-aalesunds-fk", "1964-04-04-aalesunds-fk-spjelkavik", "1964-04-07-valder-aalesunds-fk",
      "1964-04-11-aalesunds-fk-skarbovik", "1964-04-18-aalesunds-fk-velledalen-ringen", "1964-04-25-molde-fk-aalesunds-fk",
      "1964-06-06-velledalen-ringen-aalesunds-fk", "1964-06-28-aalesunds-fk-zeljeznicar", "1964-07-01-aalesunds-fk-rollon",
      "1964-07-18-fk-sykkylven-aalesunds-fk", "1964-07-23-aalesunds-fk-fk-sykkylven", "1964-07-25-aalesunds-fk-arstad-il",
      "1964-09-19-traeff-aalesunds-fk", "1964-09-20-molde-fk-aalesunds-fk", "1964-10-17-aalesunds-fk-velledalen-ringen",
      "1964-10-18-stranda-aalesunds-fk", "1964-10-11-aalesunds-fk-eid-il",
      "1964-04-28-aalesunds-fk-aksla", "1964-06-24-langevag-aalesunds-fk", "1964-08-03-aalesunds-fk-langevag",
      "1968-05-05-aalesunds-fk-raufoss-il", "1968-05-12-mjondalen-aalesunds-fk", "1968-05-19-aalesunds-fk-hodd",
      "1968-05-26-aalesunds-fk-hamarkameratene", "1968-06-03-steinkjer-aalesunds-fk", "1968-06-09-aalesunds-fk-gjovik-lyn",
      "1968-06-16-aurskog-aalesunds-fk", "1968-08-11-raufoss-il-aalesunds-fk", "1968-08-25-aalesunds-fk-mjondalen",
      "1968-09-01-hodd-aalesunds-fk", "1968-09-08-hamarkameratene-aalesunds-fk", "1968-09-22-aalesunds-fk-steinkjer",
      "1968-09-29-gjovik-lyn-aalesunds-fk", "1968-10-06-aalesunds-fk-aurskog", "1969-05-04-hamarkameratene-aalesunds-fk",
      "1969-05-11-aalesunds-fk-orn", "1969-05-15-falken-aalesunds-fk", "1969-06-08-aurskog-aalesunds-fk",
      "1969-06-15-aalesunds-fk-frigg", "1969-06-21-raufoss-il-aalesunds-fk", "1969-08-10-aalesunds-fk-hamarkameratene",
      "1969-08-17-orn-aalesunds-fk", "1969-08-31-aalesunds-fk-falken", "1969-09-07-aalesunds-fk-aurskog",
      "1969-09-14-stabaek-aalesunds-fk", "1969-09-28-aalesunds-fk-raufoss-il", "1969-10-05-frigg-aalesunds-fk",
      "1970-05-09-valerenga-aalesunds-fk", "1970-05-15-aalesunds-fk-steinkjer", "1970-05-24-eik-tonsberg-aalesunds-fk",
      "1970-05-31-aalesunds-fk-lyn", "1970-06-14-raufoss-il-aalesunds-fk", "1970-06-21-aalesunds-fk-drafn",
      "1970-08-02-aurskog-aalesunds-fk", "1970-08-16-aalesunds-fk-valerenga", "1970-08-23-steinkjer-aalesunds-fk",
      "1970-09-06-aalesunds-fk-eik-tonsberg", "1970-09-20-lyn-aalesunds-fk", "1970-09-27-aalesunds-fk-raufoss-il",
      "1970-10-11-drafn-aalesunds-fk", "1971-05-09-aalesunds-fk-aurskog", "1971-06-11-skeid-aalesunds-fk",
      "1971-06-20-aalesunds-fk-steinkjer", "1971-08-08-aalesunds-fk-molde-fk", "1971-08-22-aurskog-aalesunds-fk",
      "1971-08-29-aalesunds-fk-raufoss-il", "1971-09-05-stabaek-aalesunds-fk", "1971-09-12-aalesunds-fk-eidsvold-turn",
      "1971-10-03-steinkjer-aalesunds-fk",
    ]);
    expect(inRange.filter((entry) => lestILesefil.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(lestILesefil.size).fill("complete"));
    // AaFK–Stabæk og AaFK–Skeid 1971 er datert fra Arbeiderbladet fordi SMP mangler referatene.
    // Uten en SMP-gjennomgang står de som rest, og de hører ikke til låsen.
    const utenSmp = new Set(["1971-05-23-aalesunds-fk-stabaek", "1971-09-19-aalesunds-fk-skeid"]);
    expect(inRange.filter((entry) => utenSmp.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(["residual", "residual"]);
    expect(inRange.filter((entry) => datert1952Til1966.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(10).fill("complete"));
    const scaled = inRange.filter((entry) => !tidensKravSesongForSesong.has(entry.matchId)
      && !flyttetEtterTidensKrav.has(entry.matchId) && !lestILesefil.has(entry.matchId) && !utenSmp.has(entry.matchId)
      && !datert1952Til1966.has(entry.matchId));

    expect([1963, 1964, 1965, 1966, 1967, 1968, 1969, 1970, 1971].map((year) => scaled.filter((entry) => entry.season === year).length))
      .toEqual([10, 4, 7, 1, 13, 1, 0, 0, 2]);
    expect(scaled).toHaveLength(38);
    // Cupkampene mot Rosenborg og Vålerenga i 1965 hadde ingen OCR-kandidat. Sunnmørsposten
    // 1965–1966 ga dem referat, og begge gikk fra rest til komplett. Sunnmørsposten 1967 ga sju
    // seriekamper uten OCR-kandidat et referat og gjorde ni av de tretten fra 1967 komplette.
    // Sunnmørsposten 1968–1971 gjorde NM-kampene mot Bodø/Glimt og Mjølner i 1971 komplette.
    // NM-kampen mot Molde 1968 står fortsatt som rest: referatet sto 28.6, før datoen 30.6
    // som arkivet har, og teller derfor ikke som referat etter kampen.
    expect(scaled.filter((entry) => entry.hasSmpMention)).toHaveLength(37);
    expect(scaled.filter((entry) => entry.canonicalLinked)).toHaveLength(35);
    expect(scaled.filter((entry) => entry.reviewStatus === "ocr_correlated")).toHaveLength(33);
    expect(scaled.filter((entry) => entry.conflictCandidate)).toHaveLength(2);
    expect(scaled.filter((entry) => entry.reviewStatus === "no_ocr_candidate")).toHaveLength(3);
    expect(scaled.filter((entry) => entry.hasMatchReport)).toHaveLength(33);
    expect(scaled.filter((entry) => entry.hasPostMatchEvidence)).toHaveLength(34);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "complete")).toHaveLength(31);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "residual")).toHaveLength(7);
    expect(scaled.filter((entry) => entry.conflictCandidate && entry.enrichmentStatus !== "residual")).toHaveLength(0);

    const regression1972 = status.entries.filter((entry) => entry.season === 1972
      && !tidensKravSesongForSesong.has(entry.matchId) && !datert1972Til1976.has(entry.matchId));
    expect(regression1972).toHaveLength(6);
    // Sunnmørsposten 1972 ga kampene mot Clausenengen i mai og Brumunddal i juni sin omtale.
    expect(regression1972.filter((entry) => entry.hasSmpMention)).toHaveLength(6);
    expect(status.seasons["1979"]).toMatchObject({
      canonicalMatchesInScope: 41,
      withSmpMention: 33,
      enrichmentComplete: 24,
      residualQueue: 17,
    });
  });

  it("låser massebatchen 1915–1962 og avistittelgrensen", async () => {
    const raw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-status.yaml"), "utf8");
    const status = parseYaml(raw) as NewspaperEnrichmentStatus;
    // Batchen er de 189 kampene som fantes da den ble kjørt. De fjorten seriekampene fra 1959
    // og 1960 som Tidens Krav daterte etterpå, de åtte som Sunnmørsposten daterte etter dem, og de ti
    // privat- og turneringskampene fra 1959, de elleve cupkampene fra 1960 og de fire privatkampene
    // fra 1960 som Sunnmørsposten daterte deretter, står i kø; de hører ikke til låsen. Det gjør heller
    // ikke privatkampen mot Mjøndalen 1962, som Sunnmørsposten daterer uten referat. To av
    // seriekampene, mot Skarbøvik 19.5.1960 og Framtid 2.10.1960, er senere lest i lesefilene og
    // står der i stedet.
    const datertSenere = new Set([
      "1959-08-02-kfk-aalesunds-fk", "1959-08-11-aalesunds-fk-langevag", "1959-08-16-clausenengen-aalesunds-fk",
      "1959-08-23-aalesunds-fk-molde-fk", "1959-08-30-aalesunds-fk-braatt", "1959-09-27-aalesunds-fk-kfk",
      "1959-10-04-langevag-aalesunds-fk", "1960-05-29-aalesunds-fk-clausenengen",
      "1960-07-31-framtid-aalesunds-fk", "1960-08-06-aalesunds-fk-molde-fk", "1960-09-11-braatt-aalesunds-fk",
      "1960-10-09-molde-fk-aalesunds-fk", "1960-10-16-aalesunds-fk-hodd",
      "1959-06-14-kvik-trondheim-aalesunds-fk", "1959-09-06-hodd-aalesunds-fk", "1959-09-20-skarbovik-aalesunds-fk",
      "1960-06-03-herd-aalesunds-fk", "1960-08-12-herd-aalesunds-fk", "1960-08-21-aalesunds-fk-kfk",
      "1960-09-04-langevag-aalesunds-fk",
      "1959-04-05-spjelkavik-aalesunds-fk", "1959-04-09-skarbovik-aalesunds-fk", "1959-04-13-aalesunds-fk-aksla",
      "1959-04-16-aalesunds-fk-langevag", "1959-04-26-aalesunds-fk-hodd", "1959-05-18-aalesunds-fk-skarbovik",
      "1959-06-07-orsta-aalesunds-fk", "1959-07-03-aalesunds-fk-spjelkavik", "1959-07-15-aalesunds-fk-skarbovik",
      "1959-07-21-aalesunds-fk-herd",
      "1960-04-05-aalesunds-fk-herd", "1960-04-07-aalesunds-fk-valder", "1960-04-21-aalesunds-fk-langevag",
      "1960-04-27-aalesunds-fk-spjelkavik", "1960-06-12-velledalen-ringen-aalesunds-fk", "1960-06-25-aalesunds-fk-hodd",
      "1960-07-06-aalesunds-fk-langevag", "1960-07-09-aalesunds-fk-spjelkavik", "1960-07-10-aalesunds-fk-hodd",
      "1960-07-15-aalesunds-fk-rollon", "1960-07-20-aalesunds-fk-herd",
      "1960-04-03-langevag-aalesunds-fk", "1960-04-10-aalesunds-fk-aksla", "1960-04-24-aalesunds-fk-langevag",
      "1960-07-02-orsta-aalesunds-fk",
      "1962-04-29-aalesunds-fk-mjondalen",
    ]);
    // De fem seriekampene fra 1961 som Sunnmørsposten daterte, ble lest gjennom lesefila
    // sunnmorsposten-1961.yaml og har fått sin egen gjennomgang. De hører heller ikke til låsen.
    // Det samme gjelder de fem kampene fra 1955 i sunnmorsposten-1955.yaml. Tre av dem erstatter
    // OCR-kamper fra massebatchen som faksimilen viste var feil ført, og de tre er ute av låsen.
    // De to seriekampene fra høsten 1956 i sunnmorsposten-1956.yaml er lest på samme måte, og
    // de fem fra 1957 i sunnmorsposten-1957.yaml og de sju fra 1958 i sunnmorsposten-1958.yaml.
    // De fire NM-kampene fra 1930–1931 ble datert i en egen kildekoblingsbatch. De åtte kampene fra
    // 1962 i sunnmorsposten-1962.yaml var ikke i arkivet da batchen ble kjørt, og heller ikke de
    // fem som ble lest der etterpå: Sommercupen og privatkampen mot Herd i august. Det samme gjelder
    // de sju privat- og turneringskampene fra 1961 som ble lagt til sunnmorsposten-1961.yaml, og de
    // fire fra juni og juli 1961: VRF, Rollon, NM-kampen mot Langevåg og Tippecupen mot Brage. Så
    // kom privatkampene mot Aksla og Østsiden i oktober 1961, og NM-kampen mot VRF 22. mai 1961, som
    // arkivet hadde som seriekamp 30. april. Så de tre kampene i kretsens vårcup i april 1958, og de
    // tre i Herds sommercup i juli 1958, og tre privatkamper fra 1958 mot Molde, Måløy og Langevåg.
    const lestILesefil = new Set([
      "1930-08-10-kfk-aalesunds-fk", "1930-08-17-aalesunds-fk-skeid",
      "1931-08-09-aalesunds-fk-ny-solheim", "1931-08-16-gjovik-lyn-aalesunds-fk",
      "1961-04-28-aalesunds-fk-herd", "1961-05-07-kfk-aalesunds-fk", "1961-06-04-hodd-aalesunds-fk",
      "1961-08-20-aalesunds-fk-skarbovik", "1961-09-24-kfk-aalesunds-fk",
      "1955-05-15-rollon-aalesunds-fk", "1955-05-19-aalesunds-fk-fk-sykkylven", "1955-08-20-langevag-aalesunds-fk",
      "1955-08-28-hodd-aalesunds-fk", "1955-11-06-aalesunds-fk-aksla",
      "1956-08-03-aalesunds-fk-rollon", "1956-08-26-hodd-aalesunds-fk",
      "1957-05-19-aalesunds-fk-molde-fk", "1957-05-26-kfk-aalesunds-fk", "1957-06-02-aalesunds-fk-langevag",
      "1957-08-11-langevag-aalesunds-fk", "1957-09-08-aalesunds-fk-spjelkavik",
      "1958-05-15-hodd-aalesunds-fk", "1958-05-18-spjelkavik-aalesunds-fk", "1958-08-03-aalesunds-fk-hodd",
      "1958-08-17-kfk-aalesunds-fk", "1958-08-24-aalesunds-fk-langevag", "1958-08-31-aalesunds-fk-dahle",
      "1958-09-28-clausenengen-aalesunds-fk", "1958-04-15-aalesunds-fk-aksla", "1958-04-17-aalesunds-fk-rollon",
      "1958-04-19-aalesunds-fk-skarbovik", "1958-07-04-aalesunds-fk-herd", "1958-07-10-aalesunds-fk-aksla",
      "1958-07-15-aalesunds-fk-langevag", "1958-04-27-molde-fk-aalesunds-fk", "1958-06-14-maloy-il-aalesunds-fk",
      "1958-10-19-aalesunds-fk-langevag",
      // Cupkampene og privatkampen fra 1957 og NM-kampen mot Molde 1958 er lest i lesefilene.
      "1957-04-11-aalesunds-fk-spjelkavik", "1957-04-13-aalesunds-fk-rollon", "1957-06-09-aalesunds-fk-eid-il",
      "1957-06-14-aalesunds-fk-aksla", "1957-07-16-aalesunds-fk-herd", "1958-06-22-aalesunds-fk-molde-fk",
      // Det samme gjelder åtte kamper fra 1955 og privatkampen mot Aksla i april 1957.
      "1955-04-17-aalesunds-fk-aksla", "1955-04-30-skarbovik-aalesunds-fk", "1955-06-18-aalesunds-fk-langevag",
      "1955-07-12-aalesunds-fk-snogg", "1955-07-19-arstad-il-aalesunds-fk", "1955-07-21-voss-aalesunds-fk",
      "1955-07-29-aalesunds-fk-herd", "1955-08-02-aalesunds-fk-rollon", "1957-04-07-aalesunds-fk-aksla",
      // Og åtte kamper fra 1956: privatkampene våren og sommeren, semifinalen i Sykkylven og to utenlandske besøk.
      "1956-04-20-aalesunds-fk-aksla", "1956-04-26-spjelkavik-aalesunds-fk", "1956-06-05-aalesunds-fk-spjelkavik",
      "1956-06-18-aalesunds-fk-rollon", "1956-06-25-aalesunds-fk-aksla", "1956-06-30-fk-sykkylven-aalesunds-fk",
      "1956-07-08-aalesunds-fk-wiener-sportclub", "1956-07-10-aalesunds-fk-frederikshavn",
      // Og privatkampen borte mot Stranda 30. juni 1957.
      "1957-06-30-stranda-aalesunds-fk",
      // Og privatkampene mot Aksla 25. juni 1959 og 5. mai 1960.
      "1959-06-25-aalesunds-fk-aksla", "1960-05-05-aalesunds-fk-aksla",
      "1962-03-31-brattvag-aalesunds-fk", "1962-04-07-spjelkavik-aalesunds-fk", "1962-04-13-aalesunds-fk-rollon",
      "1962-04-17-aalesunds-fk-aksla", "1962-04-25-aalesunds-fk-herd", "1962-06-08-aalesunds-fk-maloy-il",
      "1962-06-24-freidig-aalesunds-fk", "1962-08-06-aalesunds-fk-kfum-randers",
      "1962-07-04-aalesunds-fk-guard", "1962-07-23-aalesunds-fk-langevag", "1962-07-30-aalesunds-fk-langevag",
      "1962-08-01-aalesunds-fk-spjelkavik", "1962-08-28-aalesunds-fk-herd",
      "1961-04-16-aalesunds-fk-molde-fk", "1961-04-18-aalesunds-fk-rollon", "1961-04-23-molde-fk-aalesunds-fk",
      "1961-07-10-aalesunds-fk-aksla", "1961-07-16-valder-aalesunds-fk", "1961-07-16-langevag-aalesunds-fk",
      "1961-07-21-aalesunds-fk-herd",
      "1961-06-08-velledalen-ringen-aalesunds-fk", "1961-06-13-aalesunds-fk-rollon", "1961-06-25-aalesunds-fk-langevag",
      "1961-07-02-aalesunds-fk-brage", "1961-10-07-aalesunds-fk-aksla", "1961-10-22-aalesunds-fk-ostsiden-il",
      "1961-05-22-velledalen-ringen-aalesunds-fk",
      // Og NM-kampen mot Rollon 23. mai 1958 og privatkampen borte mot Eid 18. juni 1961, som
      // medlemsbladene førte med ulike resultater til en lokalavis avgjorde.
      "1958-05-23-aalesunds-fk-rollon", "1961-06-18-eid-il-aalesunds-fk",
      // Og Sommercupens 1. runde mot Langevåg 3. juli 1956, der 1965-bladet har 1–5.
      "1956-07-03-aalesunds-fk-langevag",
      // Og treningskampen mot Rollon 13. april 1956, der 1965-bladet har 1–3, og seriekampen
      // borte mot Volda 7. september 1958, der Sunnmøre Arbeideravis ga dagen.
      "1956-04-13-aalesunds-fk-rollon", "1958-09-07-volda-aalesunds-fk",
      // Og finalen i Sykkylvens jubileumsturnering 1. juli 1956, der Sykkylvsbladet ga dagen.
      "1956-07-01-aalesunds-fk-langevag",
      // Og de to kampene i Voldas jubileumsturnering 28.–29. juli 1956 og Sunnmørscupkampen mot
      // Valder 23. april 1961, der 1965-bladet fører motstanderen som Vigra.
      "1956-07-28-aalesunds-fk-hodd", "1956-07-29-volda-aalesunds-fk", "1961-04-23-valder-aalesunds-fk",
      // Og NM-kampen borte mot Hødd 10. juni 1956, der Vikebladet ga dagen og avgjorde resultatet.
      "1956-06-10-hodd-aalesunds-fk",
      // Og privatkampene mot Spjelkavik 7. juni og Skarbøvik 26. juni 1958, som 1965-bladet fører
      // uten dato.
      "1958-06-07-aalesunds-fk-spjelkavik", "1958-06-26-skarbovik-aalesunds-fk",
      // Og sesongpremieren mot Molde 13. april 1958, som bare avisene fører.
      "1958-04-13-aalesunds-fk-molde-fk",
      // Og privatkampen mot Spjelkavik 1. august 1957, som medlemsbladene fører uten dato.
      "1957-08-01-aalesunds-fk-spjelkavik",
      // Og privatkampen mot Rollon 26. juni 1957, som 1957-bladet fører uten dato.
      "1957-06-26-aalesunds-fk-rollon",
      // Og privatkampen mot Aksla 23. mai 1957, og vårcupkampen mot Guard 9. april 1957.
      "1957-05-23-aalesunds-fk-aksla",
      "1957-04-09-aalesunds-fk-guard",
      // Og privatkampen i Volda 27. juli 1958, som 1965-bladet fører uten dato.
      "1958-07-27-volda-aalesunds-fk",
      // Og privatkampen på Høddvoll 10. juli 1955, som 1965-bladet fører uten dato. Den erstatter
      // OCR-kampen ÅFK–Hødd 3–1 11. juli fra massebatchen, som var juniorkampen og er slettet.
      "1955-07-10-hodd-aalesunds-fk",
      // Og seriekampene mot Skarbøvik 19. mai og Framtid 2. oktober 1960, der 1965-bladet fører
      // motstanderen som Spjelkavik og resultatet som 5–0, og Sunnmøre Arbeideravis avgjorde.
      "1960-05-19-aalesunds-fk-skarbovik", "1960-10-02-aalesunds-fk-framtid",
    ]);
    const inRange = status.entries.filter((entry) => entry.season >= 1915 && entry.season <= 1962);
    expect(inRange.filter((entry) => datertSenere.has(entry.matchId)).map((entry) => entry.reviewStatus))
      .toEqual(Array(46).fill("pending"));
    expect(inRange.filter((entry) => lestILesefil.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(lestILesefil.size).fill("complete"));
    // Sunnmørsposten 1948–1954, lest med innlogget tilgang, ga 30 av kampene som Tidens Krav
    // daterte, en gjennomgang, og alle 30 ble komplette. De andre står fortsatt i kø.
    const ledgerRaw = await readFile(join(repoRoot(), "data", "discovery", "facsimile-readings", "sunnmorsposten-1948-1954.yaml"), "utf8");
    const lest1948Til1954 = new Set((parseYaml(ledgerRaw) as { readings: Array<{ matchId: string }> }).readings
      .map((reading) => reading.matchId));
    const tidensKrav = inRange.filter((entry) => tidensKravSesongForSesong.has(entry.matchId));
    expect(tidensKrav.filter((entry) => !lest1948Til1954.has(entry.matchId)).map((entry) => entry.reviewStatus))
      .toEqual(Array(39).fill("pending"));
    expect(tidensKrav.filter((entry) => lest1948Til1954.has(entry.matchId))
      .map((entry) => `${entry.reviewStatus}/${entry.enrichmentStatus}`))
      .toEqual(Array(30).fill("ocr_correlated/complete"));
    expect(inRange.filter((entry) => datert1952Til1966.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(16).fill("complete"));
    expect(inRange.filter((entry) => datert1948Til1951.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(Array(datert1948Til1951.size).fill("complete"));
    // ÅFK–Rollon 27.4.1957 er datert fra Sunnmøre Arbeideravis fordi Sunnmørsposten bare hadde
    // annonsen og ikke noe referat. ÅFK–Guard 4.7.1957 har referat i Sunnmørsposten, men med 11–0,
    // mens arkivet følger Sunnmøre Arbeideravis og bladene med 11–1. Uten en SMP-gjennomgang står
    // begge som rest, og de hører ikke til låsen.
    const utenSmp = new Set(["1957-04-27-aalesunds-fk-rollon", "1957-07-04-aalesunds-fk-guard"]);
    expect(inRange.filter((entry) => utenSmp.has(entry.matchId)).map((entry) => entry.enrichmentStatus))
      .toEqual(["residual", "residual"]);
    const scaled = inRange.filter((entry) =>
      !datertSenere.has(entry.matchId) && !lestILesefil.has(entry.matchId) && !tidensKravSesongForSesong.has(entry.matchId)
      && !datert1952Til1966.has(entry.matchId) && !datert1948Til1951.has(entry.matchId) && !utenSmp.has(entry.matchId));
    const reviewRaw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-reviews.yaml"), "utf8");
    const allReviews = (parseYaml(reviewRaw) as { entries: Array<{
      matchId: string;
      canonicalLinked: boolean;
      fieldsAdded: string[];
      reviewMethod?: string;
      evidenceIssues?: Array<{ page?: string; url?: string }>;
      page?: string;
      url?: string;
    }> }).entries;
    const reviews = allReviews
      .filter((entry) => Number(entry.matchId.slice(0, 4)) >= 1915 && Number(entry.matchId.slice(0, 4)) <= 1962)
      .filter((entry) => !lestILesefil.has(entry.matchId) && !datert1952Til1966.has(entry.matchId)
        && !datert1948Til1951.has(entry.matchId) && !utenSmp.has(entry.matchId));

    // VRF–AaFK 1–2 sto i batchen som seriekamp 30.4.1961. Den er flyttet til NM 1. runde 22. mai
    // og lest i lesefila, så batchen har én kamp mindre for 1952–1962. ÅFK–Hødd 3–1 11.7.1955 var
    // juniorkampen og er slettet, så batchen har én til mindre. Kampen hadde referat og var komplett.
    expect([[1915, 1924], [1925, 1934], [1935, 1944], [1945, 1951], [1952, 1962]].map(([from, to]) =>
      scaled.filter((entry) => entry.season >= from! && entry.season <= to!).length)).toEqual([20, 22, 12, 62, 68]);
    expect([1916, 1931, 1939, 1941, 1942, 1943, 1944].map((year) => scaled.filter((entry) => entry.season === year).length)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(scaled).toHaveLength(184);
    // Lesingen av Søndmørsposten 1917–1926 og Sunnmørsposten 1927–1935 lenket referater til
    // 15 kamper i batchen som ikke hadde en samtidig Smp-omtale fra før. Kampene blir i
    // batchen, men nå med omtalen. Sunnmørsposten 1936–1947, lest med innlogget tilgang, ga én
    // kamp til omtalen og koblet to gjennomganger til kampfilene. Lesingen ga tre kamper til
    // referat, fjernet én konfliktkandidat og flyttet fire kamper fra rest til komplett.
    // Sunnmørsposten 1948–1954 ga fire kamper til omtalen og koblet 36 gjennomganger til
    // kampfilene. Seks kamper uten OCR-kandidat og den ene konfliktkandidaten fikk referat, og
    // åtte kamper gikk fra rest til komplett.
    expect(scaled.filter((entry) => entry.hasSmpMention)).toHaveLength(165);
    expect(reviews.filter((entry) => entry.canonicalLinked)).toHaveLength(167);
    expect(scaled.filter((entry) => entry.reviewStatus === "ocr_correlated")).toHaveLength(126);
    expect(scaled.filter((entry) => entry.conflictCandidate)).toHaveLength(7);
    // Den flyttede VRF-kampen fra 30.4.1961 hadde ingen OCR-kandidat og sto som rest.
    expect(scaled.filter((entry) => entry.reviewStatus === "no_ocr_candidate")).toHaveLength(47);
    expect(scaled.filter((entry) => entry.reviewStatus === "not_digitized")).toHaveLength(2);
    expect(scaled.filter((entry) => entry.hasMatchReport)).toHaveLength(126);
    expect(scaled.filter((entry) => entry.hasPostMatchEvidence)).toHaveLength(126);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "complete")).toHaveLength(119);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "residual")).toHaveLength(65);
    expect(scaled.filter((entry) => entry.conflictCandidate && entry.enrichmentStatus !== "residual")).toHaveLength(0);
    // Bare faksimilegjennomganger legger til felt: OCR-batchen skal aldri gjøre det. De 26 lesingene
    // av Sunnmørsposten 1936–1947 kom i tillegg til den ene som var her fra før, og de 63 av
    // Sunnmørsposten 1948–1954 etter dem.
    expect(reviews.filter((entry) => entry.reviewMethod !== "facsimile" && entry.fieldsAdded.length > 0)).toHaveLength(0);
    expect(reviews.filter((entry) => entry.fieldsAdded.length > 0)).toHaveLength(90);
    expect(scaled.find((entry) => entry.matchId === "1962-09-05-aalesunds-fk-sk-brann")).toMatchObject({
      reviewStatus: "ocr_correlated",
      conflictCandidate: false,
      hasMatchReport: false,
    });

    const oldTitle = await readFile(join(repoRoot(), "data", "sources", "sunnmorsposten-19260906-88cb85c15a5067aee5fd3c089913cd98.yaml"), "utf8");
    const newTitle = await readFile(join(repoRoot(), "data", "sources", "sunnmorsposten-19280827-f4997dd07e6d1b8196898be8b6c96fa1.yaml"), "utf8");
    expect(oldTitle).toContain("title: Søndmørsposten 1926-09-06");
    expect(newTitle).toContain("title: Sunnmørsposten 1928-08-27");

    const pageLinks = allReviews.flatMap((entry) => [
      ...(entry.evidenceIssues ?? []),
      { page: entry.page, url: entry.url },
    ]).filter((issue): issue is { page: string; url: string } => Boolean(issue.page && issue.url));
    expect(pageLinks).not.toHaveLength(0);
    expect(pageLinks.filter((issue) =>
      Number(new URL(issue.url).searchParams.get("page")) !== Number(issue.page) - 1,
    )).toEqual([]);
  });

  it("låser produksjonsbatchen 1980–1999 og bevarer konfliktsemantikken", async () => {
    const raw = await readFile(join(repoRoot(), "data", "discovery", "newspaper-enrichment-status.yaml"), "utf8");
    const status = parseYaml(raw) as NewspaperEnrichmentStatus;
    const alle = status.entries.filter((entry) => entry.season >= 1980 && entry.season <= 1999);
    // De fem seriekampene fra 1980 og 1981 som Tidens Krav daterte, står i kø og hører
    // ikke til låsen.
    expect(alle.filter((entry) => tidensKravSesongForSesong.has(entry.matchId)).map((entry) => entry.reviewStatus))
      .toEqual(Array(5).fill("pending"));
    expect(alle.filter((entry) => opprettetFraSunnmorsposten.has(entry.matchId))
      .map((entry) => `${entry.reviewStatus}/${entry.enrichmentStatus}`))
      .toEqual(Array(opprettetFraSunnmorsposten.size).fill("ocr_correlated/complete"));
    const inRange = alle.filter((entry) => !tidensKravSesongForSesong.has(entry.matchId)
      && !opprettetFraSunnmorsposten.has(entry.matchId));
    // Batchen er de 378 kampene som fantes da den ble kjørt. De 22 seriekampene
    // fra 1994 kom inn fra RSSSF etterpå og hører ikke til låsen. De er lest i
    // faksimilen av Sunnmørsposten og låses for seg her.
    // Tallene under har flyttet seg der faksimilen er lest etterpå: 23 kamper fra
    // 1982 og 24 fra 1983 fikk referat og gjennomgang fra Sunnmørsposten, og de fire
    // NM-kampene fra 1984, alle 22 kampene fra 1985, alle 22 fra 1986, alle 22 fra 1987,
    // de to NM-kampene fra 1988, alle 22 fra 1989, 25 av 26 fra 1990, 24 av 25 fra 1991, alle
    // 24 fra 1992, alle 25 fra 1993, alle 24 fra 1994, alle 25 fra 1995, alle 23 fra 1996 og
    // alle 27 fra 1997, alle 29 fra 1998 og alle 25 fra 1999 fikk gjennomgang.
    const seriekamper1994 = inRange.filter((entry) => entry.season === 1994 && entry.competition === "andredivisjon");
    expect(seriekamper1994).toHaveLength(22);
    expect(seriekamper1994.filter((entry) => entry.facsimileReviewed && entry.enrichmentStatus === "complete")).toHaveLength(22);
    const batch = inRange.filter((entry) => !seriekamper1994.includes(entry));
    const scaled = batch.filter((entry) => entry.reviewStatus !== "pending");
    expect(batch.filter((entry) => entry.reviewStatus === "pending")).toEqual([]);

    expect(scaled).toHaveLength(378);
    expect(scaled.filter((entry) => entry.hasSmpMention)).toHaveLength(376);
    expect(scaled.filter((entry) => entry.reviewStatus === "ocr_correlated")).toHaveLength(375);
    expect(scaled.filter((entry) => entry.conflictCandidate)).toHaveLength(1);
    expect(scaled.filter((entry) => entry.reviewStatus === "no_ocr_candidate")).toHaveLength(2);
    expect(scaled.filter((entry) => entry.hasMatchReport)).toHaveLength(374);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "complete")).toHaveLength(373);
    expect(scaled.filter((entry) => entry.enrichmentStatus === "residual")).toHaveLength(5);
    expect(scaled.filter((entry) => entry.conflictCandidate && entry.enrichmentStatus !== "residual")).toHaveLength(0);
    expect(scaled.filter((entry) => entry.facsimileReviewed)).toHaveLength(370);
  });
});
