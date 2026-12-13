import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/lib/metadata";
import { JsonLd } from "@/components/JsonLd";
import { collectionJsonLd } from "@/lib/jsonld";
import { PlayerDecades, PlayerFinder } from "@/components/people/PlayerExplorer";
import { getPlayerIndex, getPlayerTimeline, rankOf, toPlayerRow, type PlayerIndexEntry } from "@/lib/player-register";
import { LINEUPS_FROM_SEASON } from "@/lib/player-career";
import styles from "./Players.module.css";

const DESCRIPTION = "Alle som har spilt for AaFK i arkivet: finn en spiller, se hvem som bar hvert tiår, og hvem som har flest kamper og mål.";

export const metadata: Metadata = pageMetadata("Spillerne", DESCRIPTION, "/spillere", "website");

/** Hvor mange plasser toppene viser. */
const TOP = 10;

interface Ranked {
  entry: PlayerIndexEntry;
  value: number;
  rank: number;
  shared: boolean;
}

/** Topp-lista med delt plass ved like tall, som på /rekorder. */
function ranked(index: PlayerIndexEntry[], value: (entry: PlayerIndexEntry) => number): Ranked[] {
  const values = index.map(value);
  const sorted = [...index].filter((entry) => value(entry) > 0).sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name, "nb"));
  const cut = sorted[TOP - 1] ? value(sorted[TOP - 1]!) : 0;
  return sorted
    .filter((entry, position) => position < TOP || value(entry) === cut)
    .map((entry) => {
      const place = rankOf(values, value(entry))!;
      return { entry, value: value(entry), rank: place.rank, shared: place.shared > 1 };
    });
}

function TopList({ title, unit, rows }: { title: string; unit: string; rows: Ranked[] }) {
  const max = rows[0]?.value ?? 1;
  return (
    <div className={styles.top}>
      <h3>{title}</h3>
      <ol>
        {rows.map(({ entry, value, rank, shared }, position) => (
          <li key={entry.id}>
            <span className={styles.rank} aria-label={shared ? `Delt ${rank}.-plass` : `${rank}.-plass`}>
              {position > 0 && shared && rows[position - 1]!.rank === rank ? "" : rank}
            </span>
            <span className={styles.topWho}>
              <Link href={`/personer/${entry.id}`}>{entry.name}</Link>
              <span>{entry.firstSeason === entry.lastSeason ? entry.firstSeason : `${entry.firstSeason}–${entry.lastSeason}`}</span>
            </span>
            <span className={styles.topValue}>
              {value}<span className="sr-only"> {unit}</span>
            </span>
            <span className={styles.topBar} aria-hidden="true" style={{ width: `${(value / max) * 100}%` }} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function PlayersPage() {
  const index = getPlayerIndex();
  const seasons = getPlayerTimeline();
  const playing = index.filter((entry) => entry.played > 0);
  const currentSeason = seasons.at(-1)!.season;
  const firstSeason = Math.min(...playing.map((entry) => entry.firstSeason!));

  const rows = index.map(toPlayerRow);
  const mostPlayed = ranked(index, (entry) => entry.playedCounting);
  const mostGoals = ranked(index, (entry) => entry.goalsCounting);
  const usedNow = seasons.at(-1)!.players;

  return (
    <article>
      <JsonLd
        data={collectionJsonLd({
          name: "Spillerne i AaFK-arkivet",
          description: DESCRIPTION,
          path: "/spillere",
          size: playing.length,
        })}
      />
      <header className={`page-header ${styles.header}`}>
        <p className="eyebrow">Spillerne</p>
        <h1>
          {playing.length.toLocaleString("nb-NO")} spillere.<br />
          <span className={styles.headSecond}>Hver med sine kamper.</span>
        </h1>
        <p className="lead">
          Alle som står med minst én kamp for AaFK i arkivet, fra målscorerne i
          referatene fra {firstSeason}-årene til de {usedNow} som er brukt i {currentSeason}.
          Hver spiller har en egen side med alle kampene, sesong for sesong.
        </p>
        <PlayerFinder rows={rows} />
        <p className={styles.related}>
          Se også <Link href="/trenere">trenerne</Link> og{" "}
          <Link href="/personer">hele personregisteret</Link>, med styret, lederne og æresmedlemmene.
        </p>
      </header>

      <section className="content-section" aria-labelledby="argangene">
        <div className="section-heading">
          <h2 id="argangene">Årgangene</h2>
          <span className="muted small">Spillere brukt per sesong, {seasons[0]?.season}–{currentSeason}</span>
        </div>
        <p className={styles.intro}>
          Hver strek er en sesong, og høyden er hvor mange spillere arkivet vet ble
          brukt. Velg et tiår for å se hvem som bar det, og når.
        </p>
        <PlayerDecades rows={rows} seasons={seasons} initialDecade={Math.floor(currentSeason / 10) * 10} />
      </section>

      <section className="content-section" aria-labelledby="toppene-tittel" id="toppene">
        <div className="section-heading">
          <h2 id="toppene-tittel">Flest kamper og mål</h2>
          <Link className="small" href="/rekorder">Alle rekordene →</Link>
        </div>
        <div className={styles.tops}>
          <TopList title="Kamper" unit="kamper" rows={mostPlayed} />
          <TopList title="Mål" unit="mål" rows={mostGoals} />
        </div>
        <p className={styles.note}>
          Serie, NM, europacup og kvalifisering; treningskamper er holdt utenfor. En
          kamp teller når spilleren startet eller kom inn. Lagoppstillingene er
          nesten komplette fra {LINEUPS_FROM_SEASON}, så spillere fra før det står
          med for få kamper. Målene er kjent mye lenger tilbake.
        </p>
      </section>
    </article>
  );
}
