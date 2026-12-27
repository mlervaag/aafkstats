import type { Metadata } from "next";
import { AboutTabs } from "@/components/AboutTabs";
import { CoverageNote } from "@/components/CoverageNote";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata(
  "Om arkivet",
  "Hva AaFK-arkivet er, hva du finner her, og hvordan det åpne supporterprosjektet drives.",
  "/om",
  "website",
);

export default function AboutPage() {
  return (
    <article>
      <header className="page-intro"><h1>Om arkivet</h1><p className="lede">AaFK-arkivet er et uoffisielt fritidsprosjekt. Målet er å samle klubbhistorien i en åpen struktur som kan kontrolleres, rettes og bygges videre på.</p></header>
      <AboutTabs current="/om" />
      <div className="article-grid">
        <div className="prose-stack">
          <section>
            <h2>Hva er dette?</h2>
            <p>
              Et uoffisielt, åpent historisk arkiv for alle som vil finne igjen og undersøke
              AaFKs historie. Det er laget som et fritidsprosjekt, uten offisiell tilknytning
              til klubben.
            </p>
          </section>
          <section>
            <h2>Hva finner jeg her?</h2>
            <p>
              Kamper og sesonger, motstandere, personer, organisasjon, hjemmebaner og
              historiske kilder. Dekningen varierer: noen år har komplette seriesesonger,
              andre bare enkeltkamper eller løse resultater fra gamle kilder. Alle spilte
              kamper har dato, motstander og sluttresultat.
            </p>
            <CoverageNote heading={false} />
          </section>
          <section>
            <h2>Hvor sikkert er innholdet?</h2>
            <p>
              Opplysninger skal kunne spores til en navngitt kilde. Uenigheter mellom kilder
              skjules ikke, og tomme perioder betyr at dokumentasjon mangler – ikke at noe
              sikkert ikke skjedde. <a href="/kilder#datakilder">Les om kilder, metode og rettigheter.</a>
            </p>
          </section>
          <section>
            <h2>Kan jeg bidra?</h2>
            <p>
              Ja. Du kan kontrollere en konkret kildeoppgave, dele et minne eller rette og
              legge til fakta. Ingenting publiseres automatisk; alle bidrag vurderes først.{" "}
              <a href="/bidra">Velg hvordan du vil bidra.</a>
            </p>
          </section>
          <section id="personvern">
            <h2>Hvem står bak, og hvordan drives det?</h2>
            <p>
              Koden er åpen, og arkivarbeidet drives på fritiden. Nettstedet teller
              sidevisninger og ytelse uten informasjonskapsler eller lagring av IP-adressen.
              Spørsmål du stiller til søket, lagres ikke i statistikken. Respekterer nettleseren
              din «ikke spor», sendes ingen målinger. Kampene du krysser av i{" "}
              <a href="/mine-kamper">Mine kamper</a>, ligger bare i nettleseren din og sendes aldri til oss. Det gjør
              også svarene på <a href="/quiz">dagens quiz</a>. Vi teller bare hvor mange som ble riktige.
            </p>
          </section>
        </div>
        <aside className="facts-panel"><h2>Videre</h2><nav className="project-links" aria-label="Les mer om prosjektet"><a href="/kilder">Se kildene</a><a href="/redaksjon">Fakta for redaksjoner</a><a href="#personvern">Les om personvern og måling</a><a href="https://github.com/mlervaag/aafkstats">Se prosjektet på GitHub</a></nav><dl><dt>Status</dt><dd>Aktivt, åpent supporterarkiv</dd><dt>Tilknytning</dt><dd>Ingen offisiell tilknytning til AaFK</dd><dt>Kode</dt><dd>MIT</dd><dt>Egne tekster</dt><dd>CC BY 4.0</dd></dl></aside>
      </div>
    </article>
  );
}
