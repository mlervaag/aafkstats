"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { fold } from "@/lib/fold";
import type { PlayerRow, TimelineSeason } from "@/lib/player-register";
import styles from "./PlayerExplorer.module.css";
import { trackFilterOnce, useEmptySearchTracking } from "@/lib/analytics";

export type ExplorerSeason = TimelineSeason;

function span(row: Pick<PlayerRow, "first" | "last">): string {
  if (row.first === null || row.last === null) return "bare på benken";
  return row.first === row.last ? String(row.first) : `${row.first}–${row.last}`;
}

function kamper(n: number): string {
  return `${n} ${n === 1 ? "kamp" : "kamper"}`;
}

/** Fra og med denne andelen av den som spilte mest, har ruta lys tekst. */
const STRONG = 0.45;

/**
 * Hvor mye farge ruta får, i prosent.
 *
 * Hopper over 60–75: der er flaten for mørk for mørk tekst og for lys for lys
 * tekst, i begge modus. Kontrasten var 3,4 på det svakeste.
 */
function tileStrength(share: number): number {
  return Math.round(share < STRONG ? 25 + share * 75 : 76 + ((share - STRONG) / (1 - STRONG)) * 24);
}

/** Dekningen av en sesong, sagt med ord, til skjermlesere og verktøytips. */
function seasonLabel(season: ExplorerSeason): string {
  if (season.players === 0) return `${season.season}: ingen kamper med kjente spillere`;
  return `${season.season}: ${season.players} spillere${season.known ? "" : ", bare målscorerne kjent"}`;
}

/**
 * Finn en spiller med en gang.
 *
 * De fleste som kommer til /spillere, leter etter ett navn. Søket står derfor
 * øverst og svarer mens man skriver, på etternavn og fornavn, uten å bry seg om
 * aksenter (Örn, Aarøy, Aarøe).
 */
