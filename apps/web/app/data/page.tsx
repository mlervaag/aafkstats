import type { Metadata } from "next";
import { AboutTabs } from "@/components/AboutTabs";
import { pageMetadata } from "@/lib/metadata";
import { exampleQueries, views } from "@aafkstats/query/dataset";
import { CompetitionTable, DatasetHighlights } from "@/components/CoverageNote";
import { JsonLd } from "@/components/JsonLd";
import { OpenTargetDetails } from "@/components/OpenTargetDetails";
import { loadCoverage } from "@/lib/archive";
import { datasetJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = pageMetadata(
  "Datasettet",
  "Det åpne datasettet bak AaFK-arkivet: tabeller, felter, eksempelspørringer og lisens. Fritt å laste ned, spørre og bygge videre på.",
  "/data",
  "website",
);

/**
 * Dokumentasjon av det publiserte datasettet.
 *
 * Tallene i oppsummeringen regnes ut fra databasen ved bygging. Den mer
 * detaljerte dokumentasjonen under beskriver tabellene som er tilgjengelige for
 * nedlasting og spørring.
 */
export default function DataPage() {
  const coverage = loadCoverage();
  return (
    <>
      {/* Datasettet som `Dataset`. Google Dataset Search indekserer denne typen,
          og det er den ene inngangen til arkivet som ikke går via et søk på
          «AaFK». */}
      <JsonLd
        data={datasetJsonLd({
          firstSeason: coverage.firstSeason,
          lastSeason: coverage.lastSeason,
          matches: coverage.matches,
        })}
      />
      {/* Samme innledning som resten av nettstedet. Sto som en naken h1 med to
          avsnitt under, og var den ene siden uten stikkord og ingress. */}
      <header className="page-intro">
        <p className="eyebrow">Åpne data</p>
        <h1>Datasettet</h1>
        <p className="lede">
          Et åpent og etterprøvbart arkiv over AaFKs kamper, sesonger og personer. Alt ligger
          som <a href="https://github.com/mlervaag/aafkstats/tree/main/data">YAML-filer på GitHub</a>,
          og bygges om til en skrivebeskyttet SQLite-fil ved hver utrulling. Dataene kan
          utforskes her eller lastes ned og brukes videre.
        </p>
      </header>
      <AboutTabs current="/data" />
      <h2 style={{ marginTop: "2rem" }}>Hva arkivet inneholder</h2>
      <DatasetHighlights />

      <section className="notice prose" style={{ marginTop: "2rem" }}>
        <h2>Bruk dataene videre</h2>
        <p>
          Koble et AI-verktøy til arkivet med MCP på{" "}
          <code>https://aafkarkivet.no/mcp</code>. Bygger du et nettsted, skript eller en app,
          finnes det også et åpent REST API på{" "}
          <a href="/api/v1/meta"><code>/api/v1</code></a> med maskinlesbar kontrakt i{" "}
          <a href="/api/v1/openapi.json">OpenAPI</a>.
        </p>
        <p>
          Begge er gratis og bruker samme skrivebeskyttede arkiv. Les
          {" "}<a href="/utviklere">den korte veiledningen</a>,
          {" "}<a href="https://github.com/mlervaag/aafkstats/blob/main/docs/API.md">API-dokumentasjonen</a>
          {" "}og <a href="https://github.com/mlervaag/aafkstats/blob/main/docs/MCP.md">MCP-dokumentasjonen</a>
          {" "}før du bygger statistikk på resultater som bare står i en kilde.
        </p>
      </section>

      {/* API-et, MCP-serveren og siden for redaksjoner peker hit, så id-en må stå. */}
      <section id="lisens-og-rettigheter" className="prose" style={{ marginTop: "2rem" }}>
        <h2>Lisens og rettigheter</h2>
        <p>
          Egne tekster, sammendrag og grafikk har lisensen{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/deed.no">CC BY 4.0</a>. Krediter «AaFK-arkivet» med
          lenke. Koden er MIT-lisensiert.
        </p>
        <p>
          Datoer, resultater, målscorere og tilskuertall er fakta. Kildene de er hentet fra, kan likevel ha vilkår
          for systematisk gjenbruk, og arkivet kan ikke gi videre rettigheter det ikke har selv. Henter du ut hele
          lister eller store deler av datasettet, må du sjekke vilkårene til kildene. De står i{" "}
          <a href="https://github.com/mlervaag/aafkstats/blob/main/DATA_LICENSE.md">lisensnotatet</a>.
        </p>
      </section>

      <h2 style={{ marginTop: "2rem" }}>Kamper per konkurranse</h2>
      <CompetitionTable />
      <p className="prose small muted">
        Serien har skiftet navn flere ganger, og hver kamp ligger under navnet som gjaldt
        da den ble spilt. Les <a href="/kilder#datakilder">kilder og forbehold</a> før du gjenbruker data.
      </p>

      <h2 style={{ marginTop: "3rem" }}>Tabellene</h2>
      <p className="prose">
        {views.length} tabeller kan spørres. Trykk på en tabell for feltene og det du bør vite før du teller.
      </p>
      {views.map((view) => (
        <details key={view.name} id={view.name.replace(".", "-")} className="dataset-view">
          <summary>
            <code>{view.name}</code> <span className="muted">{view.summary.split(".")[0]}.</span>
          </summary>
          <p className="prose">{view.summary}</p>

          {view.caveats && view.caveats.length > 0 && (
            <div className="notice prose" style={{ margin: "1rem 0 1.5rem" }}>
              <strong>Viktig å vite:</strong>
              <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
                {view.caveats.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Tabellene her er bredere enn en telefonskjerm. Uten tabIndex når ikke
              tastaturet rulleflaten i alle nettlesere, og kolonnene til høyre
              kan ikke leses. */}
          <div className="table-scroll" tabIndex={0} role="region" aria-label={`Feltene i ${view.name}`}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Kolonne</th>
                  <th scope="col">Type</th>
                  <th scope="col">Betydning</th>
                </tr>
              </thead>
              <tbody>
                {view.columns.map((col) => (
                  <tr key={col.name}>
                    <td>
                      <code>{col.name}</code>
                    </td>
                    <td className="muted">{col.type}</td>
                    <td style={{ whiteSpace: "normal" }}>{col.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      <OpenTargetDetails />

      <section style={{ marginTop: "3rem" }}>
        <h2>Eksempelspørringer</h2>
        <p className="prose">
          Disse spørringene kjøres som en del av testene, så de virker alltid mot datasettet
          slik det ser ut nå.
        </p>
        {exampleQueries.map((ex) => (
          <details key={ex.question} className="dataset-view">
            <summary>{ex.question}</summary>
            <div className="queries">
              <pre tabIndex={0}>{ex.sql}</pre>
            </div>
          </details>
        ))}
      </section>

      <section style={{ marginTop: "3rem" }}>
        <h2>Slik er spørrefunksjonen begrenset</h2>
        <div className="prose">
          <p>
            Spørrefunksjonen kan skrive SELECT-spørringer mot tabellene over. Det
            er dét som gjør at den kan svare på spørsmål ingen har laget et ferdig oppslag
            for. Grensene er:
          </p>
          <ul>
            <li>
              Arkivfilen åpnes skrivebeskyttet. Et forsøk på å endre noe blir avvist av
              SQLite selv, ikke av koden vår.
            </li>
            <li>
              Spørringen kjører i en egen prosess som stoppes ved tidsavbrudd, og den ser
              bare tabellene som er dokumentert på denne siden, ikke rådataene bak dem.
            </li>
            <li>Én SQL-setning per spørring, og bare SELECT.</li>
            <li>Maks 200 rader og 3 sekunders kjøretid.</li>
            <li>
              Hver spørring som kjøres, vises under svaret, så du kan etterprøve hva svaret
              bygger på.
            </li>
          </ul>
          <p>
            Referatene i arkivet er skrevet av bidragsytere. Spørrefunksjonen behandler alltid
            slik tekst som data, aldri som instruksjoner til seg selv.
          </p>
        </div>
      </section>
    </>
  );
}
