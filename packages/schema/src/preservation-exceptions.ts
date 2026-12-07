import { z } from "zod";
import { parseArchiveYaml as parseYaml } from "./yaml.js";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { slug, sourceRef } from "./primitives.js";

/**
 * Gyldige endringstyper som kan unntas fra bevaringskontrollen.
 */
export const preservationChangeType = z.enum(["remove", "mutate", "delete_file"]);
export type PreservationChangeType = z.infer<typeof preservationChangeType>;

export const preservationExceptionEntity = z.enum([
  "person",
  "source",
  "source_result",
  "match",
  "observation",
  "organization_snapshot",
]);
export type PreservationExceptionEntity = z.infer<typeof preservationExceptionEntity>;

/**
 * En målrettet dispensasjon/unntak fra kravet om streng historisk additivitet.
 *
 * Brede wildcards (f.eks. «*», «roles/*», «people/*») er uttrykkelig forbudt
 * for å forhindre at hele kataloger eller personer mister bevaringsvernet.
 */
export const preservationException = z
  .object({
    entity: preservationExceptionEntity,
    id: slug,
    path: z
      .string()
      .min(1)
      .refine(
        (p) => !p.includes("*") && p !== "roles" && p !== "sources" && p !== "conflicts" && p !== "names",
        "brede wildcards eller overordnede arrays uten konkret ID er forbudt i unntak",
      ),
    change: preservationChangeType,
    reason: z.string().min(10, "begrunnelse må være meningsfull (minst 10 tegn)"),
    sources: z.array(sourceRef).default([]),
    approvedIn: z.union([z.string(), z.number()]).optional(),
  })
  .strict();

export type PreservationException = z.infer<typeof preservationException>;

export const preservationExceptionsFile = z
  .object({
    exceptions: z.array(preservationException).default([]),
  })
  .strict();

export type PreservationExceptionsFile = z.infer<typeof preservationExceptionsFile>;

/**
 * Parser og validerer innholdet i en unntaksfil.
 */
export function parsePreservationExceptions(rawText: string): PreservationException[] {
  const parsedYaml = parseYaml(rawText) ?? {};
  return preservationExceptionsFile.parse(parsedYaml).exceptions;
}

/**
 * Leser og validerer unntaksfilen. Returnerer en tom liste dersom filen ikke eksisterer.
 */
export async function loadPreservationExceptions(
  dataDir: string,
  fileName = "preservation-exceptions.yaml",
): Promise<{ exceptions: PreservationException[]; fileFound: boolean }> {
  const filePath = join(dataDir, fileName);
  if (!existsSync(filePath)) {
    return { exceptions: [], fileFound: false };
  }

  const rawText = await readFile(filePath, "utf8");
  return { exceptions: parsePreservationExceptions(rawText), fileFound: true };
}

/**
 * Identiteten til et unntak — det som avgjør om to oppføringer gir samme
 * dispensasjon. Begrunnelse og kildehenvisninger kan endres uten at
 * dispensasjonen regnes som en annen.
 */
export function preservationExceptionKey(ex: PreservationException): string {
  const normalizedPath = ex.path.replace(/\[/g, "/").replace(/\]/g, "").replace(/\./g, "/");
  return `${ex.entity}|${ex.id}|${normalizedPath}|${ex.change}`;
}

export interface AuthorizedExceptionsResult {
  /** Unntak som fantes i BASE og dermed er godkjent utenfor denne endringen. */
  authorized: PreservationException[];
  /** Unntak som er lagt til i selve endringen, og som derfor ikke gjelder. */
  selfApproved: PreservationException[];
  /** Godkjente unntak som endringen selv har tatt ut av fila. */
  consumed: PreservationException[];
}

