"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { fold } from "@/lib/fold";
import type { PersonSummary } from "@/lib/people";
import styles from "./PeopleDirectory.module.css";

/** En person i registeret, med kamptallene slik spillersiden teller dem. */
export type DirectoryPerson = PersonSummary & { played: number; goals: number; firstPlayed: number | null; lastPlayed: number | null;
  /** Kampene klubben har oppgitt, for spillere arkivet ikke har kampene til. */
  reported: { value: number; from: number | null; to: number | null } | null;
};

const FILTERS = [
  { id: "all", label: "Alle" },
  { id: "player", label: "Spillere" },
  { id: "coach", label: "Trenere" },
  { id: "organization", label: "Organisasjon" },
  { id: "honorary", label: "Heder" },
] as const;

type FilterId = typeof FILTERS[number]["id"];

const ROLE_LABELS: Record<string, string> = {
  coach: "Trener",
  sporting_staff: "Sportslig apparat",
  board: "Styre",
  administration: "Administrasjon",
  honorary: "Heder",
  founder: "Stifter",
  project: "Anlegg og prosjekt",
};

const POSITION_LABELS: Record<string, string> = {
  keeper: "Keeper",
  forsvar: "Forsvar",
  midtbane: "Midtbane",
  angrep: "Angrep",
};

function belongsTo(person: DirectoryPerson, filter: FilterId): boolean {
  if (filter === "all") return true;
  if (filter === "player") return person.played > 0 || person.appearances > 0 || person.reported !== null || person.position !== null || person.role_categories.includes("player");
  if (filter === "coach") return person.role_categories.includes("coach");
  if (filter === "honorary") return person.role_categories.includes("honorary");
  return person.role_categories.some((role) => ["board", "administration", "sporting_staff", "founder", "project"].includes(role));
}

/**
 * Etternavnet, for sortering.
 *
 * Registeret sto sortert på fornavn, så «Adam Örn Arnarson» kom først og
 * «Georg Haller» lå under G. Den som leter i et personregister leter på
 * etternavn — og for de eldre er etternavnet det eneste kildene er enige om.
 */
function surname(name: string): string {
  const parts = name.trim().split(/\s+/);
  // Ikke gjennom `fold`: den folder bort diakritiske tegn, og da havner
  // «Åkeby» mellom «Agdestein» og «Amdam». Å er en egen bokstav sist i
  // alfabetet, og en norsk leser ser det med én gang.
  return [parts.at(-1) ?? name, ...parts.slice(0, -1)].join(" ");
}

/** Bokstaven en person sorteres under: etternavnets første. */
function initial(name: string): string {
  return surname(name).charAt(0).toLocaleUpperCase("nb");
}

/** Lista delt på forbokstav, i den rekkefølgen den allerede står. */
function groups(people: DirectoryPerson[]): [string, DirectoryPerson[]][] {
  const result: [string, DirectoryPerson[]][] = [];
  for (const person of people) {
    const letter = initial(person.name);
    const last = result.at(-1);
    if (last && last[0] === letter) last[1].push(person);
    else result.push([letter, [person]]);
  }
  return result;
}

/** Hvor mange personer som vises før «vis flere». */
const PAGE = 100;

const kamper = (n: number) => `${n} ${n === 1 ? "kamp" : "kamper"}`;

/**
 * Én linje om hva arkivet faktisk har på personen.
 *
 * Sto som «116 registrerte kamptropper» mens spillersiden sa 86 kamper spilt:
 * to tall for det samme, og leseren så det ene bli til det andre ved et klikk.
 * Nå står kampene spilt, talt likt med spillersiden (spillerindeksen).
 */
function summary(person: DirectoryPerson): string {
  if (person.played > 0) return `${kamper(person.played)}${person.goals > 0 ? ` · ${person.goals} mål` : ""}`;
  if (person.appearances > 0) return "I kamptroppen, uten spilte kamper";
  if (person.role_count > 0) return `${person.role_count} ${person.role_count === 1 ? "kildeført rolle" : "kildeførte roller"}`;
  if (person.reported) return `${kamper(person.reported.value)} ifølge klubben`;
  return "";
}

