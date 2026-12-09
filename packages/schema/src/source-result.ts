import { z } from "zod";
import type { Match } from "./match.js";
import { isoDate, seasonYear, slug } from "./primitives.js";

/** Et kompakt, menneskelesbart resultat i én årsgruppe. */
/**
 * En retting av det påstanden sa.
 *
 * Når en rad er ført inn med feil resultat, rettes den på stedet og beholder
 * nummer og ID. Avisløypa kan ha lett etter det gamle resultatet, så det må
 * stå igjen: ellers ser en gammel hypotese om «1–0» ut som en hypotese om
 * raden slik den står nå.
 */
const sourceResultCorrection = z
  .object({
    correctedAt: isoDate,
    /** Målene slik påstanden førte dem før rettingen, som [AaFK, motstander]. */
    previousScore: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
    reason: z.string().min(1).max(500),
  })
  .strict();

const sourceResultEntry = z
  .object({
    claimId: z.string().regex(/^srcclaim-[a-f0-9]{32}$/),
    no: z.number().int().min(1),
    date: isoDate.optional(),
    opponent: z.string().min(1).nullable().default(null),
    /** Målene står alltid som [AaFK, motstander], uavhengig av hjemme/borte. */
    score: z.tuple([z.number().int().min(0), z.number().int().min(0)]).nullable().default(null),
    page: z.number().int().min(1).optional(),
    competitionId: slug.nullable().default(null),
    status: z.enum(["played", "walkover"]).default("played"),
    replay: z.boolean().default(false),
    extraTime: z.boolean().default(false),
    round: z.number().int().min(1).nullable().default(null),
    opponentClubId: slug.nullable().default(null),
    resultGroupId: slug.optional(),
    matchId: slug.nullable().default(null),
    note: z.string().min(1).optional(),
    corrections: z.array(sourceResultCorrection).min(1).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    for (const [index, correction] of (value.corrections ?? []).entries()) {
      if (value.score && correction.previousScore[0] === value.score[0] && correction.previousScore[1] === value.score[1]) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["corrections", index, "previousScore"], message: "rettingen fører samme resultat som påstanden har nå" });
      }
    }
    if (value.status === "played" && value.score === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["score"], message: "en spilt kamp må ha resultat" });
    }
    if (value.status === "walkover" && value.score !== null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["score"], message: "walkover lagres uten oppdiktet resultat" });
    }
  });

/**
 * En påstand som er trukket fordi den ikke står i kilden.
 *
 * Beslutningsloggene under `data/discovery/` peker på påstander med sesong og
 * løpenummer. Slettes en påstand og nummeret gis til en ny, peker en gammel
 * beslutning på noe annet enn den ble tatt om. Derfor blir den trukne
 * påstanden stående her med nummeret sitt og det den hevdet, og nummeret
 * brukes aldri igjen. Den regnes ikke med blant kildens resultater.
 */
const withdrawnSourceResultEntry = z
  .object({
    claimId: z.string().regex(/^srcclaim-[a-f0-9]{32}$/),
    no: z.number().int().min(1),
    opponent: z.string().min(1).nullable().default(null),
    /** Målene slik påstanden førte dem, som [AaFK, motstander]. */
    score: z.tuple([z.number().int().min(0), z.number().int().min(0)]).nullable().default(null),
    /** Siden påstanden viste til. */
    page: z.number().int().min(1).optional(),
    withdrawnAt: isoDate,
    reason: z.string().min(1).max(500),
  })
  .strict();

const sourceResultSeason = z
  .object({
    year: seasonYear,
    page: z.number().int().min(1),
    results: z.array(sourceResultEntry).min(1),
    withdrawn: z.array(withdrawnSourceResultEntry).min(1).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const withdrawn = value.withdrawn ?? [];
    const retired = new Set<number>();
    for (const [index, entry] of withdrawn.entries()) {
      if (retired.has(entry.no)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["withdrawn", index, "no"], message: `nummer ${entry.no} er trukket to ganger` });
      retired.add(entry.no);
    }
    // Resultatene teller fortløpende og hopper over numrene som er trukket.
    let expected = 1;
    for (const [index, result] of value.results.entries()) {
      while (retired.has(expected)) expected += 1;
      if (result.no !== expected) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["results", index, "no"],
          message: retired.has(result.no) ? `nummer ${result.no} er trukket og kan ikke brukes igjen` : `forventet ${expected}, fant ${result.no}`,
        });
      }
      expected += 1;
    }
    // Et trukket nummer må ha vært i bruk: det kan ikke ligge utenfor rekka.
    const total = value.results.length + withdrawn.length;
    for (const [index, entry] of withdrawn.entries()) {
      if (entry.no > total) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["withdrawn", index, "no"], message: `nummer ${entry.no} ligger utenfor rekka på ${total}` });
    }
  });

