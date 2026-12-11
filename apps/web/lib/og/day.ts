import { getOnThisDay, type OnThisDay } from "@aafkstats/query";
import { formatDayMonth, nowInOslo } from "@/lib/date";
import { isoForMonthDay, parseDaySlug } from "@/lib/day-path";

/** «På denne dagen» for en adresse som `11-desember`, eller null for en ugyldig dato. */
export function loadDay(slug: string): { monthDay: string; iso: string; day: OnThisDay | null } | null {
  const monthDay = parseDaySlug(slug);
  if (!monthDay) return null;
  const iso = isoForMonthDay(monthDay, nowInOslo().date);
  return { monthDay, iso, day: getOnThisDay(iso) };
}

/** Én setning om datoen, til beskrivelse, ingress og alt-tekst. */
export function dayDescription(day: OnThisDay | null, iso: string): string {
  const label = formatDayMonth(iso);
  if (!day) return `AaFK har ikke spilt på ${label} eller i uka rundt, så langt arkivet vet.`;
  const where = day.scope === "day" ? `på ${label}` : `i uka rundt ${label}`;
  const { counting } = day;
  const record = counting.played > 0
    ? `: ${counting.wins} ${counting.wins === 1 ? "seier" : "seire"}, ${counting.draws} uavgjort og ${counting.losses} tap${counting.played < day.total ? " i de tellende" : ""}`
    : "";
  return `AaFK har spilt ${day.total} ${day.total === 1 ? "kamp" : "kamper"} ${where}${record}.`;
}
