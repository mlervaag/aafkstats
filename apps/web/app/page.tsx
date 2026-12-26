import { AskBox } from "@/components/AskBox";
import { Carousel } from "@/components/Carousel";
import { TYPE_WORDS } from "@/components/Coverage";
import { CoverageNote } from "@/components/CoverageNote";
import { MatchList } from "@/components/MatchList";
import { NextMatch } from "@/components/NextMatch";
import { OnThisDay } from "@/components/OnThisDay";
import { HomePlayers } from "@/components/people/HomePlayers";
import { dayPath } from "@/lib/day-path";
import { nowInOslo } from "@/lib/date";
import { getOnThisDay } from "@aafkstats/query";
import { loadCoverage, loadNextMatch, loadOverview } from "@/lib/archive";
import { getPlayerIndex } from "@/lib/player-register";
import { StoryCards } from "@/components/StoryCards";
import { WantedQuestion } from "@/components/WantedQuestion";
import { featuredStories, loadStories } from "@/lib/stories";
import { askOfTheDay, loadWanted } from "@/lib/wanted";
import { getSources } from "@/lib/sources";
import type { Metadata } from "next";

/**
 * Forsidas egen metadata.
 *
 * Tittelen er `absolute` fordi malen i rotoppsettet ellers ville gjort den til
 * «AaFK-arkivet · AaFK-arkivet». Og den sier hva arkivet er, ikke bare hva det
 * heter: den som søker etter klubben, søker ikke etter ordet «arkivet».
 *
 * Kanonisk adresse settes her og ikke i rotoppsettet — der ville hver side som
 * ikke overstyrte den, sagt at den er et duplikat av forsida.
 */
export const metadata: Metadata = {
  title: { absolute: "AaFK-arkivet – Aalesunds Fotballklubbs historie" },
  description:
    "AaFKs kamper, sesonger, personer og historie samlet i et åpent, kildeført arkiv du kan søke i og stille spørsmål til.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "AaFK-arkivet – Aalesunds Fotballklubbs historie",
    description:
      "AaFKs kamper, sesonger, personer og historie samlet i et åpent, kildeført arkiv.",
    url: "/",
    type: "website",
    locale: "nb_NO",
    siteName: "AaFK-arkivet",
  },
};

/**
 * Konkurransetypene arkivet faktisk har, som en oppramsing.
 *
 * «serie, cup og europacup» framfor en fast setning, slik at ingressen ikke
 * lover mindre enn arkivet inneholder neste gang en ny type kommer inn.
 */
function coveredCompetitions(): string {
  // Rekkefølgen følger TYPE_WORDS (serie, cup, europacup, treningskamper), ikke
  // hvilken konkurranse som har flest kamper. Ellers ble det «serie,
  // treningskamper, cup og europacup».
  const present = new Set(loadCoverage().byCompetition.map((row) => row.type));
  const order = Object.keys(TYPE_WORDS);
  const types = [...present]
    .sort((a, b) => (order.indexOf(a) + 1 || order.length + 1) - (order.indexOf(b) + 1 || order.length + 1))
    .map((type) => TYPE_WORDS[type] ?? type);
  if (types.length === 0) return "ingenting ennå";
  if (types.length === 1) return types[0]!;
  return `${types.slice(0, -1).join(", ")} og ${types.at(-1)}`;
}

/**
 * Bygges på nytt hver time i stedet for ved hver forespørsel.
 *
 * Arkivet endrer seg bare ved utrulling, så alt på siden kunne vært statisk med
 * ett unntak: «neste kamp» avhenger av dagens dato, og en side bygget i mars
 * ville lovet en kamp som var spilt for lengst. En time er kort nok til at
 * kampen forsvinner fra forsiden samme dag den spilles, og lenge nok til at
 * siden serveres fra kanten nesten alltid.
 */
export const revalidate = 3600;

/** Tusenskille som i resten av arkivet: «1 724», ikke «1724». */
const count = (value: number) => value.toLocaleString("nb-NO");