export const sourceResultCollection = z
  .object({ sourceId: slug, scorePerspective: z.literal("aafk"), seasons: z.array(sourceResultSeason).min(1) })
  .strict()
  .superRefine((value, ctx) => {
    const years = new Set<number>();
    const claimIds = new Set<string>();
    for (const [index, season] of value.seasons.entries()) {
      if (years.has(season.year)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["seasons", index, "year"], message: `duplikat år ${season.year}` });
      years.add(season.year);
      for (const [rIdx, result] of season.results.entries()) {
        if (claimIds.has(result.claimId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["seasons", index, "results", rIdx, "claimId"],
            message: `duplikat claimId «${result.claimId}» innen kilde`,
          });
        }
        claimIds.add(result.claimId);
      }
      for (const [wIdx, entry] of (season.withdrawn ?? []).entries()) {
        if (claimIds.has(entry.claimId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["seasons", index, "withdrawn", wIdx, "claimId"],
            message: `duplikat claimId «${entry.claimId}» innen kilde`,
          });
        }
        claimIds.add(entry.claimId);
      }
    }
  });

export type SourceResultCollection = z.infer<typeof sourceResultCollection>;

export interface SourceResult {
  id: string; claimId: string; sourceId: string; season: number; order: number; page: number;
  date?: string;
  opponent: string | null; opponentClubId: string | null;
  aafkGoals: number | null; opponentGoals: number | null;
  competitionId: string | null; status: "played" | "walkover";
  replay: boolean; extraTime: boolean; round: number | null;
  resultGroupId?: string;
  matchId: string | null; note?: string;
  /** Det påstanden sa før den ble rettet, nyeste sist. */
  corrections?: { correctedAt: string; aafkGoals: number; opponentGoals: number; reason: string }[];
}

/** Flat form for database og visning. ID-en er stabil innen kilde og sesong, mens claimId er globalt stabil identitet. */
export function flattenSourceResults(collection: SourceResultCollection): SourceResult[] {
  let order = 0;
  return collection.seasons.flatMap((season) => season.results.map((result) => {
    order += 1;
    return {
      id: `${season.year}-${String(result.no).padStart(3, "0")}`,
      claimId: result.claimId,
      sourceId: collection.sourceId, season: season.year, order,
      page: result.page ?? season.page,
      ...(result.date === undefined ? {} : { date: result.date }),
      opponent: result.opponent,
      opponentClubId: result.opponentClubId,
      aafkGoals: result.score?.[0] ?? null, opponentGoals: result.score?.[1] ?? null,
      competitionId: result.competitionId, status: result.status,
      replay: result.replay, extraTime: result.extraTime, round: result.round,
      matchId: result.matchId,
      ...(result.resultGroupId === undefined ? {} : { resultGroupId: result.resultGroupId }),
      ...(result.note === undefined ? {} : { note: result.note }),
      ...(result.corrections === undefined ? {} : {
        corrections: result.corrections.map((correction) => ({
          correctedAt: correction.correctedAt,
          aafkGoals: correction.previousScore[0], opponentGoals: correction.previousScore[1],
          reason: correction.reason,
        })),
      }),
    };
  }));
}

export interface WithdrawnSourceResult {
  id: string; claimId: string; sourceId: string; season: number; no: number;
  page?: number;
  opponent: string | null;
  aafkGoals: number | null; opponentGoals: number | null;
  withdrawnAt: string; reason: string;
}