function period(person: DirectoryPerson): string | null {
  // Kampene først: en målscorer fra 1950-tallet står ikke i noen kamptropp,
  // men har spilt. Indeksen kjenner ham; people-viewet gjør det ikke.
  const from = person.firstPlayed ?? person.first_season ?? (person.first_role_year ? Number(person.first_role_year) : null) ?? person.reported?.from ?? null;
  const to = person.lastPlayed ?? person.last_season ?? (person.last_role_year ? Number(person.last_role_year) : null) ?? person.reported?.to ?? null;
  if (from === null) return null;
  return to !== null && to !== from ? `${from}–${to}` : String(from);
}

export function PeopleDirectory({ people }: { people: DirectoryPerson[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const reset = (): void => setLimit(PAGE);

  const counts = useMemo(() => new Map(
    FILTERS.map((entry) => [entry.id, people.filter((person) => belongsTo(person, entry.id)).length]),
  ), [people]);

  const visible = useMemo(() => {
    const needle = fold(deferredQuery.trim());
    return people
      .filter((person) => {
        if (!belongsTo(person, filter)) return false;
        if (!needle) return true;
        const labels = person.role_categories.map((role) => ROLE_LABELS[role] ?? role);
        return fold([person.name, person.nationality, person.position, ...labels].filter(Boolean).join(" ")).includes(needle);
      })
      .sort((a, b) => surname(a.name).localeCompare(surname(b.name), "nb"));
  }, [deferredQuery, filter, people]);

  const shown = visible.slice(0, limit);

  return (
    <div className={styles.directory}>
      <div className={styles.controls}>
        <label className={styles.search}>
          <span>Søk etter navn, rolle eller nasjonalitet</span>
          <input
            type="search"
            value={query}
            onChange={(event) => { setQuery(event.target.value); reset(); }}
            placeholder="For eksempel Haller, trener eller Danmark"
          />
        </label>
        <div className={styles.filters} role="group" aria-label="Filtrer personer">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={filter === entry.id}
              onClick={() => { setFilter(entry.id); reset(); }}
            >
              {entry.label}<span>{counts.get(entry.id) ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      <p className={styles.resultCount} aria-live="polite">
        {shown.length < visible.length
          ? `Viser ${shown.length} av ${visible.length} personer`
          : `${visible.length} ${visible.length === 1 ? "person" : "personer"}`}
      </p>

      {visible.length > 0 ? (
        // Et register i bokstavrekkefølge, som bakerst i en årbok: én linje per
        // person under hver bokstav. Kortene som sto her før, ga 17 000 piksler
        // med like bokser, og navnet druknet i merkelapper.
        <div className={styles.register}>
          {groups(shown).map(([letter, group]) => (
            <section key={letter} className={styles.letter} aria-label={letter}>
              <h2 aria-hidden="true">{letter}</h2>
              <ol>
                {group.map((person) => {
                  const labels = new Set(person.role_categories.map((role) => ROLE_LABELS[role] ?? role));
                  if (person.played > 0 || person.appearances > 0 || person.position || person.reported) labels.add(POSITION_LABELS[person.position ?? ""] ?? "Spiller");
                  return (
                    <li key={person.id}>
                      <Link href={`/personer/${person.id}`} className={styles.row}>
                        <span className={styles.rowName}>{person.name}</span>
                        <span className={styles.rowRoles}>{[...labels].slice(0, 3).join(" · ")}</span>
                        <span className={styles.rowPeriod}>{period(person) ?? ""}</span>
                        <span className={styles.rowFigure}>{summary(person)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <h2>Ingen treff</h2>
          <p>Prøv et annet navn eller fjern et filter.</p>
        </div>
      )}

      {shown.length < visible.length ? (
        <button type="button" className={styles.more} onClick={() => setLimit((current) => current + PAGE)}>
          Vis {Math.min(PAGE, visible.length - shown.length)} til
        </button>
      ) : null}
    </div>
  );
}
