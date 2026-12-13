import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";
import { JsonLd } from "@/components/JsonLd";
import { collectionJsonLd } from "@/lib/jsonld";
import { CompetitionSpread, CoverageSummary } from "@/components/Coverage";
import { loadSeasonYears } from "@/lib/archive";
import { loadSeasonRegister } from "@/lib/season-register";
import { SeasonRegister } from "@/components/SeasonRegister";
import styles from "./page.module.css";
import { SeasonJourney } from "@/components/SeasonJourney";
import { getSeasonJourney } from "@aafkstats/query";

export const metadata: Metadata = pageMetadata(
  "Sesonger",
  "AaFKs sesonger med resultater, målforskjell og alle kamper.",
  "/sesonger",
  "website",
);

export default function SeasonsPage() {
  const years = loadSeasonYears();
  const register = loadSeasonRegister();
  const journey = getSeasonJourney();
  const top = journey.topTierSeasons;
  const firstRun = journey.seasons[0]?.season;

  return (
    <>
      <JsonLd
        data={collectionJsonLd({
          name: "Sesonger",
          description: "AaFKs sesonger med resultater, målforskjell og alle kamper.",
          path: "/sesonger",
          size: register.years,
        })}
      />
      <header className="page-intro">
        <p className="eyebrow">Sesong for sesong</p>
        <h1>Sesonger</h1>
        <p className="lede">
          {register.years} år med kamper, fra {register.first} til {register.last}.
          {firstRun ? <> Seriespill hvert år siden {firstRun}, {top} sesonger av dem på øverste nivå.</> : null}
          {" "}Velg et år for kamper, tabell og kilder.
        </p>
      </header>

      <nav className="decade-jumps" aria-label="Hopp til tiår">
        {register.decades.map(({ decade }) => (
          <a className="num" href={`#tiar-${decade}`} key={decade}>
            {decade}
          </a>
        ))}
        <a href="#serieveien">Opp og ned</a>
      </nav>

      <p className={styles.legend}>
        <span className={styles.legendLadder} aria-hidden="true">
          <span /><span /><span />
        </span>
        <span>
          Stigen ved hvert år har ett spor per nivå, med øverste nivå til høyre. Prikken står der AaFK
          endte: helt til høyre i sporet er 1. plass. Et hopp mellom sporene er opp- eller nedrykk.
          Hele bildet står i <a href="#serieveien">Opp og ned i seriesystemet</a>.
        </span>
      </p>

      <SeasonRegister register={register} />

      <SeasonJourney journey={journey} />

      <details className="coverage-explanation">
        <summary>Hva arkivet har fra hvert år</summary>
        <CoverageSummary years={years} />
        <p className="small muted">
          «Resultater uten dato» betyr resultater med en historisk kilde, men uten nok
          opplysninger til å knytte dem sikkert til en full kampoppføring.
        </p>
      </details>

      <CompetitionSpread />
    </>
  );
}
