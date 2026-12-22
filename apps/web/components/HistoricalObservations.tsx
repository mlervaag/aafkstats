import { OpenTargetDetails } from "./OpenTargetDetails";
import { SourceChips } from "./SourceChips";
import { trackDetails } from "@/lib/analytics-attrs";
import type { HistoricalObservation } from "@/lib/historical-observations";
import { formatObservationDate } from "@/lib/date";
import { publicSourceNote } from "@/lib/source-note";

/**
 * Overskriftsnivået følger siden, ikke komponenten.
 *
 * Lista står som en egen seksjon på person-, sesong- og kampsiden, men inne i et
 * banekort på hjemmebanesiden, der `h2` allerede er banenavnet. Uten dette valget
 * ville kortet fått to `h2` på samme nivå med ulik betydning.
 */
export function HistoricalObservations({ observations, titles, className = "content-section", level = 2, heading = "Fra kildene", id, shortened = false }: {
  observations: HistoricalObservation[]; titles: Map<string, string>; className?: string; level?: 2 | 3;
  /** Overskriften. «Observasjoner» er datamodellens ord og sier ikke leseren noe. */
  heading?: string; id?: string;
  /** Lange lister kortes ned: de første vises, resten står bak en kuttlinje. */
  shortened?: boolean;
}) {
  if (observations.length === 0) return null;
  const Heading = level === 2 ? "h2" : "h3";
  const ItemHeading = level === 2 ? "h3" : "h4";
  const cut = shortened && observations.length > SHOW_ALL_UP_TO ? VISIBLE_WHEN_SHORTENED : observations.length;
  const rest = observations.slice(cut);
  const item = (observation: HistoricalObservation) => <li id={`observasjon-${observation.id}`} key={observation.id}>
    {observation.date ? <time className="num muted" dateTime={observation.date}>{formatObservationDate(observation.date)}</time> : null}
    <ItemHeading>{observation.title}</ItemHeading>
    <p>{publicSourceNote(observation.text)}</p>
    {observation.note ? <p className="small muted">{publicSourceNote(observation.note)}</p> : null}
    <SourceChips refs={observation.sources} titles={titles} />
  </li>;
  return <section className={className || undefined} id={id}>
    <Heading>{heading}</Heading>
    <ol className="historical-observation-list">
      {observations.slice(0, cut).map(item)}
    </ol>
    {rest.length > 0 ? <>
      <details className="historical-observation-more" {...trackDetails("observations")}>
        <summary>Les de {rest.length} andre</summary>
        <ol className="historical-observation-list" start={cut + 1}>
          {rest.map(item)}
        </ol>
      </details>
      <OpenTargetDetails />
    </> : null}
  </section>;
}

/**
 * Hvor mange som vises før resten legges bak «Les de andre».
 *
 * 2002 har 38 observasjoner, og de fylte 17 600 piksler på en telefon, over
 * halve sesongsiden, før leseren kom til kampene. Fem eller færre står åpne:
 * å skjule én eller to sparer lite og koster et trykk.
 */
const SHOW_ALL_UP_TO = 5;
const VISIBLE_WHEN_SHORTENED = 3;
