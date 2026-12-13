import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/metadata";
import { getPeople, getPersonRoles } from "@/lib/people";
import { derivedAsSummaries } from "@/lib/derived-players";
import { getHomeVenues } from "@/lib/venues";
import { loadStories } from "@/lib/stories";
import { getCoachOverview } from "@aafkstats/query/services/coach-matches";
import styles from "./Club.module.css";

export const metadata: Metadata = pageMetadata(
  "Klubben",
  "Personer, organisasjon og hjemmebaner i Aalesunds Fotballklubbs historie.",
  "/klubben",
  "website",
);

export default function ClubPage() {
  // Samme telling som personregisteret: personfilene pluss spillerne arkivet bare
  // kjenner fra lagoppstillingene. Sto som 552 her og 793 ett klikk lenger inn.
  const people = [...getPeople(), ...derivedAsSummaries()];
  const roles = getPersonRoles();
  const venues = getHomeVenues();
  const milestones = venues.reduce((sum, venue) => sum + venue.events.length, 0);
  const coaches = new Set(getCoachOverview().spells.flatMap((spell) => (spell.personId ? [spell.personId] : []))).size;

  return (
    <article>
      <header className="page-intro">
        <h1>Klubben</h1>
        <p className="lede">
          Gå inn i personregisteret, følg ledelse og verv gjennom historien, eller se banene
          klubben har kalt hjemme. Hver opplysning viser til kilden den bygger på.
        </p>
      </header>

      {/* Historien står over registrene: den er inngangen for den som ikke vet hva hen leter etter. */}
      <Link className={styles.story} href="/historie">
        <span className={styles.storyYears}>1914–i dag</span>
        <span className={styles.storyTitle}>Klubbens historie</span>
        <span className={styles.storyText}>
          Fra kretsfotball på Nørvebana til to norgesmesterskap, i fem kapitler og én linje over hundre år.
        </span>
        <span className={styles.storyArrow} aria-hidden="true">→</span>
      </Link>
      <Link className={styles.story} href="/historier">
        <span className={styles.storyYears}>{loadStories().length} historier</span>
        <span className={styles.storyTitle}>Historier fra arkivet</span>
        <span className={styles.storyText}>
          Enkeltsesonger og rekker av kamper fortalt i dybden, med tallene kontrollert mot kampene.
        </span>
        <span className={styles.storyArrow} aria-hidden="true">→</span>
      </Link>

      <nav className={styles.grid} aria-label="Utforsk klubben">
        <Link className={styles.entry} href="/personer">
          <span className={styles.index}>01</span>
          <h2>Personer</h2>
          <p>Spillere, trenere, ledere, styremedlemmer, stiftere og æresmedlemmer.</p>
          <dl><div><dt>Registrert</dt><dd>{people.length}</dd></div></dl>
        </Link>
        <Link className={styles.entry} href="/trenere">
          <span className={styles.index}>02</span>
          <h2>Hovedtrenere</h2>
          <p>Alle som har ledet A-laget siden 1950, med kamper, seire og tap og hvor tallene kommer fra.</p>
          <dl><div><dt>Trenere med kamper</dt><dd>{coaches}</dd></div></dl>
        </Link>
        <Link className={styles.entry} href="/organisasjon">
          <span className={styles.index}>03</span>
          <h2>Organisasjon</h2>
          <p>Klubbens øverste ledere, styreverv, drift, sportslig apparat og heder – organisert etter hva du vil følge.</p>
          <dl><div><dt>Kildeførte verv</dt><dd>{roles.length}</dd></div></dl>
        </Link>
        <Link className={styles.entry} href="/hjemmebaner">
          <span className={styles.index}>04</span>
          <h2>Hjemmebaner</h2>
          <p>Nørvebana, Aksla, Kråmyra og Color Line med perioder, dekke og milepæler.</p>
          <dl><div><dt>Kildeførte milepæler</dt><dd>{milestones}</dd></div></dl>
        </Link>

      </nav>

      <p className={`${styles.note} muted`}>
        Tomme perioder betyr at arkivet mangler en kilde, ikke at klubben manglet en person,
        et verv eller en hjemmebane.
      </p>
    </article>
  );
}
