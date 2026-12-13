import { z } from "zod";
import { historicalDate, playingPosition } from "./person.js";
import { seasonYear, slug, sourceRef } from "./primitives.js";

/**
 * En spiller slik en stalliste fører ham. `name` er kildens skrivemåte og står
 * alltid; `personId` settes når spilleren er identifisert mot personregisteret.
 */
export const declaredSquadPlayer = z
  .object({
    name: z.string().min(1),
    personId: slug.optional(),
    number: z.number().int().nonnegative().optional(),
    position: playingPosition.optional(),
    note: z.string().optional(),
  })
  .strict();

/**
 * En stall slik en publikasjon oppgir den: «AaFKs spillerstall pr. 1. april 2006»
 * i NFFs adressebok, eller «Stallen 1978» i medlemsbladet. Det er en samtidig
 * liste, ikke en utledning av kampene. Et navn på lista er ikke bevis for at
 * spilleren spilte.
 */
export const declaredSquad = z
  .object({
    /** Filnavnet uten .yaml, og må begynne med sesongen: `2006-nff-adressebok-2006`. */
    id: slug,
    season: seasonYear,
    /** Datoen lista gjelder, når kilden oppgir den. */
    date: historicalDate.optional(),
    title: z.string().min(1).optional(),
    sources: z.array(sourceRef).min(1),
    players: z.array(declaredSquadPlayer).min(1),
    note: z.string().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.id.startsWith(`${value.season}-`)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["id"], message: `id må begynne med sesongen «${value.season}-»` });
    }
  });

export type DeclaredSquad = z.infer<typeof declaredSquad>;
export type DeclaredSquadPlayer = z.infer<typeof declaredSquadPlayer>;
