"use client";

import { useEffect, useState } from "react";
import styles from "./Season.module.css";
import { ResultBadge } from "@/components/ResultBadge";
import type { Shootout } from "@/lib/score";

/**
 * Én kamp slik lista viser den, ferdig formatert på serveren.
 *
 * Komponenten er en klientkomponent bare for filterknappenes skyld. Datoer,
 * resultatlesning og sammenheng regnes ut på serveren, så klientpakken ikke
 * trenger datofunksjonene og resultatreglene, og så lista ser lik ut før og
 * etter hydrering.
 */
export interface MatchLine {
  matchId: string;
  group: string;
  /** «2025-04», til månedsinndelingen. */
  month: string;
  monthLabel: string;
  result: "S" | "U" | "T" | null;
  /** Avgjort på straffer. Resultatet står som uavgjort i tellingen. */
  shootout: Shootout;
  upcoming: boolean;
  isHome: boolean;
  opponent: string;
  scorers: string[];
  dateLabel: string;
  context: string;
  score: string;
  qualifier: string | null;
  scoreLabel: string;
  url: string;
}

export interface MatchFilter {
  key: string;
  label: string;
  /** Gruppene filteret viser. Tom liste betyr alle. */
  groups: string[];
  count: number;
}

/**
 * Alle årets kamper i én liste, delt i måneder.
 *
 * Før sto kampene i én liste per konkurranse, så NM-kampen midt i august sto
 * etter alle 30 seriekampene. I én kronologisk liste leses sesongen slik den
 * ble spilt, og knappene over gir leseren konkurranselistene tilbake når det
 * er det de vil ha.
 *
 * Standardvalget er de tellende kampene. Treningskampene er med, men et klikk
 * unna, slik at mars ikke starter med fire kamper som ikke betyr noe.
 *
 * Valget står i adressen (`?kamper=nm`), så det overlever tilbakeknappen fra en
 * kampside og følger med når noen deler lenken. Det leses etter hydrering: sida er
 * bygget på forhånd og kjenner ikke adressen.
 */
export function SeasonMatches({
  matches,
  filters,
  initial,
}: {
  matches: MatchLine[];
  filters: MatchFilter[];
  initial: string;
}) {
  const [active, setActive] = useState(initial);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("kamper");
    if (wanted && filters.some((f) => f.key === wanted)) setActive(wanted);
  }, [filters]);
  const choose = (key: string) => {
    setActive(key);
    const url = new URL(window.location.href);
    if (key === initial) url.searchParams.delete("kamper");
    else url.searchParams.set("kamper", key);
    // Erstatter, legger ikke til: tilbakeknappen skal ut av sida, ikke gjennom
    // hvert filter leseren har prøvd.
    window.history.replaceState(window.history.state, "", url);
  };
  const filter = filters.find((f) => f.key === active) ?? filters[0];
  const shown = filter && filter.groups.length > 0
    ? matches.filter((m) => filter.groups.includes(m.group))
    : matches;

  const months: { key: string; label: string; rows: MatchLine[] }[] = [];
  for (const match of shown) {
    const last = months.at(-1);
    if (last && last.key === match.month) last.rows.push(match);
    else months.push({ key: match.month, label: match.monthLabel, rows: [match] });
  }

  return (
    <>
      {filters.length > 1 && (
        <div className={styles.filters} role="group" aria-label="Vis kamper fra">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              className={styles.chip}
              aria-pressed={f.key === filter?.key}
              onClick={() => choose(f.key)}
            >
              {f.label}<span className={styles.chipCount}>{f.count}</span>
            </button>
          ))}
        </div>
      )}
      {months.map((month) => (
        <section key={month.key} aria-label={month.label}>
          <h3 className={styles.month}>
            {month.label}
            <span className={styles.monthTally}>{tallyText(month.rows)}</span>
          </h3>
          <ol className={styles.matchList}>
            {month.rows.map((match) => <MatchRow key={match.matchId} match={match} />)}
          </ol>
        </section>
      ))}
    </>
  );
}

function MatchRow({ match }: { match: MatchLine }) {
  const upcoming = match.upcoming;
  return (
    <li className={upcoming ? styles.upcoming : undefined}>
      <a className={styles.match} href={match.url}>
        <span className={styles.matchTeams}>
          {match.result
            ? <ResultBadge result={match.result} shootout={match.shootout} />
            : <span className="result-badge result-upcoming" aria-hidden="true">·</span>}
          <span>
            <span>
              {match.isHome
                ? <><span className={styles.us}>AaFK</span> – {match.opponent}</>
                : <>{match.opponent} – <span className={styles.us}>AaFK</span></>}
            </span>
            {match.scorers.length > 0 && <span className={styles.scorers}>{match.scorers.join(" · ")}</span>}
          </span>
        </span>
        {/* Dato og sammenheng er to kolonner på stor skjerm og én linje på
            telefon. Som to linjer der ble hver kamp fire linjer høy. */}
        <span className={styles.matchMeta}>
          <span className={styles.matchDate}>
            {match.dateLabel}
          </span>
          <span className={styles.matchContext}>{match.context}</span>
        </span>
        <strong className={styles.matchScore} title={match.scoreLabel}>
          {match.score}
          {match.qualifier && <span className={styles.qualifier}>{match.qualifier}</span>}
        </strong>
      </a>
    </li>
  );
}

/** «3 S · 1 U · 2 T». Bare spilte kamper telles. */
function tallyText(rows: MatchLine[]): string {
  const played = rows.filter((r) => r.result !== null);
  if (played.length === 0) return "";
  const count = (r: string) => played.filter((m) => m.result === r).length;
  // Straffekampene står som U i tellingen, men med åpent S- eller T-merke i
  // lista. Uten forklaringen ser lista ut til å ha én seier mer enn tallet.
  const shootouts = played.filter((m) => m.shootout !== null).length;
  return `${count("S")} S · ${count("U")} U${shootouts > 0 ? ` (${shootouts} avgjort på straffer)` : ""} · ${count("T")} T`;
}
