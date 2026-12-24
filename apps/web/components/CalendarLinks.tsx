import { siteUrl } from "@/lib/site";

const PATH = "/terminliste.ics";

/**
 * Terminlista i leserens egen kalender.
 *
 * `webcal:` åpner kalenderen på iPhone, Mac og i Outlook. Google Kalender kjenner
 * ikke adressen og trenger sin egen lenke. Fila er for alle andre.
 */
export function CalendarLinks() {
  const feed = siteUrl(PATH).replace(/^https?:/, "webcal:");
  return (
    <p className="small muted">
      Få kampene i kalenderen: <a href={feed}>Apple og Outlook</a> ·{" "}
      <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed)}`}>Google</a> ·{" "}
      <a href={PATH} download>last ned</a>. Abonnementet følger med når avspark flyttes og resultatene kommer.
    </p>
  );
}
