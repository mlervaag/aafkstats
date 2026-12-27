import { Fragment } from "react";
import { ContributionButton } from "@/components/ContributionButton";
import { GapNote } from "@/components/CoverageNote";
import { Drawer } from "@/components/contribute/Drawer";
import { loadMissingOverview } from "@/lib/missing";
import styles from "./Contribute.module.css";

const n = (value: number) => value.toLocaleString("nb-NO");

const FIELD_LABELS: Record<string, string> = {
  report: "Kampreferat",
  referee: "Dommer",
  attendance: "Tilskuertall",
  lineups: "Lagoppstilling",
  venue: "Bane",
  events: "Kamphendelser",
  score: "Resultat",
};

const COVERAGE_LABELS: Record<string, string> = {
  partial: "Runder mangler",
  unverified: "Omfanget er ukjent",
  isolated: "Kampene mangler rundenummer",
};

/** «formann.1968» blir «formann, 1968». Feltet er vervet og året, med punktum imellom. */
function conflictLabel(field: string): string {
  const [role, year] = field.split(".");
  return year ? `${role}, ${year}` : field;
}

/**
 * Hullene arkivet kjenner, uten et ferdig spørsmål til hvert av dem.
 *
 * Et hull som er fylt, forsvinner fra siden sammen med raden sin. Radene stod
 * tidligere på en egen side med innledning, tall og knapper til hver.
 */
