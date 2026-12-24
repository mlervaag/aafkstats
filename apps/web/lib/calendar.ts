import { all, open } from "@aafkstats/db";
import { siteUrl } from "@/lib/site";

/**
 * Terminlista som kalender (iCalendar, RFC 5545).
 *
 * Kampene for året lå på sesongsiden, men avspark flyttes, og den som skrev dem
 * inn i sin egen kalender, fikk aldri vite det. Et abonnement henter fila på nytt
 * og retter seg selv, også med resultatet når kampen er spilt.
 */

export interface CalendarMatch {
  matchId: string;
  date: string;
  kickoff: string | null;
  status: string;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  homePens: number | null;
  awayPens: number | null;
  competition: string;
  round: number | null;
  venue: string | null;
}

/** Med pause og tillegg er en kamp ute av verden etter to timer. */
const DURATION_MINUTES = 120;

/**
 * Kampene i kalenderåret som er på vei, spilte og ikke spilte.
 *
 * Kalenderåret og ikke sesongen: cupen begynner året før finalen, og da ville
 * abonnementet dratt med seg hele fjoråret for én kamp i mars. Er terminlista
 * tom, står siste år med kamper. Et abonnement som svarer med ingenting, sletter
 * kampene hos dem som har det.
 */
export function loadCalendarMatches(): CalendarMatch[] {
  const db = open();
  try {
    return all<CalendarMatch>(
      db,
      `SELECT m.id AS matchId, m.match_date AS date, m.kickoff, m.status,
              coalesce(h.short_name, h.name) AS home, coalesce(a.short_name, a.name) AS away,
              -- Målene i ekstraomgangene føres for seg, men hører med i sluttresultatet.
              m.home_score + coalesce(m.home_et_score, 0) AS homeScore,
              m.away_score + coalesce(m.away_et_score, 0) AS awayScore,
              m.home_pens AS homePens, m.away_pens AS awayPens,
              m.competition_name AS competition,
              CASE WHEN m.round_derived THEN NULL ELSE m.round END AS round,
              m.venue_name AS venue
         FROM core_matches m
         JOIN core_clubs h ON h.id = m.home_club_id
         JOIN core_clubs a ON a.id = m.away_club_id
        WHERE substr(m.match_date, 1, 4) >= coalesce(
                (SELECT min(substr(match_date, 1, 4)) FROM core_matches WHERE status = 'scheduled'),
                (SELECT max(substr(match_date, 1, 4)) FROM core_matches))
        ORDER BY m.match_date, coalesce(m.kickoff, ''), m.id`,
    );
  } finally {
    db.close();
  }
}

const OSLO = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Norsk klokkeslett som tidspunkt. Sommertiden slås opp, så ingen `VTIMEZONE` trengs. */
export function osloTime(date: string, time: string): Date {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  const shown = Date.parse(`${OSLO.format(asUtc).replace(" ", "T")}:00Z`);
  return new Date(asUtc - (shown - asUtc));
}

const stamp = (at: Date) => `${at.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
const compactDate = (iso: string) => iso.replaceAll("-", "");

function dayAfter(iso: string): string {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

function escapeText(value: string): string {
  return value.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
}

/** Linjer over 75 oktetter brettes. Æ, ø og å er to oktetter og skal ikke deles. */
export function foldLine(line: string): string {
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  return [...out, current].join("\r\n");
}

function scoreText(match: CalendarMatch): string {
  if (match.homeScore === null || match.awayScore === null) return "";
  const pens = match.homePens !== null && match.awayPens !== null ? ` (${match.homePens}–${match.awayPens} på straffer)` : "";
  return ` ${match.homeScore}–${match.awayScore}${pens}`;
}

function eventLines(match: CalendarMatch, generatedAt: Date): string[] {
  const upcoming = match.status === "scheduled";
  const url = siteUrl(`/kamp/${match.matchId}`);
  const about = [
    `${match.competition}${match.round ? `, runde ${match.round}` : ""}`,
    ...(upcoming && !match.kickoff ? ["Dag og avspark er ikke endelig satt."] : []),
    url,
  ].join("\n");

  const when = match.kickoff
    ? [
        `DTSTART:${stamp(osloTime(match.date, match.kickoff))}`,
        `DTEND:${stamp(new Date(osloTime(match.date, match.kickoff).getTime() + DURATION_MINUTES * 60_000))}`,
      ]
    : [`DTSTART;VALUE=DATE:${compactDate(match.date)}`, `DTEND;VALUE=DATE:${compactDate(dayAfter(match.date))}`];

  return [
    "BEGIN:VEVENT",
    `UID:${match.matchId}@aafkarkivet.no`,
    `DTSTAMP:${stamp(generatedAt)}`,
    ...when,
    `SUMMARY:${escapeText(`${match.home} – ${match.away}${scoreText(match)}`)}`,
    ...(match.venue ? [`LOCATION:${escapeText(match.venue)}`] : []),
    `DESCRIPTION:${escapeText(about)}`,
    `URL:${url}`,
    `STATUS:${match.status === "cancelled" ? "CANCELLED" : upcoming && !match.kickoff ? "TENTATIVE" : "CONFIRMED"}`,
    // En kamp skal ikke gjøre leseren opptatt i jobbkalenderen.
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

export function buildCalendar(matches: CalendarMatch[], generatedAt: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AaFK-arkivet//Terminliste//NO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "NAME:AaFK",
    "X-WR-CALNAME:AaFK",
    "X-WR-TIMEZONE:Europe/Oslo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
    ...matches.flatMap((match) => eventLines(match, generatedAt)),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
