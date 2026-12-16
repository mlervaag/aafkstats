import type { OpponentInsights, OpponentStreak, RecordMatch, Tally } from "@aafkstats/query";
import { formatDateShort } from "@/lib/date";
import styles from "./OpponentHistory.module.css";
import { trackOnward } from "@/lib/analytics-attrs";
import { shootoutWords } from "@/lib/score";

/** Under dette blir tiår, rekker og toppscorere mer støy enn historie. */
const MIN_MATCHES = 4;
/** Første sesong der hele seriesesonger finnes i arkivet. Kamper før det er spredte. */
const COMPLETE_FROM = 1950;

const STREAK_TEXT: Record<OpponentStreak["kind"], (n: number) => string> = {
  unbeaten: (n) => `${n} kamper på rad uten tap`,
  winless: (n) => `${n} kamper på rad uten seier`,
  wins: (n) => `${n} seire på rad`,
  losses: (n) => `${n} tap på rad`,
};

const where = (m: RecordMatch) => (m.isHome ? "hjemme" : "borte");

function MatchFact({ label, match }: { label: string; match: RecordMatch | null }) {
  if (!match) return null;
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <a className={styles.factValue} href={match.url}>
        {match.aafkScore}–{match.opponentScore}
        {match.shootout ? <span className="score-qualifier"> str.</span> : null}
      </a>
      <span className={styles.factMeta}>
        {match.shootout ? `${shootoutWords(match.shootout)}, ` : ""}
        {where(match)}, {formatDateShort(match.date)} · {match.competition}
      </span>
    </div>
  );
}

function StreakFact({ label, streak }: { label: string; streak: OpponentStreak | null }) {
  if (!streak) return null;
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <span className={styles.factValue}>{STREAK_TEXT[streak.kind](streak.length)}</span>
      <span className={styles.factMeta}>
        <a href={streak.from.url}>{formatDateShort(streak.from.date)}</a> til <a href={streak.to.url}>{formatDateShort(streak.to.date)}</a>
      </span>
    </div>
  );
}

/**
 * Seier, uavgjort og tap som én stolpe per tiår. Tallene står i stolpen og i
 * teksten for skjermlesere, så fargen aldri er eneste bærer av informasjonen.
 */
function DecadeBars({ rows }: { rows: OpponentInsights["byDecade"] }) {
  return (
    <ol className={styles.decades}>
      {rows.map((d) => {
        const pct = (n: number) => `${(100 * n) / d.played}%`;
        return (
          <li key={d.decade} className={styles.decade}>
            <span className={styles.decadeLabel}>{d.decade}-tallet</span>
            <span className={styles.bar} aria-hidden="true">
              {d.wins > 0 && <span className={styles.win} style={{ width: pct(d.wins) }}>{d.wins}</span>}
              {d.draws > 0 && <span className={styles.draw} style={{ width: pct(d.draws) }}>{d.draws}</span>}
              {d.losses > 0 && <span className={styles.loss} style={{ width: pct(d.losses) }}>{d.losses}</span>}
            </span>
            <span className={styles.decadeMeta}>
              <span className="sr-only">{d.wins} seire, {d.draws} uavgjort, {d.losses} tap. </span>
              {d.played} {d.played === 1 ? "kamp" : "kamper"} · {d.goalsFor}–{d.goalsAgainst}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function TallyRow({ label, tally }: { label: string; tally: Tally }) {
  if (tally.played === 0) return null;
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className="num">{tally.played}</td>
      <td className="num">{tally.wins}</td>
      <td className="num">{tally.draws}</td>
      <td className="num">{tally.losses}</td>
      <td className="num">{tally.goalsFor}–{tally.goalsAgainst}</td>
    </tr>
  );
}

export function OpponentHistory({ insights, opponent }: { insights: OpponentInsights; opponent: string }) {
  if (insights.counted < MIN_MATCHES) return null;
  const early = insights.firstSeason !== null && insights.firstSeason < COMPLETE_FROM;
  const unnamed = insights.goalsScored - insights.goalsWithScorer;

  return (
    <section className="content-section" aria-labelledby="historikk" {...trackOnward("opponent-history")}>
      <h2 id="historikk">Historikken</h2>
      <p className={styles.scope}>
        <span className={styles.scopeLabel}>Regnet over</span>{" "}
        {insights.counted} tellende kamper: serie, NM, europacup og kvalifisering. Treningskamper er ikke med.
        {early && ` Før ${COMPLETE_FROM} har arkivet bare spredte kamper, så de første tiårene kan mangle oppgjør.`}
      </p>

      <div className={styles.facts}>
        <MatchFact label="Første tellende møte" match={insights.firstMeeting} />
        {/* Det siste møtet er det folk husker og slår opp først. Det sto bare
            nederst i den lange kamplista. */}
        {insights.lastMeeting?.matchId !== insights.firstMeeting?.matchId && (
          <MatchFact label="Siste tellende møte" match={insights.lastMeeting} />
        )}
        <MatchFact label="Største seier" match={insights.biggestWin} />
        <MatchFact label="Største tap" match={insights.biggestDefeat} />
        <StreakFact label="Lengste rekke uten tap" streak={insights.longestUnbeaten} />
        <StreakFact label="Lengste rekke uten seier" streak={insights.longestWinless} />
        <StreakFact label="Pågår nå" streak={insights.currentRun} />
      </div>

      {insights.byDecade.length > 1 && (
        <>
          <h3 className="subsection-heading">Tiår for tiår</h3>
          <p className={styles.legend} aria-hidden="true">
            <span className={styles.win}>Seier</span>
            <span className={styles.draw}>Uavgjort</span>
            <span className={styles.loss}>Tap</span>
          </p>
          <DecadeBars rows={insights.byDecade} />
        </>
      )}

      <div className={styles.split}>
        <div>
          <h3 className="subsection-heading">Hjemme og borte</h3>
          <div className="table-scroll">
            <table className="standings-table">
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">Bane</span></th>
                  <th scope="col" className="num">K</th>
                  <th scope="col" className="num">S</th>
                  <th scope="col" className="num">U</th>
                  <th scope="col" className="num">T</th>
                  <th scope="col" className="num">Mål</th>
                </tr>
              </thead>
              <tbody>
                <TallyRow label="Hjemme" tally={insights.home} />
                <TallyRow label="Borte" tally={insights.away} />
                <TallyRow label="Nøytral bane" tally={insights.neutral} />
              </tbody>
            </table>
          </div>
        </div>

        {insights.topScorers.length > 0 && (
          <div>
            <h3 className="subsection-heading">Flest AaFK-mål mot {opponent}</h3>
            <ol className={styles.scorers}>
              {insights.topScorers.map((s) => (
                <li key={s.name}>
                  <span className={styles.goals}>{s.goals}</span>
                  {s.url ? <a href={s.url}>{s.name}</a> : <span>{s.name}</span>}
                </li>
              ))}
            </ol>
            {unnamed > 0 && (
              <p className={styles.note}>
                {unnamed} av {insights.goalsScored} AaFK-mål i disse kampene står uten navngitt målscorer i kildene.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
