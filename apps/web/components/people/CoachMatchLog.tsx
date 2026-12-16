"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDateShort } from "@/lib/date";
import { trackFilterOnce, type FilterKey } from "@/lib/analytics";
import {
  BASIS_FILTERS,
  BASIS_LABELS,
  COMPETITION_GROUPS,
  coachTotals,
  competitionGroup,
  filterMatches,
  filtersFromSearch,
  filtersToSearch,
  fixtureText,
  scoreText,
  seasonBars,
  type CoachFilters,
  type CoachMatch,
} from "@/lib/coach-career";
import styles from "./CoachCareer.module.css";
import { ResultBadge } from "@/components/ResultBadge";
import { shootoutFrom } from "@/lib/score";

const COACH_FILTER_KEYS: Record<keyof CoachFilters, FilterKey> = {
  sesong: "season",
  turnering: "competition",
  grunnlag: "basis",
  bane: "venue",
  resultat: "result",
};

/**
 * Kampene til en trener: sesongstripe, filtre og kamplista.
 *
 * Samme oppbygning som kamplista på spillersidene. Første visning rendres på
 * serveren uten filtre, så lista finnes i HTML-en også uten JavaScript.
 * Filtrene legges i adressen slik at et utvalg kan deles som lenke.
 */
export function CoachMatchLog({ matches, prefix = "" }: { matches: CoachMatch[]; prefix?: string }) {
  const [filters, setFilters] = useState<CoachFilters>({});

  useEffect(() => {
    const fromUrl = filtersFromSearch(window.location.search, prefix);
    if (Object.keys(fromUrl).length > 0) setFilters(fromUrl);
  }, [prefix]);

  const update = (next: CoachFilters) => {
    setFilters(next);
    window.history.replaceState(null, "", `${window.location.pathname}${filtersToSearch(next, prefix, window.location.search)}${window.location.hash}`);
  };
  const toggle = <K extends keyof CoachFilters>(key: K, value: CoachFilters[K]) => {
    const next = { ...filters };
    if (next[key] === value || value === undefined) delete next[key];
    else {
      next[key] = value;
      trackFilterOnce("coach-log", COACH_FILTER_KEYS[key]);
    }
    update(next);
  };

  const shown = useMemo(() => filterMatches(matches, filters), [matches, filters]);
  const bars = useMemo(() => seasonBars(matches), [matches]);
  const maxBar = Math.max(1, ...bars.map((bar) => bar.wins + bar.draws + bar.losses));
  const sum = coachTotals(shown);
  const filtered = Object.keys(filters).length > 0;
  const groupsPresent = new Set(matches.map(competitionGroup));
  const basesPresent = new Set(matches.map((m) => m.basis));

  const groups = useMemo(() => {
    const bySeason = new Map<number, CoachMatch[]>();
    for (const match of [...shown].reverse()) bySeason.set(match.season, [...(bySeason.get(match.season) ?? []), match]);
    return [...bySeason.entries()];
  }, [shown]);

  return (
    <div className={styles.block}>
      <h3 id="trenerkamper">Kampene</h3>

      {bars.length > 1 ? (
        <>
          <div className={styles.legend} aria-hidden="true">
            <span><i className={styles.swatchWin} />Seier</span>
            <span><i className={styles.swatchDraw} />Uavgjort</span>
            <span><i className={styles.swatchLoss} />Tap</span>
            {bars.some((bar) => bar.period) ? <span><i className={styles.swatchPeriod} />Regnet ut fra perioden</span> : null}
          </div>
          <div className={styles.stripeScroll}>
            <ol className={styles.stripe} aria-label="Sesonger. Velg en sesong for å se kampene.">
              {bars.map((bar) => {
                const selected = filters.sesong === bar.season;
                const label = bar.away
                  ? `${bar.season}: en annen trener`
                  : `${bar.season}: ${bar.wins} seire, ${bar.draws} uavgjort, ${bar.losses} tap${bar.period ? ", regnet ut fra perioden" : ""}`;
                return (
                  <li key={bar.season}>
                    <button
                      type="button"
                      className={`${styles.bar} ${bar.period ? styles.barPeriod : ""}`}
                      aria-pressed={selected}
                      aria-label={label}
                      title={label}
                      disabled={bar.away}
                      onClick={() => toggle("sesong", bar.season)}
                    >
                      <span className={styles.barTrack}>
                        {bar.away ? <span className={styles.barAway} /> : (
                          <>
                            <span className={styles.barLoss} style={{ height: `${(bar.losses / maxBar) * 100}%` }} />
                            <span className={styles.barDraw} style={{ height: `${(bar.draws / maxBar) * 100}%` }} />
                            <span className={styles.barWin} style={{ height: `${(bar.wins / maxBar) * 100}%` }} />
                          </>
                        )}
                      </span>
                      <span className={styles.barYear}>{String(bar.season).slice(2)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      ) : null}

      <div className={styles.filters} role="group" aria-label="Filtrer kampene">
        {groupsPresent.size > 1 ? (
          <FilterRow label="Turnering">
            {COMPETITION_GROUPS.filter((o) => groupsPresent.has(o.value)).map((o) => (
              <Chip key={o.value} on={filters.turnering === o.value} onClick={() => toggle("turnering", o.value)}>{o.label}</Chip>
            ))}
          </FilterRow>
        ) : null}
        {basesPresent.size > 1 ? (
          <FilterRow label="Grunnlag">
            {BASIS_FILTERS.filter((o) => basesPresent.has(o.basis)).map((o) => (
              <Chip key={o.value} on={filters.grunnlag === o.value} onClick={() => toggle("grunnlag", o.value)}>{o.label}</Chip>
            ))}
          </FilterRow>
        ) : null}
        <FilterRow label="Bane">
          <Chip on={filters.bane === "hjemme"} onClick={() => toggle("bane", "hjemme")}>Hjemme</Chip>
          <Chip on={filters.bane === "borte"} onClick={() => toggle("bane", "borte")}>Borte</Chip>
        </FilterRow>
        <FilterRow label="Resultat">
          <Chip on={filters.resultat === "S"} onClick={() => toggle("resultat", "S")}>Seier</Chip>
          <Chip on={filters.resultat === "U"} onClick={() => toggle("resultat", "U")}>Uavgjort</Chip>
          <Chip on={filters.resultat === "T"} onClick={() => toggle("resultat", "T")}>Tap</Chip>
        </FilterRow>
      </div>

      <div className={styles.status}>
        <p aria-live="polite">
          {filters.sesong !== undefined ? `${filters.sesong}: ` : ""}
          {shown.length} {shown.length === 1 ? "kamp" : "kamper"} · {sum.wins} seire, {sum.draws} uavgjort, {sum.losses} tap
          {filters.turnering === undefined ? " · uten treningskamper" : ""}
        </p>
        {filtered ? <button type="button" className={styles.reset} onClick={() => update({})}>Vis alle kampene</button> : null}
      </div>

      {groups.length === 0 ? (
        <p className={styles.empty}>Ingen kamper passer filtrene. Prøv å fjerne ett av dem.</p>
      ) : groups.map(([season, list], index) => {
        const t = coachTotals(list);
        return (
          <details key={season} className={styles.season} open={filtered || index === 0}>
            <summary>
              <span className={styles.seasonYear}>{season}</span>
              <span className={styles.seasonStats}>{list.length} kamper · {t.wins}–{t.draws}–{t.losses} · {t.goalsFor}–{t.goalsAgainst}</span>
            </summary>
            <ol className={styles.matches}>
              {list.map((match) => (
                <li key={match.matchId}>
                  <a href={match.url} className={styles.match}>
                    <span className={`${styles.date} num`}>{formatDateShort(match.date)}</span>
                    <span className={styles.opponent}>
                      <strong>{fixtureText(match)}</strong>
                      <span className="small muted">{match.competition}{match.decidedOnPenalties ? ` · ${match.wonOnPenalties ? "vant" : "tapte"} på straffer` : ""}</span>
                    </span>
                    <span className={styles.score}>
                      <ResultBadge result={match.result} shootout={shootoutFrom(match)} />
                      <span className="score num">{scoreText(match)}</span>
                    </span>
                    <span className={match.basis === "period" ? styles.tagPeriod : styles.tag}>{BASIS_LABELS[match.basis]}</span>
                  </a>
                </li>
              ))}
            </ol>
            <p className={styles.seasonLink}><a href={`/sesong/${season}`}>Hele sesongen {season} →</a></p>
          </details>
        );
      })}
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.filterRow} role="group" aria-label={label}>
      <span className={styles.filterLabel} aria-hidden="true">{label}</span>
      <div className={styles.chips}>{children}</div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className={styles.chip} aria-pressed={on} onClick={onClick}>{children}</button>;
}
