import Link from "next/link";
import { getPlayerIndex, getPlayerTimeline } from "@/lib/player-register";
import explorer from "./PlayerExplorer.module.css";
import styles from "./HomePlayers.module.css";

/**
 * Spillerne på forsida.
 *
 * Forsida lenket til «Personer» i en liste, og ingenting mer. Spillerne er det
 * folk husker en klubb for, og arkivet vet mye om dem. Her står den samme
 * tidslinjen som på /spillere, der hvert tiår er en lenke rett inn i det
 * tiåret, og ved siden av: hvem som er brukt mest i år, og de to som har
 * flest kamper og mål gjennom tidene.
 */
export function HomePlayers() {
  const index = getPlayerIndex();
  const timeline = getPlayerTimeline();
  const current = timeline.at(-1)!;
  const playing = index.filter((entry) => entry.played > 0).length;
  const max = Math.max(...timeline.map((season) => season.players), 1);
  const decades = [...new Set(timeline.map((season) => Math.floor(season.season / 10) * 10))];

  const thisYear = index
    .map((entry) => ({ entry, season: entry.perSeason.find((s) => s.season === current.season) }))
    .filter((row): row is { entry: typeof row.entry; season: NonNullable<typeof row.season> } => row.season !== undefined)
    .sort((a, b) => b.season.played - a.season.played || b.season.goals - a.season.goals || a.entry.name.localeCompare(b.entry.name, "nb"))
    .slice(0, 5);
  const mostPlayed = [...index].sort((a, b) => b.playedCounting - a.playedCounting)[0];
  const mostGoals = [...index].sort((a, b) => b.goalsCounting - a.goalsCounting)[0];

  return (
    <section className={`content-section ${styles.section}`} aria-labelledby="home-players-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Spillerne</p>
          <h2 id="home-players-title">{playing.toLocaleString("nb-NO")} spillere, tiår for tiår</h2>
        </div>
        <Link href="/spillere">Alle spillerne →</Link>
      </div>
      <div className={styles.grid}>
        <div>
          <nav className={explorer.timeline} aria-label="Spillerne per tiår">
            {decades.map((decade) => {
              const seasons = timeline.filter((season) => season.season >= decade && season.season < decade + 10);
              return (
                <Link
                  key={decade}
                  href={`/spillere?tiar=${decade}#argangene`}
                  className={explorer.decadeButton}
                  style={{ flexGrow: seasons.length }}
                >
                  <span className={`${explorer.bars} ${styles.bars}`} aria-hidden="true">
                    {seasons.map((season) => (
                      <span
                        key={season.season}
                        className={season.known ? explorer.bar : `${explorer.bar} ${explorer.barThin}`}
                        style={{ height: `${Math.max(season.players > 0 ? 4 : 0, (season.players / max) * 100)}%` }}
                      />
                    ))}
                  </span>
                  <span className={explorer.decadeLabel}>
                    <span className={explorer.labelLong}>{decade}</span>
                    <span className={explorer.labelShort}>’{String(decade).slice(2)}</span>
                  </span>
                  <span className="sr-only">-tallet</span>
                </Link>
              );
            })}
          </nav>
          <p className={styles.caption}>
            Spillere brukt per sesong. Skravert: bare målscorerne er kjent, ikke hele laget.
            Velg et tiår for å se hvem som spilte.
          </p>
        </div>
        <div className={styles.side}>
          <h3>Mest brukt i {current.season}</h3>
          <ol className={styles.list}>
            {thisYear.map(({ entry, season }) => (
              <li key={entry.id}>
                <Link href={`/personer/${entry.id}`}>{entry.name}</Link>
                <span>{season.played} {season.played === 1 ? "kamp" : "kamper"}{season.goals > 0 ? ` · ${season.goals} mål` : ""}</span>
              </li>
            ))}
          </ol>
          <h3>Gjennom tidene</h3>
          <ol className={styles.list}>
            {mostPlayed && (
              <li>
                <Link href={`/personer/${mostPlayed.id}`}>{mostPlayed.name}</Link>
                <span>flest kamper, {mostPlayed.playedCounting}</span>
              </li>
            )}
            {mostGoals && (
              <li>
                <Link href={`/personer/${mostGoals.id}`}>{mostGoals.name}</Link>
                <span>flest mål, {mostGoals.goalsCounting}</span>
              </li>
            )}
          </ol>
        </div>
      </div>
    </section>
  );
}
