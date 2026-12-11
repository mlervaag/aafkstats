import type { ProgressionPoint, StandingsRow } from "@/lib/archive";
import styles from "./Season.module.css";

/**
 * Plasseringen runde for runde.
 *
 * 1. plass øverst, fordi det er slik en tabell leses. Feltene bak linja er
 * sonene fra sluttabellen, opprykk øverst og nedrykk nederst, slik at leseren
 * ser om en kurve som faller er dramatisk eller udramatisk.
 *
 * Tidligere sto kurven uten akser, og en setning under måtte forklare hva den
 * viste. Aksene og sonene står nå i figuren. De er HTML lagt over tegningen,
 * ikke tekst i SVG-en: flata strekkes til bredden, og tekst i en strukket SVG
 * blir uleselig liten på telefon.
 */
export function PositionChart({
  points,
  rows,
  season,
}: {
  points: ProgressionPoint[];
  rows: StandingsRow[];
  season: number;
}) {
  const teams = rows.length;
  if (points.length < 3 || teams < 2) return null;

  const lastRound = points.at(-1)!.round;
  const x = (round: number) => ((round - 1) / Math.max(1, lastRound - 1)) * 100;
  const y = (position: number) => ((position - 0.5) / teams) * 100;
  const line = points.map((p) => `${x(p.round).toFixed(2)},${y(p.position).toFixed(2)}`).join(" ");
  const best = Math.min(...points.map((p) => p.position));
  const worst = Math.max(...points.map((p) => p.position));
  const final = points.at(-1)!;

  const zoneClass: Record<string, string | undefined> = {
    promoted: styles.zonePromoted,
    promotion_playoff: styles.zonePlayoffUp,
    playoff: styles.zonePlayoffUp,
    relegation_playoff: styles.zonePlayoffDown,
    relegated: styles.zoneRelegated,
  };
  const zoneName: Record<string, [string, boolean]> = {
    promoted: ["Opprykk", true],
    promotion_playoff: ["Kvalik", true],
    playoff: ["Kvalik", true],
    relegation_playoff: ["Kvalik", false],
    relegated: ["Nedrykk", false],
  };
  const named = new Set<string>();
  const xTicks = [1, ...[10, 20, 30, 40].filter((r) => r < lastRound - 2), lastRound];
  const yTicks = [...new Set([1, Math.ceil(teams / 2), teams])];

  return (
    <figure className={styles.chart}>
      <div className={styles.plot}>
        {rows.map((row) => zoneClass[row.outcome] ? (
          <div
            key={row.position}
            className={`${styles.zone} ${zoneClass[row.outcome]}`}
            style={{ top: `${((row.position - 1) / teams) * 100}%`, height: `${100 / teams}%` }}
            aria-hidden="true"
          />
        ) : null)}
        {rows.map((row) => {
          const entry = zoneName[row.outcome];
          if (!entry || named.has(entry[0] + entry[1])) return null;
          named.add(entry[0] + entry[1]);
          return (
            <span
              key={`name-${row.position}`}
              className={`${styles.zoneName} ${entry[1] ? styles.zoneNameGood : styles.zoneNameBad}`}
              style={{ top: `${y(row.position)}%` }}
              aria-hidden="true"
            >
              {entry[0]}
            </span>
          );
        })}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={
            `Plassering gjennom ${season}: best ${best}. plass, dårligst ${worst}. plass, `
            + `nummer ${final.position} av ${teams} etter ${lastRound} runder.`
          }
        >
          <polyline points={line} className={styles.line} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className={styles.endDot} style={{ left: `${x(final.round)}%`, top: `${y(final.position)}%` }} aria-hidden="true" />
        {yTicks.map((tick) => (
          <span key={`y${tick}`} className={styles.axisY} style={{ top: `${y(tick)}%` }} aria-hidden="true">{tick}.</span>
        ))}
        {xTicks.map((tick) => (
          <span key={`x${tick}`} className={styles.axisX} style={{ left: `${x(tick)}%` }} aria-hidden="true">
            {tick === 1 ? "Runde 1" : tick}
          </span>
        ))}
      </div>
    </figure>
  );
}