/** De trukne påstandene i en kilde, i samme flate form som resultatene. */
export function flattenWithdrawnSourceResults(collection: SourceResultCollection): WithdrawnSourceResult[] {
  return collection.seasons.flatMap((season) => (season.withdrawn ?? []).map((entry) => ({
    id: `${season.year}-${String(entry.no).padStart(3, "0")}`,
    claimId: entry.claimId,
    sourceId: collection.sourceId, season: season.year, no: entry.no,
    ...(entry.page === undefined ? {} : { page: entry.page }),
    opponent: entry.opponent,
    aafkGoals: entry.score?.[0] ?? null, opponentGoals: entry.score?.[1] ?? null,
    withdrawnAt: entry.withdrawnAt, reason: entry.reason,
  })));
}

export function sourceResultPath(sourceId: string): string {
  return `source-results/${sourceId}.yaml`;
}

export interface PossibleDuplicateSourceResult {
  season: number;
  opponentClubId: string;
  scoreText: string;
  first: SourceResult;
  second: SourceResult;
}

export interface PossibleCanonicalMatchLink {
  season: number;
  sourceResult: SourceResult;
  candidateMatch: {
    id: string;
    file: string;
    date: string;
    opponentClubId: string;
    scoreText: string;
    competitionId: string;
    round: number | null;
  };
}

/**
 * Finner kildedokumenterte resultater som kan være samme historiske oppgjør.
 *
 * Rapporterer par der:
 * - samme season
 * - samme opponentClubId
 * - samme score (eller begge er walkover)
 * - samme competitionId når oppgitt i begge (eller minst én ukjent)
 * - samme round når oppgitt i begge (eller minst én ukjent)
 * - ikke motstridende eksplisitte datoer (dersom begge har dato, må datoene være like)
 *
 * Par som allerede deler samme resultGroupId eller samme matchId hoppes over.
 * Setter aldri resultGroupId automatisk — dette krever manuell vurdering.
 */
export function findPossibleDuplicateSourceResults(
  collections: SourceResultCollection[],
): PossibleDuplicateSourceResult[] {
  const all = collections.flatMap(flattenSourceResults);
  const duplicates: PossibleDuplicateSourceResult[] = [];

  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!;
      const b = all[j]!;

      if (a.season !== b.season) continue;
      if (!a.opponentClubId || !b.opponentClubId || a.opponentClubId !== b.opponentClubId) continue;

      // Forskjellige kjente datoer utelukker samme kamp
      if (a.date && b.date && a.date !== b.date) continue;

      const scoreMatch =
        (a.status === "walkover" && b.status === "walkover") ||
        (a.aafkGoals !== null && b.aafkGoals !== null && a.aafkGoals === b.aafkGoals && a.opponentGoals === b.opponentGoals);
      if (!scoreMatch) continue;

      if (a.competitionId && b.competitionId && a.competitionId !== b.competitionId) continue;
      if (a.round !== null && b.round !== null && a.round !== b.round) continue;

      // Allerede gruppert sammen
      if (a.resultGroupId && b.resultGroupId && a.resultGroupId === b.resultGroupId) continue;
      // Allerede koblet til samme kanoniske kamp
      if (a.matchId && b.matchId && a.matchId === b.matchId) continue;

      const scoreText = a.status === "walkover" ? "walkover" : `${a.aafkGoals}–${a.opponentGoals}`;

      duplicates.push({
        season: a.season,
        opponentClubId: a.opponentClubId,
        scoreText,
        first: a,
        second: b,
      });
    }
  }

  return duplicates;
}

/**
 * Finner uavklarte kildedokumenterte resultater som har en sterk kandidatmatch i eksisterende kanoniske kamper.
 *
 * Rapporterer kandidater der:
 * - samme season
 * - samme opponentClubId
 * - samme score
 * - samme competitionId når oppgitt i begge (eller minst én ukjent)
 * - samme round når oppgitt i begge (eller minst én ukjent)
 * - samme date dersom sourceResult har oppgitt en eksplisitt dato
 *
 * Setter aldri matchId automatisk — dette krever manuell kildekontroll.
 */
