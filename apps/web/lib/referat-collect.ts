import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";
import { parseReferatFile, toPublishedReferat, type Referat } from "./referat-format";

/**
 * Leser en utsjekk av det private referatrepoet og plukker ut det som skal på
 * nettstedet. Brukes av `scripts/referat.mts` før bygget. Leser ikke selve
 * `.data`-fila; det gjør bare `lib/referat.ts`.
 */
function walk(dir: string, suffix: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path, suffix);
    return entry.name.endsWith(suffix) ? [path] : [];
  });
}

/**
 * Tillatelser som ikke er trukket, med krediteringen de krever. En avskrift uten
 * gyldig tillatelse vises ikke. Trekkes en tillatelse, holder det å sette
 * `status: trukket` i fila og rulle ut på nytt.
 */
function validPermissions(root: string): Map<string, string> {
  const valid = new Map<string, string>();
  for (const file of walk(join(root, "tillatelser"), ".yaml")) {
    const permission = parseArchiveYaml(readFileSync(file, "utf8")) as { id?: unknown; status?: unknown; credit?: unknown };
    if (typeof permission.id === "string" && permission.status === "gyldig" && typeof permission.credit === "string") {
      valid.set(permission.id, permission.credit);
    }
  }
  return valid;
}

export function collectReferat(root: string): { referat: Referat[]; skipped: number; invalid: string[] } {
  const permissions = validPermissions(root);
  const referat: Referat[] = [];
  const invalid: string[] = [];
  let skipped = 0;
  for (const file of walk(join(root, "referat"), ".md")) {
    let parsed;
    try {
      parsed = parseReferatFile(readFileSync(file, "utf8"));
    } catch {
      // Filnavnet er trygt å logge; innholdet er det ikke.
      invalid.push(file.slice(root.length + 1));
      continue;
    }
    const credit = permissions.get(parsed.meta.permission);
    const published = credit ? toPublishedReferat(parsed, credit) : null;
    if (published) referat.push(published);
    else skipped += 1;
  }
  referat.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { referat, skipped, invalid };
}

/**
 * Den strenge kontrollen det private repoet kjører i CI. Går gjennom alle
 * avskrifter, også utkast, og svarer med en liste over feil (tom når alt er i
 * orden). Kamp-id-ene slås opp i `matchIds`, som kalleren leser fra det
 * offentlige arkivet.
 */
export function checkReferat(root: string, matchIds: Set<string>): string[] {
  const errors: string[] = [];
  const permissions = new Set<string>();
  for (const file of walk(join(root, "tillatelser"), ".yaml")) {
    const permission = parseArchiveYaml(readFileSync(file, "utf8")) as { id?: unknown; status?: unknown; credit?: unknown };
    const name = file.slice(root.length + 1);
    if (typeof permission.id !== "string") errors.push(`${name}: mangler id`);
    else permissions.add(permission.id);
    if (permission.status !== "gyldig" && permission.status !== "trukket") errors.push(`${name}: status må være gyldig eller trukket`);
    if (typeof permission.credit !== "string") errors.push(`${name}: mangler credit`);
  }

  const seen = new Set<string>();
  for (const file of walk(join(root, "referat"), ".md")) {
    const name = file.slice(root.length + 1);
    let parsed;
    try {
      parsed = parseReferatFile(readFileSync(file, "utf8"));
    } catch (error) {
      errors.push(`${name}: ${error instanceof Error ? error.message.split("\n")[0] : "kan ikke leses"}`);
      continue;
    }
    const { meta, body } = parsed;
    if (!name.endsWith(`/${meta.date.slice(0, 4)}/${meta.id}.md`)) errors.push(`${name}: fila skal hete referat/${meta.date.slice(0, 4)}/${meta.id}.md`);
    if (seen.has(meta.id)) errors.push(`${name}: id ${meta.id} er brukt før`);
    seen.add(meta.id);
    if (!permissions.has(meta.permission)) errors.push(`${name}: ukjent tillatelse ${meta.permission}`);
    for (const matchId of meta.matches) if (!matchIds.has(matchId)) errors.push(`${name}: kampen ${matchId} finnes ikke i arkivet`);
    if (meta.display === "fulltekst" && meta.status !== "utkast" && body.length === 0) errors.push(`${name}: mangler tekst`);
    if (meta.display === "utdrag" && meta.status === "publisert" && !meta.summary) errors.push(`${name}: utdrag trenger summary`);
    if (meta.status === "publisert" && !meta.check) errors.push(`${name}: publisert uten kontroll`);
    if (meta.status === "publisert" && !meta.extraction) errors.push(`${name}: publisert uten uttrekk av fakta (extraction)`);
    if (meta.check && meta.check.by === meta.transcription.by) errors.push(`${name}: kontrollen må gjøres av en annen enn den som skrev av`);
  }
  return errors;
}
