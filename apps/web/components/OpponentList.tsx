"use client";

import { useMemo, useState } from "react";
import type { OpponentSummary } from "@/lib/archive";
import { fold } from "@/lib/fold";

type SortKey = "name" | "played" | "wins" | "losses";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "played", label: "Flest kamper" },
  { key: "wins", label: "Flest seire" },
  { key: "losses", label: "Flest tap" },
  { key: "name", label: "Alfabetisk" },
];

/**
 * Så mange lag vises før «Vis alle».
 *
 * Hele lista er over 30 skjermer på en telefon, og halvparten av lagene har AaFK
 * møtt én eller to ganger. De som er igjen, finnes med søket eller ett trykk.
 */
const PREVIEW = 40;

/**
 * Lista over alle motstanderne arkivet har møtt.
 *
 * «Hvem har vi møtt flest ganger» og «hvor står vi mot Brann» er de to spørsmålene
 * lista får. Rekkefølgen svarer på det første og søket på det andre. Lista begynte
 * før på A, og da var Aberdeen og Aksla det første leseren møtte.
 *
 * Målene lå allerede i `opponents`-viewet og ble ikke vist noe sted. En
 * innbyrdes statistikk uten målforskjell er halve tabellen.
 */
export function OpponentList({ opponents }: { opponents: OpponentSummary[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("played");
  const [all, setAll] = useState(false);

  const visible = useMemo(() => {
    const needle = fold(query.trim());
    const filtered = needle === ""
      ? opponents
      : opponents.filter((o) =>
          fold(o.opponent).includes(needle) || fold(o.city ?? "").includes(needle),
        );
    const sorted = [...filtered];
    // Alfabetisk er allerede rekkefølgen fra basen. De tre andre sorterer
    // synkende, med navnet som stille andrenøkkel så like tall ikke bytter plass
    // mellom to tegninger.
    if (sort !== "name") {
      sorted.sort((a, b) => b[sort] - a[sort] || a.opponent.localeCompare(b.opponent, "nb"));
    }
    return sorted;
  }, [opponents, query, sort]);
  const shown = all || query.trim() !== "" ? visible : visible.slice(0, PREVIEW);

  return (
    <>
      <div className="opponent-controls">
        <label className="sr-only" htmlFor="motstander-sok">Søk etter motstander</label>
        <input
          id="motstander-sok"
          type="search"
          className="opponent-search"
          placeholder="Søk etter lag eller by …"
          value={query}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="opponent-sorts" role="group" aria-label="Sorter lista">
          {SORTS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={option.key === sort ? "is-active" : undefined}
              aria-pressed={option.key === sort}
              onClick={() => setSort(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bare når det faktisk er filtrert. «Viser 165 av 165» er støy, men en
          skjermleser skal likevel få vite at treffmengden endret seg. */}
      <p className={query.trim() === "" ? "sr-only" : "small muted opponent-count"} aria-live="polite">
        Viser {visible.length} av {opponents.length} lag.
      </p>

      {visible.length === 0 ? (
        <p className="prose">Ingen lag matcher søket.</p>
      ) : (
        <div className="opponent-list">
          {shown.map((opponent) => (
            <a href={opponent.url} key={opponent.id}>
              <span>
                <strong>{opponent.opponent}</strong>
                {opponent.city && <small>{opponent.city}</small>}
              </span>
              {/* Et lag kan stå her uten en eneste spilt kamp — den ene kampen
                  mot det ble avlyst. «0 S · 0 U · 0 T» og «0–0» leses da som
                  en statistikk, og 0–0 som et resultat. */}
              {opponent.played === 0 ? (
                <span className="muted opponent-unplayed">Ingen spilte kamper</span>
              ) : (
                <>
                  <span className="record-line num">
                    {opponent.wins} S · {opponent.draws} U · {opponent.losses} T
                  </span>
                  <span className="num muted opponent-goals">
                    {opponent.goalsFor}–{opponent.goalsAgainst}
                  </span>
                  <span className="num muted">
                    {opponent.played} {opponent.played === 1 ? "kamp" : "kamper"}
                  </span>
                </>
              )}
            </a>
          ))}
        </div>
      )}
      {shown.length < visible.length && (
        <button type="button" className="show-all" onClick={() => setAll(true)}>
          Vis alle {visible.length} lagene
        </button>
      )}
    </>
  );
}
