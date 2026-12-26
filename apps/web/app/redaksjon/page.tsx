import type { Metadata } from "next";
import Link from "next/link";
import { getOpponentInsights } from "@aafkstats/query";
import { getMilestonesInSight, getPendingMilestones } from "@aafkstats/query/services/match-insights";
import { CopyButton } from "@/components/CopyButton";
import { nowInOslo } from "@/lib/date";
import { pageMetadata } from "@/lib/metadata";
import { preMatchScope } from "@/lib/pre-match";
import { loadPressMatches, milestoneFact, PRESS_CREDIT, pressCopyText, pressFacts, pressTitle, pressWhen, type PressFact } from "@/lib/press";
import { keepScores } from "@/lib/score";
import { CONTACT_EMAIL } from "@/lib/site";
import styles from "./Press.module.css";

const DESCRIPTION = "Fakta foran AaFKs neste kamper, klare til å kopiere: innbyrdes oppgjør, rekker, toppscorere og milepæler i sikte. Fritt å bruke med kreditering.";

export const metadata: Metadata = pageMetadata("For redaksjoner", DESCRIPTION, "/redaksjon", "website");

/** Som forsiden: en kamp er ikke den neste lenger når dagen er omme. */
export const revalidate = 3600;

const MATCHES = 2;

function FactList({ facts }: { facts: PressFact[] }) {
  return (
    <ul className={styles.facts}>
      {facts.map((fact) => (
        <li key={fact.text}>
          <div>
            <p>{keepScores(fact.text)}</p>
            <Link href={fact.href}>Se tallene i arkivet</Link>
          </div>
          <CopyButton text={pressCopyText([fact])} label="Kopier" name={`Kopier: ${fact.text}`} what="fact" />
        </li>
      ))}
    </ul>
  );
}

export default function PressPage() {
  const matches = loadPressMatches(nowInOslo().date, MATCHES);
  const pending = getPendingMilestones();
  // De nærmeste står allerede under kampen. Her står resten.
  const near = new Set(pending?.milestones.map((m) => `${m.kind}:${m.player.name}`));
  const inSight = (getMilestonesInSight()?.milestones ?? [])
    .filter((m) => !near.has(`${m.kind}:${m.player.name}`))
    .map((m) => milestoneFact(m, "/spillere"));

  return (
    <article>
      <header className="page-intro">
        <p className="eyebrow">Fritt å bruke med kreditering</p>
        <h1>For redaksjoner</h1>
        <p className="lede">
          Fakta foran AaFKs neste kamper, skrevet som hele setninger. Kopier det du trenger. Hver setning har lenke
          til siden der tallet kan etterprøves.
        </p>
      </header>

      {matches.length === 0 && (
        <p>Det står ingen kamper på terminlista nå. Tallene mot hvert lag finner du under <Link href="/motstandere">motstanderne</Link>.</p>
      )}
      {matches.map((match) => {
        const insights = getOpponentInsights(match.opponentClubId);
        const facts = pressFacts(match, insights, pending?.matchId === match.matchId ? pending.milestones : []);
        const title = pressTitle(match);
        return (
          <section key={match.matchId} className="content-section" aria-labelledby={match.matchId}>
            <h2 id={match.matchId}><Link href={`/kamp/${match.matchId}`}>{title}</Link></h2>
            <p className={styles.when}>{pressWhen(match)}</p>
            <FactList facts={facts} />
            <CopyButton
              text={pressCopyText(facts, `${title} · ${pressWhen(match)}`)}
              label={`Kopier alt om ${title}`}
              what="all"
              primary
            />
            <p className={styles.note}>
              {preMatchScope(match.opponent, insights.counted)} En kamp avgjort på straffer teller som uavgjort.
              {insights.firstSeason !== null && insights.firstSeason < 1950 ? " Før 1950 mangler arkivet en del kamper." : ""}
            </p>
          </section>
        );
      })}

      {inSight.length > 0 && (
        <section className="content-section" aria-labelledby="milepeler">
          <h2 id="milepeler">Milepæler lenger fram</h2>
          <p className={styles.when}>Spillere som er høyst ti kamper eller fem mål unna et rundt tall, regnet før neste kamp.</p>
          <FactList facts={inSight} />
        </section>
      )}

      <section className="content-section" aria-labelledby="kreditering">
        <h2 id="kreditering">Slik krediterer du</h2>
        <div className={styles.credit}>
          <strong>{PRESS_CREDIT}</strong>
          <CopyButton text={PRESS_CREDIT} label="Kopier" name="Kopier krediteringen" what="credit" />
        </div>
        <div className="prose">
          <p>
            Faktaene og setningene på denne siden kan brukes uten å spørre. Vi setter pris på en lenke til siden tallet
            står på. Det samme gjelder arkivets egne tekster, som <Link href="/historier">historiene</Link>, som har
            lisensen CC BY 4.0.
          </p>
          <p>
            Avissider og bilder vi lenker til, tilhører dem som ga dem ut. Skal du hente ut hele lister eller store
            deler av datasettet, gjelder også <Link href="/data#lisens-og-rettigheter">vilkårene til kildene</Link>.
          </p>
          <p>
            Arkivet drives av supportere og er ikke en del av klubben. Nederst på hver kampside står kildene, og hva
            de eventuelt er uenige om. Finner du en feil, vil vi gjerne vite det: <Link href="/bidra">meld den inn her</Link>.
            Trenger du noe som ikke står på siden, <a href={`mailto:${CONTACT_EMAIL}`}>spør oss</a>.
          </p>
        </div>
      </section>

      <section className="content-section" aria-labelledby="mer">
        <h2 id="mer">Mer å hente</h2>
        <ul className="prose">
          <li><Link href="/rekorder">Rekordene</Link>: største seire, lengste rekker, flest kamper og mål. Hver rekord har egen adresse.</li>
          <li><Link href="/motstandere">Motstanderne</Link>: alle oppgjør mot ett lag, tiår for tiår.</li>
          <li><Link href="/spillere">Spillerne</Link>: kamper og mål sesong for sesong.</li>
          <li><a href="/terminliste.ics">Terminlista som kalender</a>, som følger med når avspark flyttes.</li>
          <li><Link href="/utviklere">API og MCP</Link>, for den som vil hente tallene maskinelt.</li>
        </ul>
      </section>
    </article>
  );
}
