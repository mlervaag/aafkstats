import { z } from "zod";
import { AAFK_CLUB_ID } from "./entities.js";
import {
  conflict,
  confidence,
  dateConfidence,
  httpUrl,
  isoDate,
  seasonYear,
  slug,
  providerRef,
  sourceRef,
  timeOfDay,
} from "./primitives.js";

/** Hvor i konkurransen kampen hører hjemme. */
export const stage = z.enum([
  "regular_season",
  "group",
  "qualifying",
  "round_of_32",
  "round_of_16",
  "quarter_final",
  "semi_final",
  "third_place",
  "final",
  "promotion_playoff",
  "relegation_playoff",
  "friendly",
]);

export const matchStatus = z.enum([
  "scheduled",
  "played",
  "abandoned",
  "awarded",
  "cancelled",
  "postponed",
]);

export type MatchStatus = z.infer<typeof matchStatus>;

export const side = z.enum(["home", "away"]);

export const eventType = z.enum([
  "goal",
  "own_goal",
  "penalty_goal",
  "missed_penalty",
  "yellow_card",
  "second_yellow_card",
  "red_card",
  "substitution",
  "var_decision",
]);

/**
 * Hvem i lagets støtteapparat en hendelse gjelder, når den ikke gjelder en
 * spiller. Dommeren kan gi kort til treneren og andre på benken som ikke er i
 * kamptroppen. Et slikt kort hører til kampen, men gir ingen spilt kamp.
 */
export const staffRole = z.enum(["coach", "assistant_coach", "team_official"]);
export type StaffRole = z.infer<typeof staffRole>;

/** Hendelsene som kan stå uten minutt: målene. */
export const GOAL_EVENT_TYPES: ReadonlySet<string> = new Set(["goal", "own_goal", "penalty_goal"]);

/**
 * En hendelse i kampen.
 *
 * Et mål kan stå uten minutt. Referater fra før 1980-tallet gir ofte bare
 * «Mål: Hansen 2, Olsen», og en målscorer uten minutt er bedre enn ingen. Da står
 * målene i den rekkefølgen kilden gir dem, og hendelsene sorteres ikke på minutt.
 * Kort, bytter og andre hendelser må ha minutt, og tilleggstid forutsetter et minutt.
 */
const matchEvent = z
  .object({
    minute: z.number().int().min(0).max(130).optional(),
    /** Tilleggstid: 45+2 skrives som minute 45, stoppage 2. */
    stoppage: z.number().int().min(0).max(30).optional(),
    type: eventType,
    team: side,
    player: z.string().optional(),
    assist: z.string().optional(),
    /** Ved innbytte: spilleren som går ut. */
    playerOff: z.string().optional(),
    /**
     * Satt når `player` er trener, assistenttrener eller lagleder og ikke spiller.
     * Byggesteget utleder `coach` selv når navnet er kampens trener og ikke står
     * i troppen (se `eventStaffRole`); feltet trengs for de andre på benken.
     */
    staff: staffRole.optional(),
    note: z.string().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.minute !== undefined) return;
    if (!GOAL_EVENT_TYPES.has(value.type)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minute"],
        message: `bare mål kan stå uten minutt, ikke «${value.type}»`,
      });
    }
    if (value.stoppage !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stoppage"],
        message: "tilleggstid forutsetter et minutt",
      });
    }
  });

const lineup = z
  .object({
    formation: z.string().optional(),
    starters: z.array(z.string()).default([]),
    subs: z.array(z.string()).default([]),
    coach: z.string().optional(),
  })
  .strict();

const teamStats = z
  .object({
    possession: z.number().min(0).max(100).optional(),
    shots: z.number().int().min(0).optional(),
    shotsOnTarget: z.number().int().min(0).optional(),
    corners: z.number().int().min(0).optional(),
    fouls: z.number().int().min(0).optional(),
    offsides: z.number().int().min(0).optional(),
    xg: z.number().min(0).optional(),
  })
  .strict();

const teamEntry = z
  .object({
    clubId: slug,
    /**
     * Stillingen etter ordinær tid. Mål i ekstraomgangene står i `extraTime`, og
     * sluttresultatet er summen. Holdes adskilt fordi straffesparkkonkurransen
     * forutsetter uavgjort etter begge, og fordi et 2–1 etter 90 minutter er en annen
     * opplysning enn et 2–1 etter 120.
     */
    score: z.number().int().min(0).nullable().default(null),
    halfTimeScore: z.number().int().min(0).nullable().default(null),
  })
  .strict();

