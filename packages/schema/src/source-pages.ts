import { z } from "zod";
import { isoDate, slug } from "./primitives.js";

/**
 * Hva som står på en side i en publikasjon.
 *
 * Verdiene er grove med vilje: de skal svare på «hvor i boka finner jeg
 * stallen for 1979», ikke beskrive sida fullt ut. En side kan ha flere.
 */
export const sourcePageKind = z.enum([
  "cover",
  "contents",
  "chapter_text",
  "match_report",
  "match_list",
  "standings",
  "statistics",
  "squad_list",
  "team_photo",
  "annual_report",
  "board_list",
  "staff_list",
  "honours",
  "records",
  "anniversary",
  "obituary",
  "interview",
  "transfers",
  "finance",
  "youth",
  "fixture_list",
  "index",
  "bibliography",
  "advertisement",
  "illustration",
  "other",
]);
export type SourcePageKind = z.infer<typeof sourcePageKind>;

/** Det sida ble lest for. «index» er kartleggingen selv: hva står her. */
export const sourceReadingPurpose = z.enum([
  "index",
  "matches",
  "people",
  "roles",
  "events",
  "records",
  "squads",
  "finance",
]);
export type SourceReadingPurpose = z.infer<typeof sourceReadingPurpose>;

/**
 * Hvordan sida ble lest.
 *
 * `machine_ocr` er OCR-teksten lest maskinelt. Den er god nok til å si hva sida
 * handler om, men ikke til å føre tall og navn uten kontroll: et blad fra 1979
 * kan ha OCR med 70 prosent treffsikkerhet. `visual` er sida lest i faksimile
 * av et menneske eller kontrollert mot faksimile.
 */
export const sourceReadingMethod = z.enum(["machine_ocr", "visual"]);
export type SourceReadingMethod = z.infer<typeof sourceReadingMethod>;

/**
 * Hva lesingen endte med.
 *
 * - `indexed`: sida er beskrevet, ingenting er hentet ut ennå.
 * - `extracted`: det sida har for formålet, er ført inn i arkivet.
 * - `nothing_new`: sida har ingenting arkivet ikke alt har for formålet.
 * - `needs_visual`: OCR-en er for dårlig, eller sida har tall som må leses i faksimile.
 */
export const sourceReadingOutcome = z.enum(["indexed", "extracted", "nothing_new", "needs_visual"]);
export type SourceReadingOutcome = z.infer<typeof sourceReadingOutcome>;

export const sourcePageReading = z
  .object({
    purposes: z.array(sourceReadingPurpose).min(1),
    method: sourceReadingMethod,
    /** Hvem som leste: «claude» for maskinell lesing, ellers et navn. */
    by: z.string().min(1),
    date: isoDate,
    outcome: sourceReadingOutcome,
    note: z.string().min(1).optional(),
  })
  .strict();
export type SourcePageReading = z.infer<typeof sourcePageReading>;

export const sourcePage = z
  .object({
    /** Skann-nummeret hos Nasjonalbiblioteket, som `page` ellers i arkivet. */
    page: z.string().regex(/^\d+$/, "skann-nummer med bare sifre"),
    /** Sidetallet trykt på sida, når det avviker fra skann-nummeret. */
    printedPage: z.string().min(1).optional(),
    kinds: z.array(sourcePageKind).min(1),
    /** Overskriften slik den står, når sida har en. */
    heading: z.string().min(1).optional(),
    /** Årene sida handler om. Ikke året den ble trykt. */
    years: z
      .object({ from: z.number().int().min(1900).max(2100), to: z.number().int().min(1900).max(2100) })
      .strict()
      .refine((value) => value.from <= value.to, { message: "years.from er etter years.to" })
      .optional(),
    /**
     * Hva sida inneholder, med egne ord og kort. Ikke avskrift: løpende tekst
     * fra publikasjonene lagres ikke, av samme grunn som i uttrekkslaget.
     */
    summary: z.string().min(1).max(400),
    readings: z.array(sourcePageReading).min(1),
  })
  .strict();
export type SourcePage = z.infer<typeof sourcePage>;

/**
 * Sideregisteret for én publikasjon: hva som står hvor, og hva det er lest for.
 *
 * ## Hvorfor
 *
 * En kilde var til nå en katalogpost, og hver opplysning pekte til en side. Det
 * sa hvilke sider som var brukt, men ikke hvilke som var lest uten funn, hva de
 * ulest sidene inneholder, eller hva en side ble lest etter. En bok som er lest
 * for kamper, er ikke lest for personer. Registeret gjør det mulig å si «lest
 * ut» om en kilde, og at neste lesing starter der forrige sluttet.
 *
 * Registeret trenger ikke dekke alle sider. En side som mangler, er ikke
 * kartlagt.
 */
export const sourcePageMap = z
  .object({
    sourceId: slug,
    pages: z.array(sourcePage).min(1),
  })
  .strict();
export type SourcePageMap = z.infer<typeof sourcePageMap>;