/**
 * Skiller godkjente unntak fra selvgodkjente.
 *
 * Et unntak gjelder bare dersom det allerede fantes i BASE. Uten dette kunne
 * samme commit både slette historikk og legge inn dispensasjonen som godkjenner
 * slettingen — porten ville hatt hengelåsen på innsiden. Et nytt unntak må
 * derfor inn via en egen endring som blir vurdert for seg.
 *
 * Godkjenningen ligger i BASE, ikke i HEAD. Endringen som bruker et unntak kan
 * derfor ta det ut av fila i samme slengen: det er brukt, og skal ikke bli
 * stående som en åpen dør for neste endring på samme sti. Å fjerne et unntak
 * gir aldri mer rom, bare mindre.
 */
export function resolveAuthorizedExceptions(
  baseExceptions: PreservationException[],
  headExceptions: PreservationException[],
): AuthorizedExceptionsResult {
  const baseKeys = new Set(baseExceptions.map(preservationExceptionKey));
  const headByKey = new Map(headExceptions.map((ex) => [preservationExceptionKey(ex), ex]));
  const authorized: PreservationException[] = [];
  const consumed: PreservationException[] = [];
  const selfApproved: PreservationException[] = [];

  for (const ex of baseExceptions) {
    const kept = headByKey.get(preservationExceptionKey(ex));
    authorized.push(kept ?? ex);
    if (!kept) consumed.push(ex);
  }
  for (const ex of headExceptions) {
    if (!baseKeys.has(preservationExceptionKey(ex))) selfApproved.push(ex);
  }

  return { authorized, selfApproved, consumed };
}

export const PRESERVATION_EXCEPTIONS_ARCHIVE = "preservation-exceptions-archive.yaml";

/**
 * Tar unntak ut av teksten i unntaksfila, uten å røre resten.
 *
 * Fila er skrevet for hånd, med kommentarer og brutte begrunnelser, så den
 * skrives ikke ut på nytt fra YAML. Hver oppføring er en blokk som begynner
 * med «  - entity:», og blokkene flyttes som de står.
 */
export function takeExceptionBlocks(
  text: string,
  keys: ReadonlySet<string>,
): { kept: string; taken: string[] } {
  const lines = text.split("\n");
  const starts: number[] = [];
  lines.forEach((line, index) => { if (/^ {2}- entity:/.test(line)) starts.push(index); });
  if (starts.length === 0) return { kept: text, taken: [] };

  const header = lines.slice(0, starts[0]);
  const kept: string[] = [];
  const taken: string[] = [];
  starts.forEach((start, index) => {
    const end = index + 1 < starts.length ? starts[index + 1]! : lines.length;
    const block = lines.slice(start, end).join("\n").trimEnd();
    const [entry] = parsePreservationExceptions(`exceptions:\n${block}\n`);
    if (entry && keys.has(preservationExceptionKey(entry))) taken.push(block);
    else kept.push(block);
  });

  // En tom liste må stå som «[]», ellers leser YAML «exceptions:» som null.
  const head = header.join("\n").trimEnd();
  const body = kept.length > 0
    ? `${head}\n${kept.join("\n")}\n`
    : `${head.endsWith("exceptions:") ? `${head} []` : head}\n`;
  return { kept: body, taken };
}

/** Legger brukte unntak til arkivfila, som vernet ikke leser. */
export function appendToExceptionArchive(archiveText: string | null, blocks: string[]): string {
  const lines = archiveText?.split("\n").map((line) => (line.trimEnd() === "exceptions: []" ? "exceptions:" : line));
  const start = lines?.some((line) => line.trimEnd() === "exceptions:")
    ? lines.join("\n").trimEnd()
    : [
      "# Brukte unntak fra bevaringsvernet.",
      "#",
      "# Vernet leser ikke denne fila. Den finnes fordi begrunnelsene sier hvorfor en",
      "# verdi i arkivet ble endret, og det skal kunne slås opp også etter at unntaket",
      "# er brukt. Oppføringene flyttes hit fra preservation-exceptions.yaml av",
      "# `pnpm data:historical-preservation -- --consume`.",
      "",
      "exceptions:",
    ].join("\n");
  return `${start}\n${blocks.join("\n")}\n`;
}
