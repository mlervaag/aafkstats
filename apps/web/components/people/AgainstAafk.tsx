import Link from "next/link";
import type { AgainstAafk as AgainstData } from "@aafkstats/query/services/against-aafk";
import { formatDateShort } from "@/lib/date";
import { againstSentence } from "@/lib/against-aafk";
import styles from "@/app/personer/People.module.css";

/**
 * «Mot AaFK» på spillersiden: kampene spilleren spilte mot klubben.
 *
 * Står bare når personfila har en kildeført periode i motstanderklubben. Kilden
 * vises under lista, fordi koblingen fra et navn i en motstanders oppstilling
 * til personen er det leseren bør kunne sjekke.
 */
export function AgainstAafk({ name, data }: { name: string; data: AgainstData }) {
  return (
    <section className={styles.section} id="mot-aafk">
      <div className={styles.sectionHeading}>
        <h2>Mot AaFK</h2>
        <span>{data.matches.length}</span>
      </div>
      <p>{againstSentence(name, data)}</p>
      <ol className={`${styles.transferList} ${styles.againstList}`}>
        {data.matches.map((m) => {
          const score = m.aafkScore === null || m.opponentScore === null
            ? null
            : m.isHome ? `${m.aafkScore}–${m.opponentScore}` : `${m.opponentScore}–${m.aafkScore}`;
          return (
            <li key={m.matchId}>
              <time dateTime={m.date}>{formatDateShort(m.date)}</time>
              <div className={styles.transferRoute}>
                <Link href={`/kamp/${m.matchId}`}>
                  {m.isHome ? `AaFK–${m.clubName}` : `${m.clubName}–AaFK`}{score ? ` ${score}` : ""}
                </Link>
                <span className={styles.transferKind}>
                  {m.role === "sub" ? "innbytter" : "startet"}
                  {m.goals > 0 ? ` · ${m.goals} mål` : ""}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <p className={`small muted ${styles.transferCaveat}`}>
        Motstandernes lagoppstillinger er registrert fra om lag 2000, og kampene kobles bare
        der en kilde viser at {name} var i klubben det året
        {data.sources.length > 0 ? (
          <> ({data.sources.map((url, i) => (
            <span key={url}>{i > 0 ? ", " : ""}<a href={url}>Wikipedia</a></span>
          ))})</>
        ) : null}.
      </p>
    </section>
  );
}
