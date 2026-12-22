import type { DayMatch, OnThisDay as Day } from "@aafkstats/query";
import { formatDayMonth } from "@/lib/date";
import { ShareButton } from "@/components/ShareButton";
import styles from "./OnThisDay.module.css";
import { ResultBadge } from "@/components/ResultBadge";
import { getStoryMentions } from "@/lib/story-mentions";

function yearsAgo(date: string, today: string): string {
  const years = Number(today.slice(0, 4)) - Number(date.slice(0, 4));
  return years === 1 ? "i fjor" : `${years} år siden`;
}

function Match({ match, today }: { match: DayMatch; today: string }) {
  return (
    <li>
      <a href={match.url} className={styles.match}>
        <span className={styles.year}>
          <strong>{match.date.slice(0, 4)}</strong>
          <span>{yearsAgo(match.date, today)}</span>
        </span>
        <span className={styles.body}>
          <span className={styles.line}>
            <ResultBadge result={match.result} shootout={match.shootout} />
            <strong className={styles.score}>
              {match.aafkScore}–{match.opponentScore}
              {match.shootout ? <span className="score-qualifier"> str.</span> : null}
            </strong>
            <span>{match.isHome ? "hjemme mot" : "borte mot"} {match.opponent}</span>
          </span>
          <span className={styles.meta}>
            {match.competition}
            {match.stage ? ` · ${match.stage}` : ""}
          </span>
        </span>
      </a>
    </li>
  );
}

/**
 * Kamper, debuter og hattrick fra samme dato i tidligere år.
 *
 * `today` kommer fra siden og er datoen i Ålesund, så avsnittet bytter dag ved
 * midnatt norsk tid og ikke etter serverens klokke.
 */
export function OnThisDay({ day, today, showHeading = true, sharePath }: {
  day: Day;
  today: string;
  /** Av på datosiden, der datoen allerede er sidens overskrift. */
  showHeading?: boolean;
  /** Adressen «Del» peker på. Uten den vises ingen knapp. */
  sharePath?: string;
}) {
  const label = day.scope === "day"
    ? formatDayMonth(today)
    : `${formatDayMonth(`2000-${day.monthDays[0]}`)}–${formatDayMonth(`2000-${day.monthDays.at(-1)}`)}`;
  const { counting } = day;
  // Historiene kampene på lista står i. Uten dette fant ingen dem herfra.
  const stories = new Map(day.highlights.flatMap((match) => getStoryMentions(match.url)).map((story) => [story.slug, story.title]));
  const feats = day.debuts.length + day.hattricks.length > 0;
  return (
    <section className={`content-section ${styles.section}`} aria-labelledby="on-this-day-title">
      {showHeading ? (
        <div className="section-heading">
          <div>
            <p className="eyebrow">{day.scope === "day" ? "På denne dagen" : "Denne uka i historien"}</p>
            <h2 id="on-this-day-title">{sharePath ? <a href={sharePath}>{label}</a> : label}</h2>
          </div>
          {sharePath ? <ShareButton path={sharePath} title={`På denne dagen: ${label}`} /> : null}
        </div>
      ) : (
        <h2 id="on-this-day-title" className="sr-only">{label}</h2>
      )}
      <p className={styles.summary}>
        {day.scope === "day"
          ? `AaFK har spilt ${day.total} ${day.total === 1 ? "kamp" : "kamper"} på denne datoen`
          : `Ingen kamp på selve datoen, men ${day.total} ${day.total === 1 ? "kamp" : "kamper"} i uka rundt`}
        {counting.played > 0 && counting.played < day.total
          ? `. I de ${counting.played} som teller (treningskamper holdt utenfor): `
          : counting.played > 1 ? ": " : "."}
        {(counting.played > 1 || (counting.played > 0 && counting.played < day.total)) && `${counting.wins} ${counting.wins === 1 ? "seier" : "seire"}, ${counting.draws} uavgjort og ${counting.losses} tap.`}
      </p>
      <div className={feats ? styles.grid : undefined}>
        <ol className={styles.matches}>
          {day.highlights.map((match) => <Match key={match.matchId} match={match} today={today} />)}
        </ol>
        {feats && (
          <div className={styles.feats}>
            {day.hattricks.length > 0 && (
              <div>
                <h3 className={styles.featHeading}>Hattrick</h3>
                <ul>
                  {day.hattricks.map((h) => (
                    <li key={`${h.match.matchId}-${h.name}`}>
                      {h.url ? <a href={h.url}>{h.name}</a> : h.name}{" "}
                      <span className={styles.meta}>
                        {h.goals} mål mot {h.match.opponent},{" "}
                        <a href={h.match.url}>{h.match.date.slice(0, 4)}</a>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {day.debuts.length > 0 && (
              <div>
                <h3 className={styles.featHeading}>Debuterte</h3>
                <ul>
                  {day.debuts.map((d) => (
                    <li key={`${d.match.matchId}-${d.name}`}>
                      {d.url ? <a href={d.url}>{d.name}</a> : d.name}{" "}
                      <span className={styles.meta}>
                        mot {d.match.opponent},{" "}
                        <a href={d.match.url}>{d.match.date.slice(0, 4)}</a>. {d.appearances} kamper i alt
                      </span>
                    </li>
                  ))}
                </ul>
                <p className={styles.note}>
                  Første tellende kamp i arkivet, for spillere med minst 50. Tatt med fra {(day.debutsFrom ?? 0) + 1}:
                  før det er oppstillingene for spredte til å si sikkert når noen debuterte.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
      {stories.size > 0 && (
        <p className={styles.stories}>
          Les mer i {[...stories].map(([slug, title], index) => (
            <span key={slug}>{index > 0 ? " og " : ""}<a href={`/historier/${slug}`}>{title}</a></span>
          ))}
        </p>
      )}
    </section>
  );
}