const scorePair = z
  .object({
    home: z.number().int().min(0).nullable().default(null),
    away: z.number().int().min(0).nullable().default(null),
  })
  .strict();

/** Utfallet av ett spark i en straffesparkkonkurranse. */
export const shootoutOutcome = z.enum(["scored", "saved", "missed"]);

/**
 * Ett spark i straffesparkkonkurransen. Sparkene står i den rekkefølgen de ble
 * tatt. `saved` er reddet av keeperen, og brukes bare når kilden sier det.
 * `missed` er ethvert annet spark uten mål: utenfor, i treverket, eller en kilde
 * som bare skiller mellom mål og ikke mål.
 */
const shootoutKick = z
  .object({
    team: side,
    player: z.string().optional(),
    outcome: shootoutOutcome,
    note: z.string().optional(),
  })
  .strict();

/**
 * Straffesparkkonkurransen. `home` og `away` er antall scorede spark. Sparkene i
 * `kicks` er ikke mål: de teller ikke i kampens resultat eller i spillernes
 * måltotaler, og står derfor her og ikke blant `events`.
 */
const penaltyShootout = z
  .object({
    home: z.number().int().min(0).nullable().default(null),
    away: z.number().int().min(0).nullable().default(null),
    kicks: z.array(shootoutKick).optional(),
  })
  .strict();

/**
 * Referat. `body` skal alltid være egenskrevet — aldri kopiert fra avis eller klubbside.
 * Originalen lenkes fra `externalReports` i stedet. Se DATA_LICENSE.md.
 */
const report = z
  .object({
    summary: z.string().min(1).optional(),
    body: z.string().min(1).optional(),
    byline: z.string().optional(),
    writtenAt: isoDate.optional(),
  })
  .strict();

const externalReport = z
  .object({
    publisher: z.string().min(1),
    title: z.string().optional(),
    url: httpUrl.optional(),
    date: isoDate.optional(),
    /** Kort, tydelig markert sitat. Ikke gjengivelse av hele teksten. */
    quote: z.string().max(300).optional(),
  })
  .strict();

export const matchCompetition = z
  .object({
    id: slug,
    season: seasonYear,
    stage: stage.default("regular_season"),
    /** Serierunde eller cuprunde. */
    round: z.number().int().positive().optional(),
    /**
     * Runden er avledet av kamprekkefølgen i sesongen, ikke oppgitt i en kilde.
     * Brukes for eldre serier der avisene ikke trykket rundenummer: kamp nummer N
     * etter dato får runde N. Rekkefølgen er sikker, men nummeret kan avvike fra
     * terminlista når kamper ble flyttet.
     */
    roundDerived: z.literal(true).optional(),
    /** For tokampsoppgjør: 1 eller 2. */
    leg: z.number().int().min(1).max(2).optional(),
    groupName: z.string().optional(),
  })
  .strict();

/**
 * En kamp. Kun `id`, `date`, `status`, `competition`, `home.clubId` og `away.clubId`
 * er påkrevd — alt annet er valgfritt.
 *
 * Det er et bevisst valg: en kamp fra 1930 der vi bare kjenner dato og motstander skal
 * kunne ligge i arkivet med `confidence: probable` og forbedres senere, i stedet for
 * å holdes utenfor til noen har full oversikt.
 */
