import type { Metadata } from "next";
import Link from "next/link";
import { ContributionButton } from "@/components/ContributionButton";
import { ShareButton } from "@/components/ShareButton";
import { pageMetadata } from "@/lib/metadata";
import { loadWanted, withoutScorersPrompt, type WantedAsk } from "@/lib/wanted";
import styles from "./Etterlyst.module.css";

export const metadata: Metadata = pageMetadata(
  "Etterlyst",
  "Konkrete spørsmål AaFK-arkivet ikke kan svare på: målscorere vi bare kjenner etternavnet til, og trenerbytter uten dato. Vet du svaret?",
  "/etterlyst",
  "website",
);

const nf = new Intl.NumberFormat("nb-NO");

function AskRow({ ask }: { ask: WantedAsk }) {
  return (
    <li className={styles.item}>
      <p className={styles.question}><Link href={`/etterlyst/${ask.id}`}>{ask.question}</Link></p>
      <p className={styles.context}>{ask.context}</p>
      <div className={styles.actions}>
        <ContributionButton
          scope={ask.scope}
          targetId={ask.targetId}
          title={ask.formTitle}
          kind="missing"
          variant="inline"
          prompt={`${ask.question} ${ask.group === "trenerbytte" ? ask.context : ""}`.trim()}
          label="Jeg vet svaret"
        />
        <ShareButton path={`/etterlyst/${ask.id}`} title={ask.question} text={ask.context} />
        <Link href={ask.href}>{ask.group === "trenerbytte" ? "Se trenerne" : "Se kampen"}</Link>
      </div>
    </li>
  );
}

/**
 * Alt arkivet etterlyser, med det nyeste først. Et spørsmål om en kamp fra i
 * fjor har flere som kan svare enn et fra 1920, og bør stå der folk ser det.
 */
export default function WantedPage() {
  const { asks, withoutScorers } = loadWanted();
  const scorers = asks.filter((ask) => ask.group === "malscorer");
  const coaches = asks.filter((ask) => ask.group === "trenerbytte");
  const byDecade = new Map<number, typeof withoutScorers>();
  for (const match of withoutScorers) {
    const decade = Math.floor(Number(match.date.slice(0, 4)) / 10) * 10;
    byDecade.set(decade, [...(byDecade.get(decade) ?? []), match]);
  }

  return (
    <article>
      <header className="page-header">
        <p className="eyebrow">Hjelp arkivet</p>
        <h1>Etterlyst</h1>
        <p className={styles.lead}>
          Dette er hull arkivet vet om, men ikke kan fylle selv. Ett navn eller én dato er nok.
          Vet du svaret, trykk «Jeg vet svaret». Du trenger ingen konto. Kjenner du noen som
          kan vite det, del spørsmålet med dem.
        </p>
        <p className="small muted">
          Svarene kontrolleres mot kildene før arkivet endres. Oppgir du navnet ditt, takker
          vi deg på siden det gjelder og i <Link href="/nytt">Nytt i arkivet</Link>. Vil du
          heller lete i gamle aviser, har <Link href="/mangler">kontrollkøen</Link> konkrete
          saker med kilden klar.
        </p>
      </header>

      {scorers.length > 0 && (
        <section aria-labelledby="malscorere">
          <div className={styles.groupHeading}>
            <h2 id="malscorere">Målscorere</h2>
            <span>{nf.format(scorers.length)} mål</span>
          </div>
          <p className={styles.groupIntro}>
            Mål der kilden bare gir etternavnet, eller ikke noe navn i det hele tatt.
          </p>
          <ol className={styles.list}>
            {scorers.map((ask) => <AskRow key={ask.id} ask={ask} />)}
          </ol>
        </section>
      )}

      {coaches.length > 0 && (
        <section aria-labelledby="trenerbytter">
          <div className={styles.groupHeading}>
            <h2 id="trenerbytter">Trenerbytter</h2>
            <span>{coaches.length} sesonger</span>
          </div>
          <p className={styles.groupIntro}>
            Sesonger der AaFK hadde to eller tre trenere uten at arkivet vet når de byttet. Til da
            står kampene ikke på noen av dem.
          </p>
          <ol className={styles.list}>
            {coaches.map((ask) => <AskRow key={ask.id} ask={ask} />)}
          </ol>
        </section>
      )}

      {withoutScorers.length > 0 && (
        <section aria-labelledby="uten-malscorere">
          <div className={styles.groupHeading}>
            <h2 id="uten-malscorere">Kamper med ukjente målscorere</h2>
            <span>{nf.format(withoutScorers.length)} kamper</span>
          </div>
          <p className={styles.groupIntro}>
            AaFK scoret, men arkivet vet ikke hvem, eller kjenner bare noen av målscorerne.
            Svaret står oftest i et avisreferat fra dagen etter.
          </p>
          <div className={styles.decades}>
            {[...byDecade].map(([decade, matches], index) => (
              <details key={decade} open={index === 0}>
                <summary>{decade}-tallet <span>{matches.length} {matches.length === 1 ? "kamp" : "kamper"}</span></summary>
                <ul className={styles.compact}>
                  {matches.map((match) => (
                    <li key={match.matchId}>
                      <Link href={`/kamp/${match.matchId}`}>{match.context}</Link>
                      {match.missing < match.goals && (
                        <span className={styles.partial}> {match.missing} av {match.goals} mål mangler</span>
                      )}{" "}
                      <ContributionButton
                        scope="match"
                        targetId={match.matchId}
                        title={match.context}
                        kind="missing"
                        variant="inline"
                        prompt={withoutScorersPrompt(match.goals, match.missing)}
                        label="Vet du?"
                      />
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
