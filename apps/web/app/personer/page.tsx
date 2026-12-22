import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";
import { JsonLd } from "@/components/JsonLd";
import { collectionJsonLd } from "@/lib/jsonld";
import { ArchiveTabs } from "@/components/ArchiveTabs";
import { PeopleDirectory } from "@/components/people/PeopleDirectory";
import { getPeople, getPersonRoles, getReportedAppearances } from "@/lib/people";
import { derivedAsSummaries } from "@/lib/derived-players";
import { contributionIssueUrl } from "@/lib/contribution-links";
import { getPlayerIndex } from "@/lib/player-register";
import Link from "next/link";
import styles from "./People.module.css";

export const metadata: Metadata = pageMetadata(
  "Personer",
  "Søk i spillere, trenere, ledere, styremedlemmer og æresmedlemmer i AaFK-arkivet.",
  "/personer",
  "website",
);

export default function PeoplePage() {
  // Registeret valgte før på «har noen skrevet en personfil», ikke på hva
  // arkivet vet. Klubbens toppscorer gjennom 2010-tallet sto derfor ikke i
  // lista i det hele tatt, mens over halvparten av oppføringene var folk uten
  // en eneste kamp. Begge slag hører hjemme her.
  // Kamptallene fra spillerindeksen, så registeret sier det samme som
  // spillersiden personen lenker til.
  const stats = new Map(getPlayerIndex().map((entry) => [entry.id, entry]));
  const reported = getReportedAppearances();
  const people = [...getPeople(), ...derivedAsSummaries()]
    .map((person) => {
      const entry = stats.get(person.id);
      return {
        ...person,
        played: entry?.played ?? 0,
        goals: entry?.goals ?? 0,
        firstPlayed: entry?.firstSeason ?? null,
        lastPlayed: entry?.lastSeason ?? null,
        reported: reported.get(person.id) ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "nb"));
  const roles = getPersonRoles();
  const players = people.filter((person) => person.played > 0).length;
  const organization = new Set(roles.filter((role) => role.category !== "player").map((role) => role.person_id)).size;

  return (
    <article>
      <JsonLd
        data={collectionJsonLd({
          name: "Personer i AaFK-arkivet",
          description: "Søk i spillere, trenere, ledere, styremedlemmer og æresmedlemmer i AaFK-arkivet.",
          path: "/personer",
          size: people.length,
        })}
      />
      <header className={`page-header ${styles.header}`}>
        <div>
          <p className="eyebrow">Klubben</p>
          <h1>Personer</h1>
          <p className="lead">
            Spillere, trenere og menneskene som har bygget klubben utenfor banen. Hver
            rolle er knyttet til perioden og publikasjonen som dokumenterer den. Spillere
            arkivet bare kjenner fra lagoppstillingene, står også her, med det
            kampene viser.
          </p>
          <p className={styles.toPlayers}>
            Leter du etter en spiller? <Link href="/spillere">Spillerne</Link> har sin egen
            side, med hvem som spilte når og hvem som har flest kamper og mål.
          </p>
        </div>
        <dl className={styles.summary}>
          <div><dt>Personer</dt><dd>{people.length}</dd></div>
          <div><dt>Har spilt</dt><dd>{players}</dd></div>
          <div><dt>I organisasjonen</dt><dd>{organization}</dd></div>
        </dl>
      </header>

      <ArchiveTabs current="/personer" />

      <PeopleDirectory people={people} />

      {/* Registeret hadde ingen vei inn for en person som manglet helt. Personsidene
          har «Bidra»-knapp, men den som ikke har en side, har heller ingen knapp. */}
      <section className="content-section prose-stack">
        <h2>Mangler noen?</h2>
        <p>
          En person får en oppføring her når det er noe å si om henne eller ham: et verv, en
          trenerperiode, en skrivemåte av navnet som må knyttes til riktig person, eller et
          draktnummer. En spiller som bare står som et navn i en lagoppstilling, teller
          allerede med i kampstatistikken uten å ha en oppføring.
        </p>
        <a className="button-link" href={contributionIssueUrl("manglende-person")}>
          Meld en person som mangler
        </a>
      </section>
    </article>
  );
}

