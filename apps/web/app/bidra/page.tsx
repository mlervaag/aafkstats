import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/metadata";
import { PromptCard } from "@/components/PromptCard";
import { contributionIssueUrl } from "@/lib/contribution-links";
import { contributionPrompts } from "@/lib/prompts";
import { CONTACT_EMAIL } from "@/lib/site";
import { loadVerificationCases } from "@/lib/verifications";
import { ArchiveGaps } from "@/components/contribute/ArchiveGaps";
import { OpenCases } from "@/components/contribute/OpenCases";
import { OpenQuestions } from "@/components/contribute/OpenQuestions";
import { WantedQuestion } from "@/components/WantedQuestion";
import { nowInOslo } from "@/lib/date";
import { askOfTheDay, loadWanted } from "@/lib/wanted";
import { ContributionButton } from "@/components/ContributionButton";

export const metadata: Metadata = pageMetadata(
  "Bidra",
  "Meld inn minner, feil og kilder om AaFKs kamper, personer, roller og historie.",
  "/bidra",
  "website",
);

// Spørsmålet på siden bytter hver dag.
export const revalidate = 86400;

/**
 * Den eneste siden for den som vil hjelpe til.
 *
 * Etterlyst, avissakene, sakslista og mangellista var fire sider til, og leseren
 * måtte åpne dem for å finne ut hva som skilte dem. Lista over spørsmål lå én
 * side unna, og de konkrete sakene to. Nå er sidene deler av denne, og de gamle
 * adressene sendes hit (`next.config.mjs`).
 *
 * De tre valgene øverst er for den som ikke vet hva arkivet trenger. De fleste
 * som trykker «Bidra», husker noe eller har sett en feil, så det første er et
 * spørsmål de kan svare på uten å gå videre.
 */
