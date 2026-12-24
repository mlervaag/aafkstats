import { statSync } from "node:fs";
import { archivePath } from "@aafkstats/db";
import { buildCalendar, loadCalendarMatches } from "@/lib/calendar";

/** Skrives ferdig i bygget, som sidene: terminlista endres bare ved utrulling. */
export const dynamic = "force-static";

export function GET(): Response {
  return new Response(buildCalendar(loadCalendarMatches(), statSync(archivePath()).mtime), {
    headers: { "Content-Type": "text/calendar; charset=utf-8" },
  });
}
