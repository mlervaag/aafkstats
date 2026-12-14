import { z } from "zod";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";

/**
 * Formatet for avskrevne avisreferat.
 *
 * Avskriftene ligger i det private repoet `aafkstats-referat`, ikke her. Dette
 * repoet er offentlig, og alt i `data/` blir også til nedlastinger, REST-API og
 * MCP. Avistekst skal bare vises på kampsidene, så den hentes inn når nettstedet
 * bygges (`scripts/referat.mts`) og leses bare av kampsiden (`lib/referat.ts`).
 * Se `docs/REFERAT.md`.
 *
 * Fila her har ingen tekst i seg, bare reglene for hva en avskrift er. Den
 * private repoets egen kontroll bruker de samme reglene.
 */

/** Hvor langt en avskrift har kommet. Bare `publisert` kommer med i bygget. */
export const REFERAT_STATUSES = ["utkast", "lest_mot_faksimile", "publisert", "trukket"] as const;

/** Hvor mye av teksten tillatelsen åpner for. */
export const REFERAT_DISPLAYS = ["fulltekst", "utdrag", "henvisning"] as const;

export const REFERAT_KINDS = ["referat", "forhand", "intervju", "kommentar", "notis"] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const person = z.object({ by: z.string().min(1), date: isoDate, method: z.string().optional() });

/**
 * Vær og bane slik referatet beskriver dem, med faste ord så de kan telles og
 * sammenlignes. Ikke målinger: værlagene fra MET og ERA5 er egne kilder.
 */
export const REFERAT_CONDITIONS = {
  overall: ["godt", "brukbart", "dårlig"],
  sky: ["sol", "skyet"],
  precipitation: ["ingen", "byger", "regn", "kraftig_regn", "sludd", "snø"],
  wind: ["stille", "svak", "frisk", "sterk"],
  pitch: ["tørr", "våt", "tung", "glatt", "oppbløtt", "frossen"],
  surface: ["gress", "grus"],
} as const;

const conditions = z
  .object({
    overall: z.enum(REFERAT_CONDITIONS.overall).optional(),
    sky: z.enum(REFERAT_CONDITIONS.sky).optional(),
    precipitation: z.enum(REFERAT_CONDITIONS.precipitation).optional(),
    wind: z.enum(REFERAT_CONDITIONS.wind).optional(),
    pitch: z.enum(REFERAT_CONDITIONS.pitch).optional(),
    surface: z.enum(REFERAT_CONDITIONS.surface).optional(),
    /** Egne ord om det som ikke passer i ordlistene, for eksempel «regn til en time før kampen». */
    note: z.string().optional(),
  })
  .strict();

/**
 * Hva som er hentet ut av teksten. Fakta som kampdataene har felt for
 * (resultat, pause, mål, lag, dommer, tilskuere, avspark, statistikk), føres inn
 * i kampfila i det åpne arkivet med NB-siden som kilde, og står i `fields`.
 * Vær og bane står i `conditions` til arkivet har et eget værlag.
 */
const extraction = z
  .object({
    date: isoDate,
    by: z.string().min(1),
    /** Kampfeltene som er ført inn eller kontrollert mot teksten. Tom når teksten ikke ga noe nytt. */
    fields: z.array(z.string().min(1)).default([]),
    conditions: conditions.optional(),
    note: z.string().optional(),
  })
  .strict();

export const referatFrontmatter = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  publisher: z.string().min(1),
  date: isoDate,
  page: z.string().min(1),
  urn: z.string().startsWith("URN:NBN:no-nb_digavis_"),
  nbUrl: z.string().url().startsWith("https://www.nb.no/items/"),
  /** Avisas overskrift. Flere linjer når avisa hadde undertitler, som «2nen pinsedag.» og «Aales. Fotballklub — Gjøa 4—0». */
  headline: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).nullable(),
  byline: z.string().nullable(),
  kind: z.enum(REFERAT_KINDS),
  matches: z.array(z.string().min(1)).min(1),
  permission: z.string().min(1),
  display: z.enum(REFERAT_DISPLAYS),
  status: z.enum(REFERAT_STATUSES),
  transcription: person,
  check: person.nullable(),
  /** Egenskrevet sammendrag, brukt når `display` er `utdrag`. */
  summary: z.string().nullable().optional(),
  /** Uttrekket av fakta. Påkrevd før en avskrift kan publiseres. */
  extraction: extraction.optional(),
  notes: z.string().nullable().optional(),
}).strict();

export type ReferatFrontmatter = z.infer<typeof referatFrontmatter>;
export type ReferatConditions = z.infer<typeof conditions>;

/** Det kampsiden får: ett referat, ferdig delt i avsnitt. */
export interface Referat {
  id: string;
  publisher: string;
  date: string;
  page: string;
  nbUrl: string;
  /** Overskriften linje for linje: den første er tittelen, resten undertitler. */
  headline: string[] | null;
  byline: string | null;
  kind: ReferatFrontmatter["kind"];
  matches: string[];
  display: "fulltekst" | "utdrag";
  /** Avsnittene i avistekst. Tom for `utdrag`. */
  paragraphs: string[];
  summary: string | null;
  checkedAt: string;
  /** Krediteringen fra tillatelsen, for eksempel lisensen. */
  credit: string;
  /** Vær og bane slik referatet beskriver dem, fra uttrekket. */
  conditions: ReferatConditions | null;
}

export interface ParsedReferatFile {
  meta: ReferatFrontmatter;
  body: string;
}

/** Leser én avskrift: YAML-hode mellom `---`-linjer, deretter teksten. */
export function parseReferatFile(text: string): ParsedReferatFile {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!match) throw new Error("mangler YAML-hode mellom ---");
  const meta = referatFrontmatter.parse(parseArchiveYaml(match[1]!));
  return { meta, body: match[2]!.trim() };
}

/** Avsnitt skilles av tomme linjer. Linjeskift inne i et avsnitt blir mellomrom. */
export function splitParagraphs(body: string): string[] {
  return body
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.replace(/\s*\r?\n\s*/g, " ").trim())
    .filter((paragraph) => paragraph.length > 0);
}

/**
 * Om en avskrift skal være med på nettstedet, og i så fall hvordan.
 *
 * Bare `publisert` slipper gjennom, og bare når en annen enn den som skrev av
 * har kontrollert den. Tillatelsen er sjekket av kalleren, som gir krediteringen. `henvisning` gir ingen tekst; lenken til NB står allerede
 * på kampsiden fra `externalReports`.
 */
export function toPublishedReferat({ meta, body }: ParsedReferatFile, credit: string): Referat | null {
  if (meta.status !== "publisert" || meta.display === "henvisning") return null;
  if (!meta.check || meta.check.by === meta.transcription.by) return null;
  const paragraphs = meta.display === "fulltekst" ? splitParagraphs(body) : [];
  if (meta.display === "fulltekst" && paragraphs.length === 0) return null;
  if (meta.display === "utdrag" && !meta.summary) return null;
  return {
    id: meta.id,
    publisher: meta.publisher,
    date: meta.date,
    page: meta.page,
    nbUrl: meta.nbUrl,
    headline: meta.headline === null ? null : Array.isArray(meta.headline) ? meta.headline : [meta.headline],
    byline: meta.byline,
    kind: meta.kind,
    matches: meta.matches,
    display: meta.display,
    paragraphs,
    summary: meta.summary ?? null,
    checkedAt: meta.check.date,
    credit,
    conditions: meta.extraction?.conditions ?? null,
  };
}
