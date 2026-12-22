import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";
import { formatMonthYear } from "@/lib/date";

/**
 * «Nytt i arkivet»: én kort linje for hver endring i det arkivet inneholder.
 *
 * Linjene skrives for hånd, i samme PR som endrer dataene, og ligger i
 * `content/nytt/`. De utledes ikke fra git av to grunner. Vercel bygger fra en
 * grunn klone uten historikken, så den finnes ikke der siden bygges. Og en
 * PR-tittel er skrevet for den som skal vurdere endringen, ikke for den som vil
 * se hva som har kommet til i arkivet.
 *
 * Hver PR skriver sin egen fil. Parallelle PR-er havner da aldri i samme fil,
 * og det blir ingen flettekonflikter å rydde opp i.
 */

/** Lengre enn dette er ikke lenger en linje, men et avsnitt. */
export const MAX_TEXT_LENGTH = 180;

/**
 * Ord som hører hjemme i PR-en, ikke i en logg for lesere.
 *
 * Testen holder linjene unna dem, slik at stilen er den samme fra linje til
 * linje uten at noen må huske det. Se `content/nytt/README.md`.
 */
export const INTERNAL_TERMS = ["manifest", "innlogget", "kanoniser", "pilot", "batch", "fixture", "recall"];

const entrySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datoen skal stå som ÅÅÅÅ-MM-DD."),
    text: z
      .string()
      .trim()
      .min(10, "Linja er for kort til å si noe.")
      .max(MAX_TEXT_LENGTH, `Linja skal være på høyst ${MAX_TEXT_LENGTH} tegn.`)
      .refine((text) => text.endsWith("."), "Linja skal slutte med punktum."),
    pr: z.number().int().positive().optional(),
    /**
     * Den som meldte inn opplysningen, slik hen ville bli nevnt. Står som
     * «Takk til …» etter linja. Bare med samtykke: et bidrag uten navn, eller
     * der innsenderen ikke ville nevnes, får ikke feltet.
     */
    thanks: z.string().trim().min(2).max(100).optional(),
    /**
     * Siden i arkivet der det nye kan ses, f.eks. `/sesong/1958` eller en kamp.
     *
     * Folk kommer til denne siden fra delte lenker og vil se det som er lagt
     * inn. Uten lenke må de lete det opp selv, og de fleste gjør det ikke.
     * Testen sjekker at adressen finnes i arkivet.
     */
    link: z
      .string()
      .regex(/^\/[a-z0-9/-]*(#[a-z0-9-]+)?$/, "Lenken skal være en sti i arkivet, f.eks. /sesong/1958.")
      .optional(),
  })
  .strict();

const fileSchema = z.array(entrySchema).min(1, "Fila skal ha minst én linje.");

export type NewsEntry = z.infer<typeof entrySchema>;

export interface NewsMonth {
  /** «2026-12». */
  key: string;
  /** «Desember 2026». */
  label: string;
  entries: NewsEntry[];
}

/**
 * Mappa med linjene.
 *
 * Bare cwd-baserte kandidater, av samme grunn som `archivePath()`: koden kjører
 * både inne i Next-bunten, der cwd er `apps/web`, og under Vitest fra roten.
 */
export function newsDir(): string {
  const candidates = [
    resolve(process.cwd(), "content/nytt"),
    resolve(process.cwd(), "apps/web/content/nytt"),
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0]!;
}

/**
 * Alle linjene, nyeste først.
 *
 * En fil som ikke følger formatet stopper bygget med filnavnet i feilen. En
 * linje som stille forsvant fra siden, ville ingen oppdaget.
 */
export function loadNews(dir = newsDir()): NewsEntry[] {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".yaml"))
    .sort();
  const entries: NewsEntry[] = [];
  for (const file of files) {
    const result = fileSchema.safeParse(parseArchiveYaml(readFileSync(join(dir, file), "utf8")));
    if (!result.success) {
      const issue = result.error.issues[0]!;
      const where = issue.path.length ? ` (${issue.path.join(".")})` : "";
      throw new Error(`content/nytt/${file}${where}: ${issue.message}`);
    }
    entries.push(...result.data);
  }
  return sortNews(entries);
}

/**
 * Nyeste dato først.
 *
 * Samme dag går det høyeste PR-nummeret først. PR-er flettes ikke alltid i
 * nummerrekkefølge, men nummeret er det eneste linjene har som sier noe om tid
 * innenfor en dag. En linje uten nummer er som regel skrevet før PR-en fikk et,
 * og står derfor øverst. Linjer fra samme PR beholder rekkefølgen i fila,
 * siden den som skriver dem setter hovedsaken først.
 */
export function sortNews(entries: NewsEntry[]): NewsEntry[] {
  // Et tall i stedet for Infinity, så to linjer uten nummer gir 0 og ikke NaN.
  const rank = (entry: NewsEntry) => entry.pr ?? Number.MAX_SAFE_INTEGER;
  // sort er stabil, så likt sorterte linjer står som i filene.
  return [...entries].sort((a, b) => b.date.localeCompare(a.date) || rank(b) - rank(a));
}

/** Et stykke av linja: vanlig tekst, eller et navn med side i arkivet. */
export interface NewsPart { text: string; href?: string }

/**
 * Personnavnene i linja, som lenker.
 *
 * Under halvparten av linjene har `link`, og de andre nevner ofte en spiller ved
 * navn uten vei videre. Bare fullt navn, slik personfila skriver det, og bare når
 * én person har det. Et etternavn alene kan være hvem som helst.
 */
export function linkNames(text: string, people: Map<string, string>): NewsPart[] {
  const parts: NewsPart[] = [];
  let rest = text;
  for (;;) {
    let first: { at: number; name: string } | null = null;
    for (const name of people.keys()) {
      const at = rest.indexOf(name);
      if (at === -1) continue;
      // Lengste navn vinner når to begynner likt: «Karl Johan Johannessen».
      if (first === null || at < first.at || (at === first.at && name.length > first.name.length)) first = { at, name };
    }
    if (first === null) break;
    if (first.at > 0) parts.push({ text: rest.slice(0, first.at) });
    parts.push({ text: first.name, href: `/personer/${people.get(first.name)}` });
    rest = rest.slice(first.at + first.name.length);
  }
  if (rest) parts.push({ text: rest });
  return parts;
}

/** Navn på minst to ord som bare én personfil har. */
export function uniqueNames(people: { id: string; name: string }[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const person of people) count.set(person.name, (count.get(person.name) ?? 0) + 1);
  return new Map(people.filter((p) => p.name.includes(" ") && count.get(p.name) === 1).map((p) => [p.name, p.id]));
}

/** Linjene delt opp per måned, i den rekkefølgen de kommer inn. */
export function groupByMonth(entries: NewsEntry[]): NewsMonth[] {
  const months: NewsMonth[] = [];
  for (const entry of entries) {
    const key = entry.date.slice(0, 7);
    let month = months.at(-1);
    if (!month || month.key !== key) {
      const label = formatMonthYear(entry.date);
      month = { key, label: label.charAt(0).toUpperCase() + label.slice(1), entries: [] };
      months.push(month);
    }
    month.entries.push(entry);
  }
  return months;
}
