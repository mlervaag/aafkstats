import type { Metadata } from "next";
import { trackOnward } from "@/lib/analytics-attrs";
import { Fragment } from "react";
import Link from "next/link";
import { FEED_PATH } from "@/lib/feed";
import { pageMetadata } from "@/lib/metadata";
import { formatDayMonth } from "@/lib/date";
import { groupByMonth, linkNames, loadNews, uniqueNames, type NewsEntry } from "@/lib/nytt";
import { getPeople } from "@/lib/people";
import styles from "./Nytt.module.css";

const page = pageMetadata(
  "Nytt i arkivet",
  "Det som er lagt til, utvidet og rettet i AaFK-arkivet, med det nyeste først.",
  "/nytt",
  "website",
);

// Nyhetslesere finner strømmen selv når noen limer inn adressen til siden.
export const metadata: Metadata = {
  ...page,
  alternates: { ...page.alternates, types: { "application/atom+xml": FEED_PATH } },
};

// Linjene leses fra disk mens nettstedet bygges. Siden må derfor lages ferdig
// da: ved kjøring ligger ikke `content/nytt/` i funksjonsbunten.
export const dynamic = "force-static";

/**
 * Linjene fra den nyeste måneden som står åpne.
 *
 * Desember 2026 alene har nær 300. Den som følger med vil se de siste, og den som
 * leter etter noe eldre, vet omtrent hvilken måned det var.
 */
const OPEN = 25;

const REPO = "https://github.com/mlervaag/aafkstats";

/**
 * Hva som har kommet til i arkivet, måned for måned.
 *
 * Arkivet vokser i mange små steg, og ingen av de andre sidene viser når noe
 * kom inn. Her kan den som følger med se framdriften uten å lese PR-ene.
 */
export default function NewsPage() {
  const months = groupByMonth(loadNews());
  const names = uniqueNames(getPeople());
  return (
    <>
      <header className="page-intro">
        <p className="eyebrow">Prosjektet</p>
        <h1>Nytt i arkivet</h1>
        <p className="lede">
          Det som er lagt til, utvidet og rettet i arkivet, med det nyeste først.
        </p>
        <p className="small muted">Følg med i en <a href={FEED_PATH}>nyhetsleser (RSS)</a>.</p>
      </header>
      {months.map((month, index) => {
        const open = index === 0 ? month.entries.slice(0, OPEN) : [];
        const rest = month.entries.slice(open.length);
        return (
          <section className={styles.month} key={month.key} aria-labelledby={`maaned-${month.key}`}>
            <h2 id={`maaned-${month.key}`}>{month.label}</h2>
            {open.length > 0 ? <NewsList entries={open} names={names} /> : null}
            {rest.length > 0 ? (
              <details className="show-rest">
                <summary>{open.length > 0 ? `Vis ${rest.length} til fra ${month.label.toLowerCase()}` : `Vis ${rest.length} ${rest.length === 1 ? "endring" : "endringer"}`}</summary>
                <NewsList entries={rest} names={names} />
              </details>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

function NewsList({ entries, names }: { entries: NewsEntry[]; names: Map<string, string> }) {
  return (
    <ol className={styles.list}>
      {entries.map((entry, index) => (
        <li className={styles.entry} key={`${entry.date}-${entry.pr ?? "x"}-${index}`}>
          <time className={styles.date} dateTime={entry.date}>{formatDayMonth(entry.date)}</time>
          <p className={styles.text}>
            {/* Hele linja er lenken: den sier allerede hva som er nytt, og en
                egen «Se her»-lenke ville bare gjentatt den. */}
            {entry.link ? <Link className={styles.link} href={entry.link} {...trackOnward("news")}>{entry.text}</Link> : linkNames(entry.text, names).map((part, i) => (
              part.href ? <Link key={i} href={part.href} {...trackOnward("news")}>{part.text}</Link> : <Fragment key={i}>{part.text}</Fragment>
            ))}
            {entry.thanks ? <> <span className={styles.thanks}>Takk til {entry.thanks}.</span></> : null}
            {entry.pr ? (
              <>
                {" "}
                <a
                  className={styles.source}
                  href={`${REPO}/pull/${entry.pr}`}
                  title="Endringen på GitHub"
                >
                  #{entry.pr}
                </a>
              </>
            ) : null}
          </p>
        </li>
      ))}
    </ol>
  );
}
