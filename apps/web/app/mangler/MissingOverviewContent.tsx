import { HelpTabs } from "@/components/HelpTabs";
import { ContributionButton } from "@/components/ContributionButton";
import { loadMissingOverview } from "@/lib/missing";
import styles from "./Missing.module.css";
import { SectionIndex } from "@/components/SectionIndex";

const FIELD_LABELS: Record<string, string> = {
  report: "Kampreferat",
  referee: "Dommer",
  attendance: "Tilskuertall",
  lineups: "Lagoppstilling",
  venue: "Bane",
  events: "Kamphendelser",
  score: "Resultat",
};

function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}
/** «formann.1968» blir «formann, 1968». Feltet er vervet og året, med punktum imellom. */
function conflictLabel(field: string): string {
  const [role, year] = field.split(".");
  return year ? `${role}, ${year}` : field;
}

const COVERAGE_LABELS: Record<string, string> = {
  partial: "Runder mangler",
  unverified: "Omfanget er ukjent",
  isolated: "Kampene mangler rundenummer",
};

/**
 * Køen er tom, og det skal siden si.
 *
 * Uten dette rendret hver seksjon ubetinget. En tømt kø ble til «0 verv hos 0
 * personer har motstridende kildeopplysninger» over en tom liste, med en knapp
 * som ba om hjelp til ingenting. På en side som finnes for å vise hva som
 * gjenstår, leses det som en feil framfor som det det er: at jobben er gjort.
 *
 * Seksjonen blir stående med overskriften sin. Å la den forsvinne ville gjort
 * det umulig å se forskjell på «ingenting igjen her» og «denne køen finnes ikke».
 */
function Done({ children }: { children: React.ReactNode }) {
  return <p className="muted">{children}</p>;
}

function candidateContext(title: string, page: string, season: number | null): string {
  const year = season === null ? "ukjent år" : String(season);
  return `Lagoppstilling i ${title}, side ${page} (${year})`;
}

