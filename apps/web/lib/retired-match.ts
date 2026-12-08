/**
 * Gamle kampadresser som ikke lenger treffer en kamp.
 *
 * Adressen til en kamp er dato pluss de to klubbenes id-er. Begge deler endrer
 * seg: en klubb ført to ganger slås sammen («haugesund» ble «fk-haugesund»), og
 * en kamp flyttes en dag av hensyn til TV. Den gamle adressen er da allerede
 * delt, lenket og indeksert, og ga 404. Viderekoblingene ble ført for hånd i
 * `next.config.mjs` etter hvert som Search Console meldte dem — sju stykker,
 * mens historikken hadde 45.
 *
 * Her utledes målet i stedet. Datoen i adressen er nesten alltid riktig, og
 * AaFK spiller ikke to kamper samme dag, så datoen alene peker ut kampen. Da
 * trengs ingen liste som noen må huske å føre når en klubb bytter id.
 *
 * Funksjonen er ren og kjenner ikke databasen: den får kampindeksen inn.
 */

export interface MatchIdEntry {
  matchId: string;
  date: string;
}

/** Hvor langt en kamp kan være flyttet og fortsatt regnes som den samme. */
const MOVED_WITHIN_DAYS = 3;

const ID_PATTERN = /^(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)$/;

/** Ord som står i nesten alle klubb-id-er og derfor ikke skiller noen kamp fra en annen. */
const COMMON_TOKENS = new Set(["aalesunds", "fk", "il", "sk", "bk", "ik", "fotball"]);

/**
 * Adressen slik den skulle vært skrevet.
 *
 * En lenke limt inn i løpende tekst får ofte med seg tegnet etter — arkivet har
 * hatt besøk på en kampadresse som sluttet på kolon. Det som står etter siste
 * bokstav eller siffer er aldri en del av en kamp-id.
 */
function normalise(requested: string): string {
  let id = requested;
  try {
    id = decodeURIComponent(requested);
  } catch {
    // En ugyldig prosentkoding er ikke en kamp. Resten av funksjonen avviser den.
  }
  return id.trim().toLowerCase().replace(/[^a-z0-9]+$/, "");
}

function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
}

function distinctiveTokens(teams: string): Set<string> {
  return new Set(teams.split("-").filter((token) => token !== "" && !COMMON_TOKENS.has(token)));
}

function sharedTokens(a: string, b: string): number {
  const other = distinctiveTokens(b);
  let shared = 0;
  for (const token of distinctiveTokens(a)) if (other.has(token)) shared += 1;
  return shared;
}

/**
 * Kampen en utgått adresse gjaldt, eller `null` når det ikke finnes ett sikkert svar.
 *
 * Tre spørsmål, i rekkefølge:
 *
 *   1. Er det bare skrivemåten? Da finnes id-en når avsluttende tegn er fjernet.
 *   2. Ble det spilt én kamp den dagen? Da er det den, uansett hva klubben het
 *      i adressen. Er det flere, avgjør klubbnavnet — og bare når ett av dem
 *      peker seg ut.
 *   3. Finnes de samme to lagene én gang innen noen dager? Da er kampen flyttet.
 *
 * Et usikkert svar er verre enn 404: en permanent viderekobling til feil kamp
 * blir stående hos søkemotorene. Derfor gir alt annet `null`.
 */
export function resolveRetiredMatchId(requested: string, index: readonly MatchIdEntry[]): string | null {
  const id = normalise(requested);
  if (id !== requested && index.some((entry) => entry.matchId === id)) return id;

  const parsed = ID_PATTERN.exec(id);
  if (!parsed) return null;
  const date = parsed[1]!;
  const teams = parsed[2]!;
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return null;

  const sameDay = index.filter((entry) => entry.date === date);
  if (sameDay.length === 1) return sameDay[0]!.matchId;
  if (sameDay.length > 1) {
    const ranked = sameDay
      .map((entry) => ({ entry, shared: sharedTokens(teams, entry.matchId.slice(date.length + 1)) }))
      .sort((a, b) => b.shared - a.shared);
    const best = ranked[0]!;
    const second = ranked[1]!;
    return best.shared > 0 && best.shared > second.shared ? best.entry.matchId : null;
  }

  const moved = index.filter(
    (entry) =>
      entry.matchId.slice(entry.date.length + 1) === teams
      && daysBetween(entry.date, date) <= MOVED_WITHIN_DAYS,
  );
  return moved.length === 1 ? moved[0]!.matchId : null;
}
