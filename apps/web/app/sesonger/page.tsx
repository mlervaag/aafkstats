import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";
import { JsonLd } from "@/components/JsonLd";
import { collectionJsonLd } from "@/lib/jsonld";
import { CompetitionSpread, CoverageSummary } from "@/components/Coverage";
import { loadSeasonYears } from "@/lib/archive";
import { getClubHistory } from "@/lib/club-history";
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
  // Alle årene på øverste nivå, også 1947/48 i Norgesserien, så tallet er det
  // samme som på /historie. Sesongreisen under begynner først i 1949.
  const top = getClubHistory().totals.topTierSeasons;
  const withMatches = years.filter((year) => year.totalMatches > 0).length;
  const resultOnly = years.filter((year) => year.totalMatches === 0 && year.documentedResults > 0).length;
  // Neste sesong står i lista så snart terminlista er klar, men arkivet går ikke
  // lenger enn til den siste spilte kampen.
  const lastPlayed = years.find((year) => year.totalMatches > 0)?.year ?? register.last;
  const upcoming = years.filter((year) => year.coverage?.status === "not_started");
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
        <h1>Sesonger</h1>
        <p className="lede">
          {withMatches} år med kamper, fra {register.first} til {lastPlayed}
          {resultOnly > 0 ? <>, og {resultOnly} år der arkivet bare har et resultat</> : null}.
          {firstRun ? <> Seriespill hvert år siden {firstRun}, og {top} sesonger på øverste nivå i alt.</> : null}
          {upcoming.map((year) => (
            <span key={year.year}> <a href={`/sesong/${year.year}`}>Terminlista for {year.year}</a> er klar.</span>
          ))}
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
