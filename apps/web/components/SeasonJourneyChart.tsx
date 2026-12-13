"use client";

import { useState } from "react";
import type { JourneySeason, Spell } from "@aafkstats/query";
import { tierName } from "@/lib/tier";
import styles from "./SeasonJourney.module.css";


/**
 * Nivå og sluttplassering for hver seriesesong, som én linje.
 *
 * Hver periode på et nivå er en flate i nivåets bånd, like bred som perioden
 * varte, så trappa opp og ned og lengden på hvert opphold leses direkte.
 *
 * Hvert nivå er et eget bånd, med 1. plass øverst i båndet og sisteplass
 * nederst, så linja hopper mellom båndene ved opp- og nedrykk. Båndene er like
 * høye uansett hvor mange lag serien hadde, fordi det er plasseringen i serien
 * som betyr noe, ikke antallet lag under.
 *
 * Flata strekkes i bredden, så tekst står i HTML over og ved siden av, aldri i
 * selve SVG-en.
 */
export function SeasonJourneyChart({ seasons, spells, maxTier }: { seasons: JourneySeason[]; spells: Spell[]; maxTier: number }) {
  const [active, setActive] = useState<number | null>(null);
  if (seasons.length < 2) return null;

  const width = 1000;
  const band = 100;
  const height = band * maxTier;
  const pad = 12;
  const first = seasons[0]!.season;
  const span = seasons.at(-1)!.season - first + 1;
  const x = (season: number) => ((season - first + 0.5) / span) * width;
  const y = (s: JourneySeason) =>
    (s.tier - 1) * band + pad + ((s.position - 1) / Math.max(1, s.teams - 1)) * (band - pad * 2);
  const points = seasons.map((s) => `${x(s.season).toFixed(1)},${y(s).toFixed(1)}`).join(" ");
  const left = (season: number) => ((season - first) / span) * width;
  const decades = seasons.filter((s) => s.season % 10 === 0).map((s) => s.season);
  const current = active === null ? null : seasons[active] ?? null;

  function pick(clientX: number, rect: DOMRect) {
    const share = (clientX - rect.left) / rect.width;
    const index = Math.min(seasons.length - 1, Math.max(0, Math.floor(share * span)));
    setActive(index);
  }

  return (
    <figure className={styles.figure}>
      <div className={styles.chart} style={{ ["--tiers" as string]: maxTier }}>
        <div className={styles.tierLabels} aria-hidden="true">
          {Array.from({ length: maxTier }, (_, i) => (
            <span key={i}>{tierName(i + 1)}</span>
          ))}
        </div>
        <div
          className={styles.plot}
          onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setActive(null)}
          onTouchStart={(e) => pick(e.touches[0]!.clientX, e.currentTarget.getBoundingClientRect())}
          onTouchMove={(e) => pick(e.touches[0]!.clientX, e.currentTarget.getBoundingClientRect())}
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`Nivå og plassering i serien hver sesong fra ${first} til ${seasons.at(-1)!.season}. Periodene står i lista under.`}
          >
            {Array.from({ length: maxTier }, (_, i) => (
              <rect key={i} x="0" y={i * band} width={width} height={band} className={styles.band} />
            ))}
            {spells.map((spell) => (
              <rect
                key={spell.from}
                x={left(spell.from)}
                y={(spell.tier - 1) * band}
                width={left(spell.to + 1) - left(spell.from)}
                height={band}
                className={styles[`spell${Math.min(spell.tier, 3)}`]}
              />
            ))}
            {decades.map((d) => (
              <line key={d} x1={x(d) - (0.5 * width) / span} x2={x(d) - (0.5 * width) / span} y1="0" y2={height} className={styles.grid} vectorEffect="non-scaling-stroke" />
            ))}
            {current && (
              <line x1={x(current.season)} x2={x(current.season)} y1="0" y2={height} className={styles.guide} vectorEffect="non-scaling-stroke" />
            )}
            <polyline points={points} className={styles.line} vectorEffect="non-scaling-stroke" />
          </svg>
          {spells.filter((spell) => spell.seasons >= 6).map((spell) => (
            <span
              key={spell.from}
              className={styles.spellLabel}
              style={{
                left: `${(left(spell.from) / width) * 100}%`,
                maxWidth: `${((left(spell.to + 1) - left(spell.from)) / width) * 100}%`,
                top: `${((spell.tier - 1) / maxTier) * 100}%`,
              }}
              aria-hidden="true"
            >
              {spell.from}–{String(spell.to).slice(2)}
            </span>
          ))}
          {current && (
            <span
              className={styles.dot}
              style={{ left: `${(x(current.season) / width) * 100}%`, top: `${(y(current) / height) * 100}%` }}
              aria-hidden="true"
            />
          )}
          {current && (
            <div
              className={styles.tooltip}
              style={{
                left: `${(x(current.season) / width) * 100}%`,
                transform: `translateX(${x(current.season) / width > 0.6 ? "-100%" : "0"})`,
              }}
              role="status"
            >
              <strong>{current.season}</strong>
              <span>{current.position}. plass av {current.teams}{current.inProgress ? " (pågår)" : ""}</span>
              <span>{current.competition}</span>
              {current.promoted && <span className={styles.up}>Opprykk</span>}
              {current.relegated && <span className={styles.down}>Nedrykk</span>}
            </div>
          )}
        </div>
        <div className={styles.axis} aria-hidden="true">
          {decades.map((d) => (
            <span key={d} style={{ left: `${((d - first) / span) * 100}%` }}>{d}</span>
          ))}
        </div>
      </div>
      <figcaption className="small muted">
        Hvert bånd er ett nivå i seriesystemet. Flatene er periodene på hvert nivå, og linja er plasseringen, med 1. plass øverst i båndet.
        Pek eller trykk på grafen for å se en sesong.
      </figcaption>
    </figure>
  );
}