export function findPossibleCanonicalMatchLinks(
  collections: SourceResultCollection[],
  matches: Array<Pick<Match, "id" | "date" | "status" | "competition" | "home" | "away" | "extraTime"> & { file: string }>,
  aafkClubId = "aalesunds-fk",
): PossibleCanonicalMatchLink[] {
  const all = collections.flatMap(flattenSourceResults);
  const links: PossibleCanonicalMatchLink[] = [];

  for (const res of all) {
    if (res.matchId !== null) continue;
    if (!res.opponentClubId) continue;

    for (const match of matches) {
      if (match.competition.season !== res.season) continue;
      if (res.date && match.date !== res.date) continue;

      const aafkSide = match.home.clubId === aafkClubId ? "home" : "away";
      const opponentSide = aafkSide === "home" ? "away" : "home";
      if (match[aafkSide].clubId !== aafkClubId) continue;
      const oppClubId = match[opponentSide].clubId;
      if (oppClubId !== res.opponentClubId) continue;

      const aafkScore = match[aafkSide].score;
      const opponentScore = match[opponentSide].score;
      const totalAafk = aafkScore === null ? null : aafkScore + (match.extraTime?.[aafkSide] ?? 0);
      const totalOpponent = opponentScore === null ? null : opponentScore + (match.extraTime?.[opponentSide] ?? 0);
      if (res.status === "played") {
        if (match.status !== "played" || totalAafk !== res.aafkGoals || totalOpponent !== res.opponentGoals) continue;
      } else if (match.status !== "awarded") {
        continue;
      }

      if (res.competitionId && match.competition.id && res.competitionId !== match.competition.id) continue;
      if (res.round !== null && match.competition.round !== undefined && match.competition.round !== null && res.round !== match.competition.round) continue;

      const scoreText = res.status === "walkover" ? "walkover" : `${totalAafk}–${totalOpponent}`;

      links.push({
        season: res.season,
        sourceResult: res,
        candidateMatch: {
          id: match.id,
          file: match.file,
          date: match.date,
          opponentClubId: oppClubId,
          scoreText,
          competitionId: match.competition.id,
          round: match.competition.round ?? null,
        },
      });
    }
  }

  return links;
}

export function parseCompetitionHint(note?: string | null, season?: number | null): string | null {
  if (!note) return null;
  const n = note.toLowerCase();

  // Cup / NM
  if (n.includes("nm") || n.includes("n.m.") || n.includes("norgesmesterskap") || n.includes("cup") || n.includes("cupen")) {
    return "nm";
  }

  // Friendly / tournament
  if (n.includes("jubileum") || n.includes("pokal") || n.includes("privat") || n.includes("treningskamp")) {
    return "treningskamp";
  }

  // Historical division names based on season year:
  const year = season ?? null;

  if (n.includes("3. div") || n.includes("3.div") || n.includes("3. divisjon") || n.includes("3. division")) {
    return "andredivisjon";
  }

  if (n.includes("2. div") || n.includes("2.div") || n.includes("2. divisjon") || n.includes("2. division")) {
    if (year !== null && year < 1963) {
      return "andredivisjon";
    }
    return "forstedivisjon";
  }

  if (n.includes("1. div") || n.includes("1.div") || n.includes("1. divisjon") || n.includes("1. division") || n.includes("landsdelsserie")) {
    if (year !== null && year >= 1963 && year <= 1990) {
      return "eliteserien";
    }
    return "forstedivisjon";
  }

  return null;
}

export function parseHomeAwayHint(note?: string | null, opponent?: string | null): "home" | "away" | null {
  if (note) {
    const n = note.toLowerCase();
    if (n.includes("hjemmekamp") || n.includes("hjemme") || n.includes("(h)") || n.includes("på nørve") || n.includes("på aksla") || n.includes("i ålesund")) {
      return "home";
    }
    if (n.includes("bortekamp") || n.includes("borte") || n.includes("(b)") || n.includes("i trondheim") || n.includes("i oslo") || n.includes("i fosnavåg") || n.includes("i mo i rana") || n.includes("på veblungsnes") || n.includes("på straumgjerde") || n.includes("på vigra")) {
      return "away";
    }
  }
  if (opponent && opponent.includes("*")) {
    return "away";
  }
  return null;
}

