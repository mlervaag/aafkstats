import Link from "next/link";
import type { MatchAccount as Account } from "@/lib/match-accounts";
import { trackOnward } from "@/lib/analytics-attrs";
import { keepScores } from "@/lib/score";
import { Inline } from "./Inline";
import styles from "./MatchAccount.module.css";

/**
 * Kampen fortalt med arkivets egne ord.
 *
 * Skal ikke forveksles med avisreferatet (`MatchReferat`), som er avisas tekst og
 * settes som et utklipp. Omtalen er vanlig brødtekst, og linja under sier hvem som
 * har skrevet den og hva den bygger på.
 */
export function MatchAccount({ account }: { account: Account | undefined }) {
  if (!account) return null;
  return (
    <section id="omtale" aria-labelledby="omtale-tittel" className={styles.account}>
      <h2 id="omtale-tittel">{keepScores(account.title)}</h2>
      {account.paragraphs.map((paragraph, index) => <p key={index}><Inline text={paragraph} /></p>)}
      {account.gap && <p className="small muted"><Inline text={account.gap} /></p>}
      <p className={`small muted ${styles.sources}`}>
        Skrevet for arkivet ut fra kampdataene. {account.sources.length === 1 ? "Kilde" : "Kilder"}:{" "}
        {account.sources.map((source, index) => (
          <span key={source.name}>
            {index === 0 ? null : index === account.sources.length - 1 ? " og " : ", "}
            {"url" in source
              ? <a href={source.url} rel="noreferrer" {...(source.url.startsWith("https://www.nb.no/") ? trackOnward("newspaper") : {})}>{source.name}</a>
              : <Link href={`/kilder/${source.sourceId}`}>{source.name}{source.pages ? `, s. ${source.pages}` : ""}</Link>}
          </span>
        ))}
        .
      </p>
    </section>
  );
}
