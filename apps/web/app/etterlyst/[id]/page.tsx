import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { ContributionButton } from "@/components/ContributionButton";
import { ShareButton } from "@/components/ShareButton";
import { pageMetadata } from "@/lib/metadata";
import { loadWanted, loadWantedAsk } from "@/lib/wanted";
import styles from "../Etterlyst.module.css";

/**
 * Ett spørsmål, med egen adresse og eget delingsbilde.
 *
 * Det er denne siden som deles. Den skal kunne åpnes av en som aldri har hørt
 * om arkivet, fra en lenke i en supportergruppe, og la hen svare uten å lete.
 */
export function generateStaticParams(): { id: string }[] {
  return loadWanted().asks.map((ask) => ({ id: ask.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const ask = loadWantedAsk(id);
  if (!ask) return pageMetadata("Hjelp arkivet", "Spørsmål AaFK-arkivet ikke kan svare på selv.", "/bidra", "website");
  return pageMetadata(ask.question, `${ask.context} Vet du svaret? Ingen konto trengs.`, `/etterlyst/${id}`, "article");
}

export default async function WantedAskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ask = loadWantedAsk(id);
  // Et spørsmål som er besvart, finnes ikke lenger. En delt lenke skal ende på
  // lista over det som fortsatt etterlyses, ikke på en 404.
  if (!ask) permanentRedirect("/bidra#sporsmal");

  const others = loadWanted().asks.filter((other) => other.id !== ask.id && other.group === ask.group).slice(0, 5);

  return (
    <article className={styles.single}>
      <nav className="small" aria-label="Brødsmuler"><Link href="/bidra#sporsmal">Hjelp arkivet</Link></nav>
      <header>
        <p className="eyebrow">{ask.group === "trenerbytte" ? "Trenerbytte" : "Målscorer"} · {ask.year}</p>
        <h1 className={styles.singleQuestion}>{ask.question}</h1>
        <p className={styles.context}>{ask.context}</p>
      </header>
      <p>
        Arkivet har ikke svaret. Ett navn eller én dato er nok, og du trenger ingen konto. Svaret
        kontrolleres mot kildene før arkivet endres.
      </p>
      <div className={styles.singleActions}>
        <ContributionButton
          scope={ask.scope}
          targetId={ask.targetId}
          title={ask.formTitle}
          kind="missing"
          prompt={`${ask.question} ${ask.group === "trenerbytte" ? ask.context : ""}`.trim()}
          label="Jeg vet svaret"
        />
        <ShareButton path={`/etterlyst/${ask.id}`} title={ask.question} text={ask.context} label="Del spørsmålet" />
        <Link href={ask.href}>{ask.group === "trenerbytte" ? "Se trenerne" : "Se kampen"}</Link>
      </div>

      {others.length > 0 && (
        <section className={styles.more} aria-labelledby="flere">
          <div className={styles.groupHeading}>
            <h2 id="flere">Flere etterlysninger</h2>
            <Link href="/bidra#sporsmal" className="small">Se alle</Link>
          </div>
          <ul className={styles.list}>
            {others.map((other) => (
              <li key={other.id} className={styles.item}>
                <p className={styles.question}><Link href={`/etterlyst/${other.id}`}>{other.question}</Link></p>
                <p className={styles.context}>{other.context}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
