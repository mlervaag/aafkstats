import { z } from "zod";
import { isoDate } from "../primitives.js";
import { side } from "../match.js";

/**
 * Lesinger gjort i faksimilen hos Nasjonalbiblioteket, av en assistent eller et
 * menneske. `reader` sier hvem.
 *
 * Fra desember 2026 gir NBs API ikke lenger teksten rundt et søketreff, og de
 * lukkede avisene kan bare leses i faksimile med innlogget forsknings- og
 * dokumentasjonstilgang. Det som leses der, føres her først: én lesing per kamp,
 * med utgave og side, og med alt faktaboksen sa — også det kampfila ikke kan
 * ta imot, som kort uten minutt og dommerens klubb.
 *
 * Fila er fakta, aldri avistekst. Den skal kunne etterprøves av hvem som helst
 * med samme tilgang: utgave, side og hva som sto der.
 *
 * Kampfilene fylles fra fila med `ingest:nb-facsimile-ledger`, etter samme regel
 * som alle andre berikelser: bare tomme felt fylles, og uenighet meldes.
 */

const printedScore = z.object({ home: z.number().int().min(0), away: z.number().int().min(0) }).strict();

const readingEvent = z
  .object({
    /**
     * Mangler når avisa ikke oppga minuttet. Da blir hendelsen stående her og ikke i
     * kampfila. Mangler minuttet på et mål, føres ingen hendelser for kampen: en
     * målliste med hull er verre enn ingen.
     */
    minute: z.number().int().min(0).max(130).optional(),
    stoppage: z.number().int().min(1).max(30).optional(),
    /** Minuttet slik avisa trykte det, når det er skrevet om: «91» blir 90+1. */
    printedMinute: z.string().min(1).optional(),
    type: z.enum(["goal", "own_goal", "penalty_goal", "missed_penalty", "yellow_card", "second_yellow_card", "red_card"]),
    /** For selvmål: laget som fikk målet, som ellers i arkivet. */
    team: side,
    player: z.string().min(1).optional(),
  })
  .strict();

/**
 * Laguttaket slik faktaboksen fører det: de elleve som startet, og innbytterne
 * med minuttet og hvem de erstattet når avisa sier det. Karakterene avisa gir
 * spillerne er en vurdering og ikke et faktum, og føres ikke.
 */
const readingLineup = z
  .object({
    team: side,
    formation: z.string().regex(/^\d(-\d){2,4}$/, "må være på formen 4-4-2").optional(),
    starters: z.array(z.string().min(1)),
    substitutes: z
      .array(
        z
          .object({
            player: z.string().min(1),
            minute: z.number().int().min(0).max(130).optional(),
            replaced: z.string().min(1).optional(),
          })
          .strict(),
      )
      .default([]),
  })
  .strict();

const facsimileReading = z
  .object({
    matchId: z.string().min(1),
    issueId: z.string().regex(/^[0-9a-f]{32}$/, "må være NBs dokument-ID"),
    urn: z.string().startsWith("URN:NBN:"),
    issued: isoDate,
    /** Sidetallet i utgaven, regnet fra 1 slik NB teller. Lenken bruker side - 1. */
    page: z.number().int().min(1),
    genre: z.enum(["match_report", "result_note"]).default("match_report"),
    printed: printedScore,
    halfTime: printedScore.optional(),
    venue: z.string().min(1).optional(),
    attendance: z.number().int().min(0).optional(),
    /** «Ca. 500» føres ikke som tilskuertall, men tas vare på her. */
    attendanceApprox: z.number().int().min(0).optional(),
    referee: z.string().min(1).optional(),
    refereeClub: z.string().min(1).optional(),
    events: z.array(readingEvent).default([]),
    lineups: z.array(readingLineup).default([]),
    /**
     * Grunnen til at mål og kort står i lesingen, men ikke føres i kampfila.
     * Brukes når faktaboksen er lest, men en annen lesing av samme side ikke
     * bekrefter målscorerne. Pause, tilskuere, dommer og laguttak føres likevel.
     */
    eventsWithheld: z.string().min(1).max(300).optional(),
    note: z.string().min(1).max(300).optional(),
  })
  .strict();

export const facsimileReadings = z
  .object({
    contract: z.literal("nb-facsimile-readings@1"),
    newspaper: z.string().min(1),
    providerId: z.literal("nasjonalbiblioteket"),
    readAt: isoDate,
    /**
     * Hvem som leste: en språkmodell (`assistant`) eller et menneske (`human`).
     *
     * En lesing gjort én gang av en assistent er ikke en kontrollert lesing, og
     * skal ikke se ut som en. Mangler feltet, regnes lesingen som gjort av en
     * assistent: det er det forsiktige valget.
     */
    reader: z.enum(["assistant", "human"]).optional(),
    /** Et menneske har sett faksimilen og bekreftet lesingene i fila. */
    checkedByHuman: z.boolean().default(false),
    access: z.string().min(1),
    /**
     * Avisa er åpen for alle hos NB, og lesingen krevde ikke innlogget tilgang.
     * Styrer bare hvordan kilden omtales i kampfila og gjennomgangsloggen.
     */
    openAccess: z.boolean().default(false),
    /**
     * Fører gjennomgangen i `newspaper-enrichment-reviews.yaml`. Loggen har én
     * oppføring per kamp og følger avisløypa for Sunnmørsposten. En lesing fra
     * motstanderens avis ville byttet ut den oppføringen, så slike lesefiler
     * setter `false`. Kampfila og lesefila bærer da provenansen alene.
     */
    reviewLog: z.boolean().default(true),
    /**
     * Navn skrevet ulikt for samme spiller, og formen arkivet bruker. Avgjort
     * av den som leste, ikke av maskinen, og derfor ført her der det kan sees.
     */
    names: z.record(z.string(), z.string()).default({}),
    readings: z.array(facsimileReading).min(1),
  })
  .strict()
  .superRefine((ledger, ctx) => {
    const seen = new Set<string>();
    ledger.readings.forEach((reading, index) => {
      if (seen.has(reading.matchId)) {
        ctx.addIssue({ code: "custom", path: ["readings", index, "matchId"], message: `${reading.matchId} er lest to ganger` });
      }
      seen.add(reading.matchId);
    });
  });

export type FacsimileReadingLedger = z.infer<typeof facsimileReadings>;
export type FacsimileLedgerReading = FacsimileReadingLedger["readings"][number];