export function ArchiveGaps() {
  const missing = loadMissingOverview();
  const { playersWithoutFile, filesWithoutMatches } = missing.identity;

  return (
    <section className={styles.section} id="mangler" aria-labelledby="mangler-tittel">
      <h2 id="mangler-tittel">Alt vi vet at mangler</h2>
      <p className={styles.lead}>
        At noe mangler, betyr ikke at det ikke skjedde. Det betyr at ingen kilde vi har funnet,
        sier noe om det.
      </p>
      <GapNote />

      {missing.historicalResults.total > 0 && (
        <Drawer title="Resultater uten sikker dato" count={`${n(missing.historicalResults.total)} resultater`}>
          <p className={styles.intro}>
            Kildene oppgir motstander og resultat, men ikke når eller hvor kampen ble spilt.
            Velg et år for å se dem.
          </p>
          <ul className={styles.years}>
            {missing.historicalResults.seasons.map((row) => (
              <li key={row.season}><a href={`/sesong/${row.season}`}>{row.season}<span>{row.results}</span></a></li>
            ))}
          </ul>
          <p className={styles.action}>
            <ContributionButton
              scope="archive" targetId="arkivet" title="Historisk resultat" kind="missing" variant="inline"
              prompt="Vet du datoen, banen eller hvem som var hjemmelag i en av disse kampene? Skriv sesongen, motstanderen og det du vet."
              label="Jeg vet noe om en av kampene"
            />
          </p>
        </Drawer>
      )}

      {missing.incompleteSeasons.length > 0 && (
        <Drawer title="Seriesesonger med kamper som mangler" count={`${missing.incompleteSeasons.length} ${missing.incompleteSeasons.length === 1 ? "sesong" : "sesonger"}`}>
          <ul className={styles.compact}>
            {missing.incompleteSeasons.map((row) => (
              <li key={`${row.season}-${row.competition}`}>
                <a href={row.url}>{row.season} {row.competition}</a>
                <span>
                  {COVERAGE_LABELS[row.coverage] ?? row.coverage}.{" "}
                  {row.expected === null ? `${row.played} kamper registrert` : `${row.played} av ${row.expected} kamper`}
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.action}>
            <ContributionButton
              scope="archive" targetId="arkivet" title="Sesongdekning" kind="missing" variant="inline"
              prompt="Kjenner du en kilde som har hele terminlista eller tabellen for en av disse sesongene? Skriv sesongen og hvor kilden finnes."
              label="Jeg kjenner en kilde"
            />
          </p>
        </Drawer>
      )}

      {missing.matchFields.length > 0 && (
        <Drawer title="Opplysninger som mangler på kampene" count={`${n(missing.playedMatches)} spilte kamper`}>
          <p className={styles.intro}>Tallet er hvor mange kamper som mangler opplysningen. Samme kamp kan mangle flere.</p>
          <dl className={styles.fields}>
            {missing.matchFields.map((gap) => (
              <div key={gap.field}><dt>{FIELD_LABELS[gap.field] ?? gap.field}</dt><dd>{n(gap.matches)}</dd></div>
            ))}
          </dl>
          <p className={styles.action}>
            <ContributionButton
              scope="archive" targetId="arkivet" title="Kampdetaljer" kind="missing" variant="inline"
              prompt="Hvilken kamp gjelder det, og hva vet du: tilskuertall, dommer, bane, lagoppstilling eller målscorere?"
              label="Jeg vet noe om en kamp"
            />
          </p>
        </Drawer>
      )}

      {missing.unresolvedPeople.people > 0 && (
        <Drawer title="Verv der kildene er uenige" count={`${missing.unresolvedPeople.people} ${missing.unresolvedPeople.people === 1 ? "person" : "personer"}`}>
          <p className={styles.intro}>Begge versjonene står på personens side, hver med sin kilde.</p>
          <ul className={styles.compact}>
            {missing.unresolvedPeople.items.map((person) => (
              <li key={person.id}><a href={person.url}>{person.name}</a><span>{person.fields.map(conflictLabel).join(" · ")}</span></li>
            ))}
          </ul>
          <p className={styles.action}>
            <ContributionButton
              scope="archive" targetId="arkivet" title="Uavklart verv" kind="correction" variant="inline"
              prompt="Hvem hadde vervet, og hvilken kilde viser det? Skriv personen, vervet og året."
              label="Jeg har en kilde som avgjør det"
            />
          </p>
        </Drawer>
      )}

      {playersWithoutFile.length + filesWithoutMatches.length > 0 && (
        <Drawer title="Spillere vi vet lite om" count={`${n(playersWithoutFile.length + filesWithoutMatches.length)} spillere`}>
          {playersWithoutFile.length > 0 && (
            <>
              <p className={styles.intro}>Kjent bare fra lagoppstillinger. Fødselsår, posisjon og fullt navn mangler.</p>
              <ul className={styles.compact}>
                {playersWithoutFile.map((player) => (
                  <li key={player.id}>
                    <a href={`/personer/${player.id}`}>{player.name}</a>
                    <span>
                      {player.appearances} {player.appearances === 1 ? "kamp" : "kamper"},{" "}
                      {player.firstSeason === player.lastSeason ? player.firstSeason : `${player.firstSeason}–${player.lastSeason}`}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {filesWithoutMatches.length > 0 && (
            <>
              <p className={styles.note}>Kjent som spillere, men arkivet finner ingen kamper med dem:</p>
              <ul className={styles.compact}>
                {filesWithoutMatches.map((person) => <li key={person.id}><a href={person.url}>{person.name}</a></li>)}
              </ul>
            </>
          )}
          <p className={styles.action}>
            <ContributionButton
              scope="archive" targetId="arkivet" title="Spiller uten personfil" kind="missing" variant="inline"
              prompt="Hva vet du om spilleren: fullt navn, fødselsår, posisjon eller draktnummer? Skriv hvem det gjelder og hvor opplysningen kommer fra."
              label="Jeg vet noe om en av dem"
            />
          </p>
        </Drawer>
      )}

      {missing.lineupReview.candidates > 0 && (
        <Drawer title="Lagoppstillinger uten kamp" count={`${missing.lineupReview.candidates} lag`}>
          <p className={styles.intro}>
            En maskin har lest lagene i gamle blader og bøker, men ikke funnet kampen de hører til.
            Årstallet er bare en pekepinn.
          </p>
          {missing.lineupReview.items.map((source) => (
            <Fragment key={source.sourceId}>
              <h3><a href={source.url}>{source.title}</a></h3>
              <ul className={styles.lineups}>
                {source.candidates.map((candidate) => (
                  <li key={candidate.id}>
                    <span>Side {candidate.page}{candidate.season === null ? "" : `, kanskje ${candidate.season}`}:</span>{" "}
                    {candidate.names.join(", ")}.{" "}
                    <ContributionButton
                      scope="archive" targetId="arkivet"
                      title={`Lagoppstilling i ${source.title}, side ${candidate.page} (${candidate.season ?? "ukjent år"})`}
                      kind="missing" variant="inline"
                      prompt={`Hvilken kamp er dette? Oppstillingen på side ${candidate.page} begynner med ${candidate.names.slice(0, 6).join(", ")}${candidate.names.length > 6 ? " …" : ""}`.slice(0, 300)}
                      label="Jeg kjenner igjen kampen"
                    />
                  </li>
                ))}
              </ul>
            </Fragment>
          ))}
        </Drawer>
      )}
    </section>
  );
}