export default function Home() {
  const { recent, totals } = loadOverview();
  const next = loadNextMatch();
  // Siden bygges på nytt hver time, så «i dag» er aldri mer enn en time gammel.
  const today = nowInOslo().date;
  const onThisDay = getOnThisDay(today);
  // Samme utvalg som sidene tallene peker videre til, slik at forsida og
  // /spillere og /kilder aldri viser to ulike tall for det samme.
  const players = getPlayerIndex().filter((entry) => entry.played > 0).length;
  const sources = getSources().length;
  const stories = featuredStories(loadStories(), today, 3);
  const ask = askOfTheDay(loadWanted().asks, today);
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Uoffisielt historisk arkiv</p>
          <h1>Aalesunds Fotballklubbs historie</h1>
          {/* «Serie og cup» sto her mens arkivet også hadde europacup og
              treningskamper. Setningen leses av hver besøkende og var det siste
              stedet dekningen fortsatt ble påstått for hånd. */}
          <p className="lede">
            Kamper, spillere, trenere og ledere fra {totals.first?.slice(0, 4) ?? "-"} til{" "}
            {totals.last?.slice(0, 4) ?? "-"}, med kilden bak hver opplysning. Kampene
            dekker {coveredCompetitions()}.
          </p>
        </div>
        {/* Søket står rett etter overskriften i dokumentet, fordi det er det de
            fleste kommer for. På telefon lå det under seks tall og var først
            synlig etter at man hadde rullet. På store skjermer legger rutenettet
            det i full bredde under tallene. */}
        <AskBox />
        {/* Tallene har vært fire stykker der det fjerde bare gjentok årstallet fra
            avsnittet over. Neste kamp står der i stedet: det er den ene
            opplysningen som endrer seg mellom besøkene. */}
        <div className="hero-side">
          <dl className="hero-stats">
            {/* Hver etikett sier hva tallet teller. «Kamper» teller alle registrerte
                kamper; linja under boksen skiller ut de spilte. */}
            <div><dt>Kamper</dt><dd>{count(totals.matches)}</dd></div>
            {/* «Sesonger» leses som hele sesonger, og tallet er noe annet: år
                med minst én registrert kamp. Ordet er byttet, ikke tallet. */}
            <div><dt>År</dt><dd>{totals.seasons}</dd></div>
            <div><dt>Motstandere</dt><dd>{totals.opponents}</dd></div>
            <div><dt>Spillere</dt><dd>{count(players)}</dd></div>
            {/* AaFKs mål i spilte og tildelte kamper, samme utvalg som
                målsummene på /motstandere. */}
            <div><dt>Mål scoret</dt><dd>{count(totals.goalsFor)}</dd></div>
            <div><dt>Kilder</dt><dd>{count(sources)}</dd></div>
          </dl>
          {/* «Kamper» teller alt som er registrert, dekningsnotisen lenger
              nede teller bare det som er spilt. To tall om det samme uten noe
              som binder dem sammen leses som en feil. Her står forskjellen. */}
          {(totals.upcoming > 0 || totals.otherStatus > 0) && (
            <p className="small muted hero-stats-note">
              {count(totals.played)} spilte
              {totals.upcoming > 0 ? ` · ${totals.upcoming} på terminlista` : ""}
              {totals.otherStatus > 0 ? ` · ${totals.otherStatus} med annen status` : ""}
            </p>
          )}
          <NextMatch match={next} />
        </div>
      </section>

      <section className="home-grid content-section">
        <div>
          <div className="section-heading">
            {/* Lista sorterer på kampdato, ikke på når raden kom inn i arkivet.
                «Sist registrert» lovet det motsatte. */}
            <div><h2>Siste kamper</h2></div>
            {/* Kampene over er fra inneværende sesong. «Alle sesonger» sendte
                leseren til registeret, et steg lenger unna enn det de så på. */}
            {recent[0] ? <a href={`/sesong/${recent[0].date.slice(0, 4)}`}>Hele {recent[0].date.slice(0, 4)} →</a> : <a href="/sesonger">Alle sesonger →</a>}
          </div>
          <MatchList matches={recent} />
          {/* Står i samme spalte som kampene. Menyen ved siden av er mye høyere enn
              fem kamper, og på store skjermer lå det en halv skjerm tomrom under dem. */}
          {onThisDay && <OnThisDay day={onThisDay} today={today} sharePath={dayPath(today.slice(5))} />}
          <div className="home-own">
            <a className="public-access-card" href="/quiz">
              <strong>Dagens quiz</strong>
              <span>Fem nye spørsmål om AaFK hver dag. Hvert svar står i arkivet.</span>
            </a>
            <a className="public-access-card" href="/mine-kamper">
              <strong>Mine kamper</strong>
              <span>Kryss av kampene du har vært på, og se hva du har fått med deg.</span>
            </a>
          </div>
        </div>
        {/* Gruppert etter hva man leter etter, ikke en lang liste. Historie og
            rekorder var ikke med, og /rekorder hadde 3 besøkende på en måned. */}
        <nav className="explore-panel" aria-labelledby="explore-title">
          <h2 id="explore-title">Gå rett i arkivet</h2>
          <h3 className="subsection-heading">Kamper</h3>
          <a href="/sesonger"><strong>Sesonger</strong><span>Resultater og alle kamper, år for år</span></a>
          <a href="/motstandere"><strong>Motstandere</strong><span>Innbyrdes statistikk gjennom historien</span></a>
          <a href="/rekorder"><strong>Rekorder</strong><span>Største seire, lengste rekker og flest mål</span></a>
          <h3 className="subsection-heading">Folk</h3>
          <a href="/spillere"><strong>Spillere</strong><span>Alle som har spilt, tiår for tiår</span></a>
          <a href="/trenere"><strong>Trenere</strong><span>Hver trener med kamper og resultater</span></a>
          <a href="/personer"><strong>Personer</strong><span>Hele registeret, også styret og æresmedlemmene</span></a>
          <h3 className="subsection-heading">Klubben</h3>
          <a href="/historie"><strong>Klubbens historie</strong><span>Fra 1914 til i dag, med titler og hjemmebaner</span></a>
          <a href="/historier"><strong>Historier fra arkivet</strong><span>Sesonger og kamprekker fortalt i dybden</span></a>
          <a href="/organisasjon"><strong>Organisasjon</strong><span>Styrer og verv, kildeført over tid</span></a>
          <a href="/hjemmebaner"><strong>Hjemmebaner</strong><span>Nørvebana, Aksla, Kråmyra og Color Line</span></a>
          <h3 className="subsection-heading">Hjelp arkivet</h3>
          <a href="/bidra"><strong>Bidra</strong><span>Svar på et spørsmål, rett en feil eller del et minne</span></a>
        </nav>
      </section>

      <section className="content-section" aria-labelledby="stories-title">
        <div className="section-heading">
          <div><h2 id="stories-title">Historier fra arkivet</h2></div>
          <a href="/historier">Alle historiene →</a>
        </div>
        <StoryCards stories={stories} />
      </section>

      <HomePlayers />

      {ask ? (
        <section className="content-section" aria-labelledby="ask-title">
          <div className="section-heading">
            <div><h2 id="ask-title">Vet du dette?</h2></div>
            <a href="/etterlyst">Alle spørsmålene →</a>
          </div>
          <WantedQuestion ask={ask} />
        </section>
      ) : null}

      <section className="public-access content-section" aria-labelledby="public-access-title">
        <div className="section-heading">
          <div>
            <h2 id="public-access-title">Bruk arkivet</h2>
          </div>
        </div>
        <p className="prose public-access-intro">
          Alt i arkivet er gratis å bruke og krever ingen konto.
        </p>
        <div className="public-access-grid">
          <a className="public-access-card" href="/sesonger">
            <strong>Utforsk arkivet</strong>
            <span>Gå gjennom kamper, sesonger, motstandere og personer.</span>
          </a>
          <a className="public-access-card" href="#sporre">
            <strong>Spør AI</strong>
            <span>Still spørsmål med egne ord og få svar fra arkivet.</span>
          </a>
          <a className="public-access-card" href="/utviklere#mcp-title">
            <strong>Koble til med MCP</strong>
            <span>Bruk AaFK-arkivet direkte i AI-verktøyet ditt.</span>
          </a>
          <a className="public-access-card" href="/bidra">
            <strong>Bidra</strong>
            <span>Undersøk et åpent spørsmål, rett en feil eller del en kilde.</span>
          </a>
        </div>
        <p className="small muted public-access-secondary">
          Bygger du noe med AaFK-historikk? Dataene er også tilgjengelige som{" "}
          <a href="/data">åpent datasett</a> og <a href="/utviklere#rest-title">REST API</a>.
        </p>
      </section>

      {/* To spalter, ikke tre: overskriften til venstre og innholdet til høyre.
          Tidligere sto overskriften alene i en spalte som ellers var tom, og
          notisen lå som en boks inni en tekst som allerede sa det samme. */}
      <section className="scope-note">
        <div>
          <h2>Hva arkivet dekker</h2>
        </div>
        <div className="prose">
          <p>
            Alle spilte kamper har dato, motstander og sluttresultat. Hvor mye mer vi har,
            varierer fra kamp til kamp, og kilden står alltid oppgitt. Kamper som ikke er
            spilt ennå, teller med i totalen, men holdes utenfor resultatstatistikken.
            Arkivet er ikke en offisiell AaFK-publikasjon.{" "}
            <a href="/om">Les om omfang og forbehold.</a>
          </p>
          <CoverageNote heading={false} />
        </div>
      </section>

      <Carousel />
    </>
  );
}