export default function ContributePage() {
  const { asks, withoutScorers } = loadWanted();
  const ask = askOfTheDay(asks, nowInOslo().date);
  const published = loadVerificationCases("all").filter((item) => item.publishedAt !== null);
  const cases = published.filter((item) => item.status === "open");
  const minutes = cases.map((item) => item.estimatedMinutes);
  const shortest = Math.min(...minutes);
  const longest = Math.max(...minutes);

  return (
    <>
      <header className="page-intro">
        <h1>Hjelp arkivet</h1>
        <p className="lede">
          Du trenger ingen konto, og ett navn eller én dato er nok. Alt kontrolleres før det
          blir en del av arkivet.
        </p>
      </header>
      <div className="contribute-ways">
        <section className="archive-card">
          <h2>Jeg husker eller vet noe</h2>
          {ask ? <WantedQuestion ask={ask} /> : null}
          <p>
            <a href="#sporsmal">Se alle {asks.length.toLocaleString("nb-NO")} spørsmålene</a>, eller{" "}
            <ContributionButton
              scope="archive"
              targetId="arkivet"
              title="Arkivet"
              kind="memory"
              variant="inline"
              label="fortell om noe annet"
            />
          </p>
        </section>
        <section className="archive-card">
          <h2>Jeg har sett en feil</h2>
          <p>
            Finn kampen, sesongen eller personen det gjelder, og trykk «Bidra» der. Da følger
            det med hva feilen handler om.
          </p>
          <nav className="contribution-template-links" aria-label="Finn siden med feilen">
            <Link href="/sesonger">Finn kamp eller sesong</Link>
            <Link href="/personer">Finn person</Link>
            <ContributionButton
              scope="archive"
              targetId="arkivet"
              title="Arkivet"
              kind="correction"
              variant="inline"
              label="Finner du ikke siden? Skriv det her"
            />
          </nav>
        </section>
        <section className="archive-card">
          <h2>Jeg vil lete i gamle aviser</h2>
          <p>
            Du får ett spørsmål og avissiden der svaret trolig står.
            {cases.length > 0
              ? ` ${cases.length} saker er åpne, og de tar ${shortest === longest ? shortest : `${shortest}–${longest}`} minutter hver.`
              : " Akkurat nå er alle sakene tatt."}
          </p>
          {cases[0] ? (
            <nav className="contribution-template-links" aria-label="Avissakene">
              <Link href={cases[0].href}>Få en sak</Link>
              <a href="#saker">Velg sak selv</a>
            </nav>
          ) : null}
        </section>
      </div>

      <OpenQuestions asks={asks} withoutScorers={withoutScorers} />
      <OpenCases cases={published} />
      <ArchiveGaps />

      <section className="content-section prose-stack">
        <h2>Hva skjer med bidraget mitt?</h2>
        <p>
          Ingenting publiseres automatisk. Bidrag blir kontrollert før de blir en del av
          arkivet. Minner vises som observasjoner, mens faktarettelser oppdaterer selve
          arkivdataene og beholder kildesporet.
        </p>
        <p>
          Blir en opplysning du sendte tatt inn, takker vi deg med navnet du oppga, på siden
          det gjelder og i <a href="/nytt">Nytt i arkivet</a>. Uten navn nevnes ingen.
        </p>
      </section>

      <details className="content-section advanced-contribution other-contributions">
        <summary>Andre måter å bidra på</summary>
        <div className="advanced-contribution-content">
      <section className="prose-stack">
        <h2>Bruk skjemaene på GitHub</h2>
        <p>
          For større rettelser og nye data har skjemaene på GitHub egne felt for alt vi
          trenger. De krever konto, men du slipper å kunne arkivets filformat.
        </p>
        <nav className="contribution-template-links" aria-label="GitHub-skjema for bidrag">
          <a href={contributionIssueUrl("datafeil")}>Meld en feil</a>
          <a href={contributionIssueUrl("manglende-kamp")}>Meld en kamp som mangler</a>
          <a href={contributionIssueUrl("manglende-person")}>Meld en person som mangler</a>
          <a href={contributionIssueUrl("ny-kilde")}>Legg til kampdetaljer</a>
          <a href={contributionIssueUrl("klubbidentitet")}>Meld feil klubb eller navn</a>
          <a href={contributionIssueUrl("ny-arkivkilde")}>Tips om en kilde</a>
        </nav>
      </section>

      <section className="content-section prose-stack">
        <h2>Send e-post</h2>
        <p>
          Har du bilder, dokumenter, et tips som ikke passer i skjemaene, eller vil du
          kontakte oss direkte? Skriv til <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>

      {/* Personregisteret hadde ingen vei inn for en person som manglet helt. «Meld
          en feil» retter en som allerede står der, og minneskjemaet krever en
          personside å stå på. Den som satt med et navn fra en årsmelding, fant
          ingen knapp som passet. */}
      <section className="content-section prose-stack">
        <h2>Mangler en person?</h2>
        <p>
          Fortell oss om personen her, uten konto:{" "}
          <ContributionButton
            scope="archive"
            targetId="arkivet"
            title="Person som mangler"
            kind="missing"
            variant="inline"
            prompt="Hvilken person mangler i arkivet? Skriv navnet, hva personen gjorde i AaFK, og når."
            label="meld en person som mangler"
          />. Har du GitHub-konto, kan du bruke skjemaet{" "}
          <a href={contributionIssueUrl("manglende-person")}>Person som mangler</a>. Vil du rette
          en som allerede finnes, gå til <a href="/personer">personregisteret</a>.
        </p>
      </section>

      <section className="content-section prose-stack">
        <h2>Et godt bidrag inneholder</h2>
        <ul>
          <li>hvilken kamp, person, rolle eller annen del av arkivet det gjelder</li>
          <li>opplysningen som skal legges til eller rettes</li>
          <li>hvor opplysningen kommer fra: en lenke, en avis med dato, et kampprogram, en bok, eller at du var der</li>
          <li>en kort forklaring hvis kildene er uenige</li>
        </ul>
        <div className="notice">
          <strong>Send opplysninger, ikke hele tekster.</strong> Ikke kopier artikler, boktekst
          eller kampreferat inn i bidraget. Send heller lenken eller kildehenvisningen til
          originalen.
        </div>
      </section>

      <section className="content-section">
          <h2>Bidra direkte med større datamengder</h2>
          <div className="prose-stack">
            <p>
              Skal du registrere mye på én gang, kan du arbeide direkte med datafilene. Du kan
              bruke AI som hjelp hvis du ønsker det; promptene under forklarer formatet og
              grensene modellen må følge.
            </p>
            <p>
              Promptene forteller modellen hvordan arkivet er bygget opp, og, enda viktigere,
              hva den <strong>ikke</strong> skal gjøre: gjette på fakta den ikke finner, eller
              kopiere og omskrive tekst fra en bok eller en avis. Begge deler skjer lett om
              man ikke ber om noe annet.
            </p>
            <div className="notice">
              <strong>Les alltid gjennom før du sender.</strong> En språkmodell kan finne på
              et tilskuertall eller en målscorer som ser helt rimelig ut. Vi kontrollerer alle
              bidrag, men jobben blir langt enklere om du har sjekket opplysningene mot kilden
              din først.
            </div>
          </div>

          <div className="prompt-list">
            {contributionPrompts().map((p) => (
              <div key={p.id}>
                <p className="prose prompt-intro">{p.description}</p>
                <PromptCard title={p.title} purpose={p.purpose} prompt={p.prompt} />
              </div>
            ))}
          </div>
      </section>

      {/* Nettstedet hadde ingen vei til «feil-i-koden» eller «forslag». De to
          malene fantes bare for den som allerede sto i GitHubs malvelger, og en
          leser som fant en ødelagt side hadde ingen annen knapp enn «Meld en
          feil», som handler om arkivet og ikke om koden. */}
      <section className="content-section prose-stack">
        <h2>Noe annet enn data</h2>
        <p>
          Er en side ødelagt, gir søket feil treff eller svarer spørrefunksjonen noe rart,
          er det ikke en feil i arkivet, men i koden. Har du en idé, eller lurer du bare på
          hvordan noe henger sammen, er det også plass til det.
        </p>
        <nav className="contribution-template-links" aria-label="GitHub-skjema for kode og forslag">
          <a href={contributionIssueUrl("feil-i-koden")}>Meld en feil på nettstedet</a>
          <a href={contributionIssueUrl("forslag")}>Foreslå noe, eller spør</a>
        </nav>
      </section>
        </div>
      </details>
    </>
  );
}