export function MissingOverviewContent() {
  const missing = loadMissingOverview();

  return (
    <>
      <header className="page-intro">
        <p className="eyebrow">Arkivets arbeidskø</p>
        <h1>Hva mangler i AaFK-arkivet?</h1>
        <p className="lede">
          Kjente hull og uenigheter i arkivet, sortert etter hva som mangler. Har du en
          kilde, et programblad eller et minne som kan fylle et av dem, kan du melde det
          fra saken det gjelder.
        </p>
      </header>
      <HelpTabs current="/mangler/oversikt" />

      <section className={styles.principle} aria-labelledby="mangler-betyr">
        <h2 id="mangler-betyr">«Mangler» betyr ikke «skjedde ikke»</h2>
        <p>
          Det betyr at arkivet ikke har nok dokumentasjon ennå. Maskinelle funn blir
          stående som kandidater, og kilder som er uenige får være uenige til et
          menneske kan kontrollere dem. Ingen oppgave her løses ved å gjette.
        </p>
      </section>

      <p className="prose muted">
        Kontrollsakene er små oppgaver som kan løses én for én. Hele arbeidskøen viser også
        større hull, ufullstendige sesonger og kildekonflikter.
      </p>

      <SectionIndex
        label="Gå til en del av arbeidskøen"
        sections={[
          { id: "historiske-resultater", label: "Historiske resultater", count: missing.historicalResults.total },
          { id: "sesongdekning", label: "Ufullstendige sesonger", count: missing.incompleteSeasons.length },
          { id: "kampdetaljer", label: "Kampdetaljer", count: missing.matchFields.reduce((sum, gap) => sum + gap.matches, 0) },
          { id: "personkonflikter", label: "Historiske verv", count: missing.unresolvedPeople.conflicts },
          { id: "identitet", label: "Personidentitet", count: missing.identity.playersWithoutFile.length + missing.identity.filesWithoutMatches.length },
          { id: "kildekontroll", label: "Kildekontroll", count: missing.lineupReview.candidates },
        ]}
      />

      <dl className={styles.summary} aria-label="Arbeidskø i tall">
        <div>
          <dt>Historiske resultater å identifisere</dt>
          <dd>{missing.historicalResults.total}</dd>
        </div>
        <div>
          <dt>Personer med uavklart kildekonflikt</dt>
          <dd>{missing.unresolvedPeople.people}</dd>
        </div>
        <div>
          <dt>Lagoppstillingskandidater å kontrollere</dt>
          <dd>{missing.lineupReview.candidates}</dd>
        </div>
      </dl>

      <section className={styles.section} id="historiske-resultater">
        <div className={styles.sectionHeader}>
          <div>
            <p className="eyebrow">Eldre AaFK</p>
            <h2>Finn datoen bak et resultat</h2>
          </div>
          <p>
            Disse resultatene står i historiske kilder, men mangler sikker dato,
            hjemme–borte-status eller annen informasjon som trengs for å bli en
            kanonisk kamp. Sesongsiden viser hvert resultat og den konkrete kilden.
          </p>
        </div>
        {missing.historicalResults.total === 0 ? (
          <Done>
            Alle kildedokumenterte resultater er identifisert og knyttet til en kamp.
          </Done>
        ) : (
          <>
            <ul className={styles.yearList}>
              {missing.historicalResults.seasons.map((row) => (
                <li key={row.season}>
                  <a href={`/sesong/${row.season}`}>
                    <strong>{row.season}</strong>
                    <span>{row.results}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className={styles.actions}>
              <ContributionButton
                scope="archive" targetId="arkivet" title="Historisk resultat" kind="missing" variant="primary"
                prompt="Vet du datoen, banen eller hvem som var hjemmelag i en av disse kampene? Skriv sesongen, motstanderen og det du vet."
                label="Hjelp med et resultat"
              />
              <a className="button-link secondary" href="/sesonger">Se alle sesonger</a>
            </div>
          </>
        )}
      </section>

      {/* Dekningen har vært et merke på sesongsida, men aldri en oppgave noen
          kunne se samlet. En sesong uten rundenummer er like konkret et hull som
          et manglende tilskuertall, og den løses av den samme typen kilde. */}
      <section className={styles.section} id="sesongdekning">
        <div className={styles.sectionHeader}>
          <div>
            <p className="eyebrow">Sesonger</p>
            <h2>Gjør en sesong hel</h2>
          </div>
          <p>
            En seriesesong regnes som komplett når rundene går fra første til siste uten
            hull, og kampantallet stemmer med et kjent omfang. Disse sesongene har kamper,
            men mangler noe av det som skal til for å si at de er hele.
          </p>
        </div>
        {missing.incompleteSeasons.length === 0 ? (
          <Done>Alle avsluttede seriesesonger arkivet dekker, er komplette.</Done>
        ) : (
          <>
            <ul className={styles.personList}>
              {missing.incompleteSeasons.map((row) => (
                <li key={`${row.season}-${row.competition}`}>
                  <a href={row.url}>
                    <strong>{row.season} {row.competition}</strong>
                  </a>
                  <span>
                    {COVERAGE_LABELS[row.coverage] ?? row.coverage}
                    {" · "}
                    {row.expected === null
                      ? `${row.played} kamper registrert`
                      : `${row.played} av ${row.expected} kamper`}
                  </span>
                </li>
              ))}
            </ul>
            <div className={styles.actions}>
              <ContributionButton
                scope="archive" targetId="arkivet" title="Sesongdekning" kind="missing" variant="primary"
                prompt="Kjenner du en kilde som har hele terminlista eller tabellen for en av disse sesongene? Skriv sesongen og hvor kilden finnes."
                label="Tips om en kilde"
              />
              <a className="button-link secondary" href="/sesonger">Se alle sesonger</a>
            </div>
          </>
        )}
      </section>

      <section className={styles.section} id="kampdetaljer">
        <div className={styles.sectionHeader}>
          <div>
            <p className="eyebrow">Kampene vi har</p>
            <h2>Fyll inn det som mangler</h2>
          </div>
          <p>
            Dette er felter som mangler i de {missing.playedMatches} spilte kampene.
            Tallene overlapper: samme kamp kan mangle både lagoppstilling og dommer.
            På hver sesongside står den samme køen avgrenset til det året.
          </p>
        </div>
        {missing.matchFields.length === 0 ? (
          <Done>Hver spilte kamp har alt arkivet pleier å registrere.</Done>
        ) : (
          <>
            <dl className={styles.fieldGrid}>
              {missing.matchFields.map((gap) => (
                <div key={gap.field}>
                  <dt>{fieldLabel(gap.field)}</dt>
                  <dd>{gap.matches}</dd>
                </div>
              ))}
            </dl>
            <div className={styles.actions}>
              <ContributionButton
                scope="archive" targetId="arkivet" title="Kampdetaljer" kind="missing" variant="primary"
                prompt="Hvilken kamp gjelder det, og hva vet du: tilskuertall, dommer, bane, lagoppstilling eller målscorere?"
                label="Legg til kampdetaljer"
              />
              <a className="button-link secondary" href="/sesonger">Velg en sesong</a>
            </div>
          </>
        )}
      </section>

      <section className={styles.section} id="personkonflikter">
        <div className={styles.sectionHeader}>
          <div>
            <p className="eyebrow">Kildene er uenige</p>
            <h2>Avklar historiske verv</h2>
          </div>
          <p>
            Der to kilder oppgir ulike navn for samme verv, står begge versjonene på
            personsida med hver sin kilde. Arkivet velger ingen av dem automatisk, og en
            uenighet blir stående til et menneske kan avgjøre den med belegg.
          </p>
        </div>
        {missing.unresolvedPeople.people === 0 ? (
          <Done>Ingen verv står med uavklart uenighet mellom kildene nå.</Done>
        ) : (
          <>
            <p className={styles.method}>
              {missing.unresolvedPeople.conflicts} verv hos {missing.unresolvedPeople.people}{" "}
              {missing.unresolvedPeople.people === 1 ? "person" : "personer"} venter på en avklaring.
            </p>
            <ul className={styles.personList}>
              {missing.unresolvedPeople.items.map((person) => (
                <li key={person.id}>
                  <a href={person.url}><strong>{person.name}</strong></a>
                  <span>{person.fields.map(conflictLabel).join(" · ")}</span>
                </li>
              ))}
            </ul>
            <div className={styles.actions}>
              <ContributionButton
                scope="archive" targetId="arkivet" title="Uavklart verv" kind="correction" variant="primary"
                prompt="Hvem hadde vervet, og hvilken kilde viser det? Skriv personen, vervet og året."
                label="Send en kilde"
              />
              <a className="button-link secondary" href="/organisasjon">Se organisasjonshistorien</a>
            </div>
          </>
        )}
      </section>

      {/* Identitetsjobben, begge veier. Den ene halvparten er spillere arkivet
          vet mye om uten å ha en fil, den andre er filer uten kamper koblet
          til. Et par av dem er ofte samme person sett fra hver sin side, og
          derfor står de sammen. */}
      <section className={styles.section} id="identitet">
        <div className={styles.sectionHeader}>
          <div>
            <p className="eyebrow">Personer og kamper</p>
            <h2>Knytt spillere til riktig identitet</h2>
          </div>
          <p>
            En personfil legger til det lagoppstillingene ikke kan vite: posisjon,
            nasjonalitet, draktnummer og Wikidata, med kilde. Spillerne under har
            allerede en side, men den er utledet av kampene alene.
          </p>
        </div>

        {missing.identity.playersWithoutFile.length === 0 ? (
          <Done>Alle spillere med registrerte kamper har en personfil.</Done>
        ) : (
          <>
            <p className={styles.method}>
              {missing.identity.playersWithoutFile.length} spillere uten personfil. De med
              flest kamper står først.
            </p>
            <ul className={styles.personList}>
              {missing.identity.playersWithoutFile.slice(0, 20).map((player) => (
                <li key={player.id}>
                  <a href={`/personer/${player.id}`}><strong>{player.name}</strong></a>
                  <span>
                    {player.appearances} kamper
                    {player.goals > 0 ? ` · ${player.goals} mål` : ""}
                    {" · "}{player.firstSeason}–{player.lastSeason}
                  </span>
                </li>
              ))}
            </ul>
            <div className={styles.actions}>
              <ContributionButton
                scope="archive" targetId="arkivet" title="Spiller uten personfil" kind="missing" variant="primary"
                prompt="Hva vet du om spilleren: fullt navn, fødselsår, posisjon eller draktnummer? Skriv hvem det gjelder og hvor opplysningen kommer fra."
                label="Fortell om en spiller"
              />
              <a className="button-link secondary" href="/personer">Se personregisteret</a>
            </div>
          </>
        )}

        {missing.identity.filesWithoutMatches.length > 0 && (
          <>
            <p className={styles.method}>
              Den motsatte jobben: {missing.identity.filesWithoutMatches.length} personfiler er
              ført som spillere uten at én eneste kamp er koblet til dem. Som regel fordi
              kilden skriver navnet annerledes enn fila. Spilte de før 2010, som er der
              lagoppstillingene starter, er det ingen feil.
            </p>
            <ul className={styles.personList}>
              {missing.identity.filesWithoutMatches.map((person) => (
                <li key={person.id}>
                  <a href={person.url}><strong>{person.name}</strong></a>
                  <span>
                    {person.position ?? "spiller"}
                    {person.squadSeasons.length > 0
                      ? ` · draktnummer ${person.squadSeasons[0]}–${person.squadSeasons.at(-1)}`
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className={styles.section} id="kildekontroll">
        <div className={styles.sectionHeader}>
          <div>
            <p className="eyebrow">Redaksjonell kontroll</p>
            <h2>Knytt lagoppstillinger til riktig kamp</h2>
          </div>
          <p>
            Mulige lagoppstillinger som er lest ut maskinelt fra historiske publikasjoner,
            men som ikke kan kobles sikkert til en kamp. De er kandidater, ikke publiserte
            lagoppstillinger. Åpne en publikasjon for å se side, mulig år og navnene som kan
            gjøre kampen gjenkjennelig.
          </p>
        </div>
        {missing.lineupReview.candidates === 0 ? (
          <Done>
            Ingen lagoppstillingskandidater venter på kontroll. Nye kommer inn når flere
            publikasjoner analyseres.
          </Done>
        ) : (
        <>
        <p className={styles.method}>
          {missing.lineupReview.candidates} kandidater fra {missing.lineupReview.sources}{" "}
          {missing.lineupReview.sources === 1 ? "publikasjon" : "publikasjoner"}.
        </p>
        <div className={styles.candidateSources}>
          {missing.lineupReview.items.map((source) => (
            <details className={styles.candidateSource} key={source.sourceId}>
              <summary>
                <strong>{source.title}</strong>
                <span>{source.candidates.length} kandidater</span>
              </summary>
              <div className={styles.sourceActions}>
                <a href={source.url}>Om publikasjonen</a>
                {source.sourceUrl && <a href={source.sourceUrl}>Åpne originalen</a>}
              </div>
              <ol className={styles.candidateList}>
                {source.candidates.map((candidate) => (
                  <li key={candidate.id}>
                    <div className={styles.candidateMeta}>
                      <span>Side {candidate.page}</span>
                      <span>{candidate.season === null ? "År ukjent" : `Mulig år: ${candidate.season}`}</span>
                      <span>{candidate.personIds.length} av {candidate.names.length} navn koblet til personer</span>
                    </div>
                    <p>{candidate.names.join(" · ")}</p>
                    <ContributionButton
                      scope="archive" targetId="arkivet"
                      title={candidateContext(source.title, candidate.page, candidate.season)}
                      kind="missing" variant="inline"
                      prompt={`Hvilken kamp er dette? Oppstillingen på side ${candidate.page} begynner med ${candidate.names.slice(0, 6).join(", ")}${candidate.names.length > 6 ? " …" : ""}`.slice(0, 300)}
                      label="Jeg kjenner igjen kampen"
                    />
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
        <p className={styles.method}>
          Årstallet er bare en pekepinn fra teksten rundt oppstillingen. Et bidrag bør
          derfor si hvilken kamp det gjelder og vise til en kilde som bekrefter koblingen.
        </p>
        <div className={styles.actions}>
          <ContributionButton
            scope="archive" targetId="arkivet" title="Lagoppstillinger" kind="missing" variant="primary"
            prompt="Kjenner du en kilde med lagoppstillinger fra eldre AaFK-kamper? Skriv hva den er og hvor den finnes."
            label="Tips om en kilde"
          />
          <a className="button-link secondary" href="/kilder">Se kildearkivet</a>
        </div>
        </>
        )}
      </section>
    </>
  );
}