export function PlayerFinder({ rows }: { rows: PlayerRow[] }) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const id = useId();
  const keys = useMemo(() => rows.map((row) => fold(row.name)), [rows]);
  const hits = useMemo(() => {
    const words = fold(deferred.trim()).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return rows
      .filter((_, index) => words.every((word) => keys[index]!.split(/[\s-]+/).some((part) => part.startsWith(word))))
      .slice(0, 12);
  }, [deferred, keys, rows]);
  useEmptySearchTracking("players", deferred, deferred.trim() !== "" && hits.length === 0);

  return (
    <div className={styles.finder}>
      <label htmlFor={id}>Finn en spiller</label>
      <input
        id={id}
        type="search"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Skriv et navn, for eksempel Ytterland"
      />
      {deferred.trim() !== "" && (
        <div className={styles.hits} aria-live="polite">
          {hits.length === 0 ? (
            <p className={styles.noHits}>
              Ingen spiller med det navnet. Personer uten kamper, som trenere og
              styremedlemmer, finner du i <Link href="/personer">personregisteret</Link>.
            </p>
          ) : (
            <ol>
              {hits.map((row) => (
                <li key={row.id}>
                  <Link href={`/personer/${row.id}`}>
                    <span className={styles.hitName}>{row.name}</span>
                    <span className={styles.hitSpan}>{span(row)}</span>
                    <span className={styles.hitFigures}>
                      {kamper(row.played)}{row.goals > 0 ? ` · ${row.goals} mål` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

/** Hvor mange rader et tiår viser før «Vis alle». */
const FIRST_ROWS = 25;

/**
 * Årgangene: hvem som spilte når.
 *
 * ## Hvorfor en tidslinje og ikke en liste
 *
 * En alfabetisk liste over 600 navn svarer bare på «finnes X?», og det gjør
 * søket bedre. Det leseren ikke kan slå opp, er sammenhengen: hvem spilte
 * sammen, hvem tok over, hvem bar et tiår. Tidslinjen viser hvor mange
 * spillere arkivet kjenner for hver sesong, og tiåret man velger, brettes ut
 * med én rad per spiller og én rute per sesong, mørkere jo flere kamper.
 *
 * ## Dekningen skal synes
 *
 * Før 1982 er nesten bare målscorerne kjent. Sesongene der under halvparten av
 * kampene har lagoppstilling, er skravert, og tiåret sier det med ord. Ellers
 * ville 1960-tallet sett ut som et tiår med få spillere.
 */
export function PlayerDecades({
  rows,
  seasons,
  initialDecade,
}: {
  rows: PlayerRow[];
  seasons: ExplorerSeason[];
  initialDecade: number;
}) {
  const [decade, setDecade] = useState(initialDecade);
  const [expanded, setExpanded] = useState(false);

  // Tiåret står i adressen, så en lenke kan peke rett på 1980-tallet. Lest
  // etter første tegning: sida er statisk, og adressen finnes bare i nettleseren.
  useEffect(() => {
    const value = Number(new URLSearchParams(window.location.search).get("tiar"));
    if (Number.isInteger(value) && value % 10 === 0 && seasons.some((s) => s.season >= value && s.season < value + 10)) {
      setDecade(value);
    }
  }, [seasons]);

  const choose = (value: number): void => {
    if (value !== decade) trackFilterOnce("players", "decade");
    setDecade(value);
    setExpanded(false);
    const url = new URL(window.location.href);
    url.searchParams.set("tiar", String(value));
    window.history.replaceState(null, "", url);
  };

  const max = Math.max(...seasons.map((s) => s.players), 1);
  const decades = useMemo(() => {
    const groups = new Map<number, ExplorerSeason[]>();
    for (const season of seasons) {
      const key = Math.floor(season.season / 10) * 10;
      groups.set(key, [...(groups.get(key) ?? []), season]);
    }
    return [...groups.entries()].map(([start, list]) => ({ start, seasons: list }));
  }, [seasons]);

  const years = Array.from({ length: 10 }, (_, i) => decade + i);
  const coverage = new Map(seasons.map((s) => [s.season, s]));
  const unknownYears = years.filter((year) => {
    const season = coverage.get(year);
    return season && season.players > 0 && !season.known;
  });

  const inDecade = useMemo(() => rows
    .map((row) => {
      const own = row.seasons.filter(([season]) => season >= decade && season < decade + 10);
      return {
        row,
        bySeason: new Map(own.map(([season, played, goals]) => [season, { played, goals }])),
        played: own.reduce((sum, [, played]) => sum + played, 0),
        goals: own.reduce((sum, [, , goals]) => sum + goals, 0),
      };
    })
    .filter((entry) => entry.played > 0)
    .sort((a, b) => b.played - a.played || b.goals - a.goals || a.row.name.localeCompare(b.row.name, "nb")),
  [rows, decade]);

  const debutants = inDecade.filter((entry) => entry.row.first !== null && entry.row.first >= decade).length;
  const topScorer = [...inDecade].sort((a, b) => b.goals - a.goals)[0];
  const shown = expanded ? inDecade : inDecade.slice(0, FIRST_ROWS);
  const cellMax = Math.max(...inDecade.flatMap((entry) => [...entry.bySeason.values()].map((s) => s.played)), 1);

  return (
    <div className={styles.decades}>
      <div className={styles.timeline} role="group" aria-label="Velg tiår">
        {decades.map((group) => (
          <button
            key={group.start}
            type="button"
            className={styles.decadeButton}
            style={{ flexGrow: group.seasons.length }}
            aria-pressed={group.start === decade}
            onClick={() => choose(group.start)}
          >
            <span className={styles.bars} aria-hidden="true">
              {group.seasons.map((season) => (
                <span
                  key={season.season}
                  className={season.known ? styles.bar : `${styles.bar} ${styles.barThin}`}
                  style={{ height: `${Math.max(season.players > 0 ? 4 : 0, (season.players / max) * 100)}%` }}
                  title={seasonLabel(season)}
                />
              ))}
            </span>
            <span className={styles.decadeLabel}>
              <span className={styles.labelLong}>{group.start}</span>
              <span className={styles.labelShort}>’{String(group.start).slice(2)}</span>
            </span>
            <span className="sr-only">-tallet</span>
          </button>
        ))}
      </div>
      <p className={styles.legend}>
        <span><i className={styles.keyKnown} aria-hidden="true" /> Spillere brukt, laget kjent</span>
        <span><i className={styles.keyThin} aria-hidden="true" /> Bare målscorerne kjent</span>
      </p>

      <section className={styles.panel} aria-live="polite" aria-labelledby={`tiar-${decade}`}>
        <header className={styles.panelHeader}>
          <h3 id={`tiar-${decade}`}>{decade}-tallet</h3>
          <p>
            {inDecade.length === 0 ? (
              <>Arkivet kjenner ingen spillere fra dette tiåret ennå.</>
            ) : (
              <>
                {inDecade.length} {inDecade.length === 1 ? "spiller" : "spillere"} i arkivet
                {debutants > 0 && debutants < inDecade.length ? `, ${debutants} av dem debuterte i tiåret` : ""}.
                {" "}Flest kamper: <Link href={`/personer/${inDecade[0]!.row.id}`}>{inDecade[0]!.row.name}</Link> ({inDecade[0]!.played}).
                {topScorer && topScorer.goals > 0 && (
                  <> Flest mål: <Link href={`/personer/${topScorer.row.id}`}>{topScorer.row.name}</Link> ({topScorer.goals}).</>
                )}
              </>
            )}
          </p>
          {unknownYears.length > 0 && (
            <p className={styles.caveat}>
              {unknownYears.length >= years.filter((y) => (coverage.get(y)?.players ?? 0) > 0).length
                ? "Arkivet har nesten ingen lagoppstillinger fra dette tiåret. Spillerne her er de som står som målscorere i kampreferatene, ikke hele laget, og kamptallene er for lave."
                : `For ${unknownYears.length === 1 ? unknownYears[0] : `${unknownYears.length} av sesongene`} kjenner arkivet bare målscorerne, ikke hele laget.`}
            </p>
          )}
        </header>

        {inDecade.length > 0 && (
          <div className={styles.register} style={{ ["--cells" as string]: 10 }}>
            <div className={styles.registerHead} aria-hidden="true">
              <span>Spiller</span>
              <span className={styles.yearHead}>
                {years.map((year) => <span key={year}>{`’${String(year).slice(2)}`}</span>)}
              </span>
              <span className={styles.figure}>Kamper</span>
              <span className={styles.figure}>Mål</span>
            </div>
            <ol className={styles.registerRows}>
              {shown.map(({ row, bySeason, played, goals }) => (
                <li key={row.id}>
                  <Link href={`/personer/${row.id}`} className={styles.registerRow}>
                    <span className={styles.who}>
                      <span className={styles.name}>{row.name}</span>
                      <span className={styles.career}>{span(row)} · {kamper(row.played)} i alt</span>
                    </span>
                    <span className={styles.cells}>
                      {years.map((year) => {
                        const season = bySeason.get(year);
                        const inside = row.first !== null && row.last !== null && year >= row.first && year <= row.last;
                        if (!season) {
                          return <span key={year} className={inside ? `${styles.cell} ${styles.cellGap}` : styles.cell} />;
                        }
                        const strength = Math.min(1, season.played / cellMax);
                        return (
                          <span
                            key={year}
                            className={`${styles.cell} ${styles.cellOn}${strength >= STRONG ? ` ${styles.cellStrong}` : ""}`}
                            style={{ ["--strength" as string]: `${tileStrength(strength)}%` }}
                            title={`${year}: ${kamper(season.played)}${season.goals > 0 ? `, ${season.goals} mål` : ""}`}
                          >
                            <span className={styles.cellNumber}>{season.played}</span>
                          </span>
                        );
                      })}
                    </span>
                    <span className={styles.figure}><span className="sr-only">Kamper i tiåret: </span>{played}</span>
                    <span className={styles.figure}><span className="sr-only">Mål i tiåret: </span>{goals > 0 ? goals : "–"}</span>
                  </Link>
                </li>
              ))}
            </ol>
            <p className={styles.registerNote}>
              Rutene er sesongene, mørkere jo flere kamper. Tallene til høyre gjelder tiåret,
              med treningskamper. En tom ramme er en sesong i karrieren uten kamper i arkivet.
            </p>
            {inDecade.length > FIRST_ROWS && (
              <button type="button" className={styles.more} onClick={() => setExpanded((value) => !value)}>
                {expanded ? "Vis færre" : `Vis alle ${inDecade.length} fra ${decade}-tallet`}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
