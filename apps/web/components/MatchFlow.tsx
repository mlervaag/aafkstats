import type { MatchFlow as Flow, Record3 } from "@aafkstats/query";
import { formatDateShort } from "@/lib/date";
import styles from "./MatchFlow.module.css";

const pct = (n: number, of: number) => (of === 0 ? 0 : Math.round((100 * n) / of));

/**
 * Seier, uavgjort og tap som én stolpe. Tallene står også i tekst, så fargen
 * aldri er eneste bærer av informasjonen.
 */
function ResultBar({ record }: { record: Record3 }) {
  const width = (n: number) => `${(100 * n) / Math.max(record.played, 1)}%`;
  return (
    <>
      <span className={styles.bar} aria-hidden="true">
        {record.wins > 0 && <span className={styles.win} style={{ width: width(record.wins) }} />}
        {record.draws > 0 && <span className={styles.draw} style={{ width: width(record.draws) }} />}
        {record.losses > 0 && <span className={styles.loss} style={{ width: width(record.losses) }} />}
      </span>
      <span className={styles.barText}>
        {record.wins} seire, {record.draws} uavgjort, {record.losses} tap
      </span>
    </>
  );
}

function FirstGoal({ label, record, lead }: { label: string; record: Record3; lead: string }) {
  if (record.played === 0) return null;
  return (
    <div className={styles.card}>
      <span className={styles.kicker}>{label}</span>
      <span className={styles.big}>{pct(record.wins, record.played)} %</span>
      <span className={styles.lead}>{lead} ({record.played} kamper)</span>
      <ResultBar record={record} />
    </div>
  );
}

function Periods({ periods }: { periods: Flow["periods"] }) {
  const max = Math.max(...periods.flatMap((p) => [p.for, p.against]), 1);
  return (
    <table className={styles.periods}>
      <caption className="sr-only">Mål per kvarter, scoret og sluppet inn</caption>
      <thead>
        <tr>
          <th scope="col">Minutt</th>
          <th scope="col">Scoret</th>
          <th scope="col">Sluppet inn</th>
        </tr>
      </thead>
      <tbody>
        {periods.map((p) => (
          <tr key={p.label}>
            <th scope="row">{p.label}</th>
            <td>
              <span className={styles.periodBar}>
                <span className={styles.for} style={{ width: `${(100 * p.for) / max}%` }} />
                <span className={styles.periodValue}>{p.for}</span>
              </span>
            </td>
            <td>
              <span className={styles.periodBar}>
                <span className={styles.against} style={{ width: `${(100 * p.against) / max}%` }} />
                <span className={styles.periodValue}>{p.against}</span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Kampforløpet for et utvalg kamper: hvem scoret først, snuoperasjoner, sene
 * avgjørelser og når målene kom. Brukes på rekordsiden for hele arkivet og på
 * sesongsidene for én sesong.
 */
export function MatchFlow({ flow, showComebacks = false, headingLevel = 2 }: {
  flow: Flow;
  showComebacks?: boolean;
  headingLevel?: 2 | 3;
}) {
  const Sub = headingLevel === 2 ? "h3" : "h4";
  return (
    <div className={styles.flow}>
      <p className={styles.scope}>
        <span className={styles.scopeLabel}>Regnet over</span>{" "}
        {flow.analysed} av {flow.played} tellende kamper, de der hele målrekkefølgen med minutt er kjent.
        {flow.analysed < flow.played && " Eldre referater gir ofte bare målscorerne, ikke når målene falt."}
      </p>

      <div className={styles.cards}>
        <FirstGoal label="AaFK scoret først" record={flow.scoredFirst} lead="vunnet" />
        <FirstGoal label="Motstanderen scoret først" record={flow.concededFirst} lead="vunnet likevel" />
      </div>

      <dl className={styles.facts}>
        <div><dt>Snudd til seier</dt><dd>{flow.wonFromBehind}</dd><dd className={styles.factNote}>seire etter å ha ligget under</dd></div>
        <div><dt>Reddet uavgjort</dt><dd>{flow.drewFromBehind}</dd><dd className={styles.factNote}>uavgjort etter å ha ligget under</dd></div>
        <div><dt>Ledelse til tap</dt><dd>{flow.lostFromAhead}</dd><dd className={styles.factNote}>tap etter å ha ledet</dd></div>
        <div><dt>Avgjort sent</dt><dd>{flow.lateGainers}–{flow.lateLosers}</dd><dd className={styles.factNote}>kamper snudd etter 85. minutt, for AaFK mot imot</dd></div>
      </dl>

      {flow.analysed > 0 && (
        <>
          <Sub className="subsection-heading">Når målene falt</Sub>
          <Periods periods={flow.periods} />
        </>
      )}

      {showComebacks && flow.comebacks.length > 0 && (
        <>
          <Sub className="subsection-heading">Seire etter å ha ligget to mål under</Sub>
          <ol className={styles.comebacks}>
            {flow.comebacks.map(({ match, deficit }) => (
              <li key={match.matchId}>
                <a href={match.url}>
                  <span className={styles.comebackScore}>{match.aafkScore}–{match.opponentScore}</span>
                  <span>
                    {match.isHome ? "hjemme mot" : "borte mot"} {match.opponent}
                    <span className={styles.meta}>{formatDateShort(match.date)} · {match.competition} · lå {deficit} mål under</span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
