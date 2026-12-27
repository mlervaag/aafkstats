import { Fragment } from "react";
import { Drawer } from "@/components/contribute/Drawer";
import type { WantedAsk, MatchWithoutScorers } from "@/lib/wanted";
import styles from "./Contribute.module.css";

const nf = new Intl.NumberFormat("nb-NO");

/** Radene samlet per tiår, i den rekkefølgen de kommer. Nyest først gir nyeste tiår først. */
function byDecade<T>(rows: T[], year: (row: T) => number): Array<[number, T[]]> {
  const decades = new Map<number, T[]>();
  for (const row of rows) {
    const decade = Math.floor(year(row) / 10) * 10;
    decades.set(decade, [...(decades.get(decade) ?? []), row]);
  }
  return [...decades];
}

/**
 * Vanlige lenker og ikke `Link`. Når en rad åpnes, står flere hundre lenker på
 * skjermen, og `Link` ville hentet alle sidene på forhånd.
 */
function Questions({ asks }: { asks: WantedAsk[] }) {
  return (
    <ul className={styles.compact}>
      {asks.map((ask) => (
        <li key={ask.id}><a href={`/etterlyst/${ask.id}`}>{ask.question}</a><span>{ask.context}</span></li>
      ))}
    </ul>
  );
}

/**
 * Det noen kan svare på uten å slå opp noe. Det nyeste står først: et spørsmål om
 * en kamp fra i fjor har flere som kan svare enn et fra 1920.
 */
export function OpenQuestions({ asks, withoutScorers }: { asks: WantedAsk[]; withoutScorers: MatchWithoutScorers[] }) {
  const scorers = asks.filter((ask) => ask.group === "malscorer");
  const coaches = asks.filter((ask) => ask.group === "trenerbytte");
  return (
    <section className={styles.section} id="sporsmal" aria-labelledby="sporsmal-tittel">
      <h2 id="sporsmal-tittel">Spørsmål arkivet ikke kan svare på</h2>
      <p className={styles.lead}>
        Velg et spørsmål og trykk «Jeg vet svaret». Kjenner du noen som kan vite det, del
        spørsmålet med dem.
      </p>

      {scorers.length > 0 && (
        <Drawer title="Hvem scoret målet?" count={`${nf.format(scorers.length)} mål`}>
          <p className={styles.intro}>Kilden gir bare etternavnet, eller ikke noe navn i det hele tatt.</p>
          {byDecade(scorers, (ask) => ask.year).map(([decade, rows]) => (
            <Fragment key={decade}><h3>{decade}-tallet</h3><Questions asks={rows} /></Fragment>
          ))}
        </Drawer>
      )}

      {withoutScorers.length > 0 && (
        <Drawer title="Hvem scoret i disse kampene?" count={`${nf.format(withoutScorers.length)} ${withoutScorers.length === 1 ? "kamp" : "kamper"}`}>
          <p className={styles.intro}>
            AaFK scoret, men arkivet kjenner bare noen av målscorerne, eller ingen. Åpne kampen
            og trykk «Bidra» der.
          </p>
          {byDecade(withoutScorers, (match) => Number(match.date.slice(0, 4))).map(([decade, rows]) => (
            <Fragment key={decade}>
              <h3>{decade}-tallet</h3>
              <ul className={styles.compact}>
                {rows.map((match) => (
                  <li key={match.matchId}>
                    <a href={`/kamp/${match.matchId}`}>{match.context}</a>
                    {match.missing < match.goals && <span>{match.missing} av {match.goals} mål mangler</span>}
                  </li>
                ))}
              </ul>
            </Fragment>
          ))}
        </Drawer>
      )}

      {coaches.length > 0 && (
        <Drawer title="Når byttet AaFK trener?" count={`${coaches.length} ${coaches.length === 1 ? "sesong" : "sesonger"}`}>
          <p className={styles.intro}>
            AaFK hadde to eller tre trenere, og arkivet vet ikke når de byttet. Til da står
            kampene ikke på noen av dem.
          </p>
          <Questions asks={coaches} />
        </Drawer>
      )}
    </section>
  );
}
