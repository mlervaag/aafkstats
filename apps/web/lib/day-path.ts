/**
 * Adressen til «På denne dagen» for en dato: `/pa-denne-dagen/11-desember`.
 *
 * Datoen står med ord, ikke som `12-11`. Lenken leses av mennesker i en chat før
 * den åpnes, og «11-desember» sier hva den gjelder; `12-11` kan like gjerne
 * være 12. november.
 */

const MONTHS = [
  "januar", "februar", "mars", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "desember",
];

/** Dager i hver måned, med 29. februar: datoen finnes i arkivet, bare ikke hvert år. */
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** «12-11» → «11-desember». */
export function daySlug(monthDay: string): string {
  const [month, day] = monthDay.split("-").map(Number) as [number, number];
  return `${day}-${MONTHS[month - 1]}`;
}

/** «11-desember» → «12-11», eller null for noe som ikke er en dato. */
export function parseDaySlug(slug: string): string | null {
  const match = /^(\d{1,2})-([a-zæøå]+)$/.exec(slug);
  if (!match) return null;
  const day = Number(match[1]);
  const month = MONTHS.indexOf(match[2]!) + 1;
  if (month === 0 || day < 1 || day > DAYS[month - 1]!) return null;
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Stien til datoen. */
export function dayPath(monthDay: string): string {
  return `/pa-denne-dagen/${daySlug(monthDay)}`;
}

/** Alle årets datoer som «MM-DD», 29. februar med. */
export function allMonthDays(): string[] {
  return DAYS.flatMap((days, index) =>
    Array.from({ length: days }, (_, d) => `${String(index + 1).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`),
  );
}

/**
 * Datoen i år, som `getOnThisDay` regner fra.
 *
 * Bare kamper før datoen tas med, så en dato senere i år gir det samme som om
 * vi var der: kampene som er spilt. 29. februar flyttes til siste skuddår, så
 * datoen finnes.
 */
export function isoForMonthDay(monthDay: string, today: string): string {
  let year = Number(today.slice(0, 4));
  if (monthDay === "02-29") {
    while (!(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) year -= 1;
  }
  return `${year}-${monthDay}`;
}