export const match = z
  .object({
    id: slug,
    date: isoDate,
    dateConfidence: dateConfidence.default("exact"),
    kickoff: timeOfDay.optional(),
    status: matchStatus,
    competition: matchCompetition,
    home: teamEntry,
    away: teamEntry,
    /**
     * Målene i ekstraomgangene, i tillegg til `score`. Kilder som bare oppgir
     * sluttresultatet, gir ikke fordelingen. Da føres sluttresultatet i `score` og 0–0
     * her, og kampens `note` sier at fordelingen er ukjent.
     */
    extraTime: scorePair.optional(),
    penaltyShootout: penaltyShootout.optional(),
    venueId: slug.optional(),
    neutralVenue: z.boolean().default(false),
    attendance: z.number().int().min(0).optional(),
    referee: z.string().optional(),
    events: z.array(matchEvent).default([]),
    lineups: z
      .object({ home: lineup.optional(), away: lineup.optional() })
      .strict()
      .optional(),
    stats: z
      .object({ home: teamStats.optional(), away: teamStats.optional() })
      .strict()
      .optional(),
    report: report.optional(),
    externalReports: z.array(externalReport).default([]),
    providers: z.array(providerRef).default([]),
    sources: z.array(sourceRef).default([]),
    confidence: confidence.default("probable"),
    conflicts: z.array(conflict).default([]),
    tags: z.array(slug).default([]),
    aliases: z.record(z.union([z.string(), z.number()])).default({}),
    /** Felt satt for hånd. Skal aldri overskrives av en scraper. */
    manual: z.array(z.string()).default([]),
    /** Forbehold leseren skal se. Vises på kampsiden og går til AI-svarene. */
    note: z.string().optional(),
    /**
     * Arbeidsnotat for den som vedlikeholder arkivet: hvor en opplysning ble
     * funnet, hva innhøsteren hoppet over, hva som bør sjekkes. Eget felt fordi
     * slike notater sto i `note` og ble vist midt i toppen av kampsiden. Det
     * bygges ikke inn i databasen, og når derfor verken nettstedet, API-et eller
     * chatten.
     */
    internalNote: z.string().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    // ID-en må starte med datoen. Filnavnet er ID-en, så uten dette havner kamper i
    // feil sesongmappe og re-scraping slutter å være idempotent.
    if (!value.id.startsWith(value.date)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["id"],
        message: `ID må starte med kampdatoen (${value.date}), fikk «${value.id}»`,
      });
    }

    // Arkivet handler om AaFK. Nøyaktig én av sidene må være oss — det er invarianten
    // som gjør AaFK-perspektivet i matches-viewet mulig.
    const aafkIsHome = value.home.clubId === AAFK_CLUB_ID;
    const aafkIsAway = value.away.clubId === AAFK_CLUB_ID;
    if (!aafkIsHome && !aafkIsAway) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["home", "clubId"],
        message: `én av lagene må være ${AAFK_CLUB_ID}`,
      });
    }
    if (aafkIsHome && aafkIsAway) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["away", "clubId"],
        message: "AaFK kan ikke spille mot seg selv",
      });
    }

    // En spilt kamp uten resultat er nesten alltid en datafeil. Avbrutte og annullerte
    // kamper er unntaket — der er manglende resultat riktig.
    if (value.status === "played") {
      if (value.home.score === null || value.away.score === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["status"],
          message: "en kamp med status «played» må ha resultat på begge lag",
        });
      }
    }

    for (const sideName of ["home", "away"] as const) {
      const stats = value.stats?.[sideName];
      if (stats?.shots !== undefined && stats.shotsOnTarget !== undefined && stats.shotsOnTarget > stats.shots) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["stats", sideName, "shotsOnTarget"],
          message: "skudd på mål kan ikke være høyere enn totalt antall skudd",
        });
      }
    }
    const totalCorners = (value.stats?.home?.corners ?? 0) + (value.stats?.away?.corners ?? 0);
    if (totalCorners > 30) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stats"],
        message: `urimelig høyt antall cornere (${totalCorners}); kontroller kilden`,
      });
    }

    // Straffesparkkonkurranse uten uavgjort etter ordinær tid og eventuell ekstraomgang.
    if (value.penaltyShootout && value.home.score !== null && value.away.score !== null) {
      const homeTotal = value.home.score + (value.extraTime?.home ?? 0);
      const awayTotal = value.away.score + (value.extraTime?.away ?? 0);
      if (homeTotal !== awayTotal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["penaltyShootout"],
          message: "straffesparkkonkurranse forutsetter uavgjort etter ordinær tid",
        });
      }
    }

    // Sparkene må gå opp i konkurransens resultat. Et spark for mye eller for lite
    // er nesten alltid en feillesing av kilden.
    const kicks = value.penaltyShootout?.kicks;
    if (kicks && kicks.length > 0) {
      for (const sideName of ["home", "away"] as const) {
        const total = value.penaltyShootout?.[sideName];
        const scored = kicks.filter((kick) => kick.team === sideName && kick.outcome === "scored").length;
        if (total !== null && total !== undefined && scored !== total) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["penaltyShootout", "kicks"],
            message: `${scored} scorede spark for ${sideName === "home" ? "hjemmelaget" : "bortelaget"}, men konkurransen står ${total}`,
          });
        }
      }
    }

    // «disputed» uten registrert konflikt etterlater ingen spor av hva uenigheten var.
    if (value.confidence === "disputed" && value.conflicts.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["conflicts"],
        message: "confidence «disputed» krever minst én oppføring i conflicts",
      });
    }
  });

export type Match = z.infer<typeof match>;
export type MatchEvent = z.infer<typeof matchEvent>;
export type ShootoutKick = z.infer<typeof shootoutKick>;
/** En hendelse med kjent minutt. Kildene som alltid gir minuttet, bygger og sorterer slike. */
export type TimedMatchEvent = MatchEvent & { minute: number };
