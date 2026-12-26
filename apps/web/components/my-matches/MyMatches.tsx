"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ResultBadge } from "@/components/ResultBadge";
import { ShareButton } from "@/components/ShareButton";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatDateShort } from "@/lib/date";
import {
  exportMyMatches, matchUp, parseMyMatches, summarise, unpackMatches,
  type MyMatch, type MyMatchesData, type Tally,
} from "@/lib/my-matches";
import { encodeMatches, findLinked, LINK_KEY, listFromHash } from "@/lib/my-matches-link";
import { useMyMatches } from "@/lib/my-matches-store";
import { keepScores, readableScore, shootoutFrom } from "@/lib/score";
import styles from "./MyMatches.module.css";

function kamper(n: number): string {
  return `${n} ${n === 1 ? "kamp" : "kamper"}`;
}

function teams(match: Pick<MyMatch, "isHome" | "opponent">): string {
  return match.isHome ? `AaFK–${match.opponent}` : `${match.opponent}–AaFK`;
}

const scoreOf = (match: MyMatch) => readableScore({ ...match, status: "played", kickoff: null });

/** «AaFK–Molde FK 2–1», slik kampen står i setninger og i fila som lastes ned. */
function withScore(match: MyMatch): string {
  const { score, qualifier } = scoreOf(match);
  return `${teams(match)} ${score}${qualifier ? ` ${qualifier}` : ""}`;
}

type Loaded = { data: MyMatchesData; matches: MyMatch[] };

/**
 * Kampregisteret, hentet når siden åpnes.
 *
 * Det er samme fil for alle, og den sier ingenting om hvem som henter den.
 * Tallene regnes ut i nettleseren.
 */
function useRegister(): { loaded: Loaded | null; failed: boolean; retry: () => void } {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/mine-kamper/kamper.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<MyMatchesData>;
      })
      .then((data) => {
        setLoaded({ data, matches: unpackMatches(data) });
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);
  return { loaded, failed, retry: () => { setFailed(false); setAttempt((n) => n + 1); } };
}

function subscribeToHash(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** Tar lista ut av adressen, så den ikke blir med når siden lagres som bokmerke eller deles videre. */
function dropHash() {
  window.history.replaceState(null, "", window.location.pathname);
  window.dispatchEvent(new Event("hashchange"));
}

/**
 * Lista i en lenke fra en annen enhet.
 *
 * Den legges ikke inn uten at leseren sier ja: lenken kan komme fra noen andre,
 * og kamper som først er blandet inn, er ikke lette å skille ut igjen.
 */
function LinkedList({ stored, register, onAdd }: {
  stored: readonly string[];
  register: MyMatch[];
  onAdd: (ids: string[]) => boolean;
}) {
  const fragment = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => "");
  const linked = useMemo(() => listFromHash(fragment), [fragment]);
  const [message, setMessage] = useState("");
  const found = useMemo(() => (Array.isArray(linked) ? findLinked(linked, register) : null), [linked, register]);

  if (linked === "broken") {
    return (
      <div className={styles.linked}>
        <p>Lenken er kuttet eller ødelagt, så lista lot seg ikke lese. Lag en ny på den andre enheten.</p>
        <div className={styles.actions}><button type="button" className="button-link secondary" onClick={dropHash}>Lukk</button></div>
      </div>
    );
  }
  if (!found) return message ? <p className={styles.linked} role="status">{message}</p> : null;

  const added = found.ids.filter((id) => !stored.includes(id));
  const before = found.ids.length - added.length;
  const add = () => {
    if (!onAdd(added)) {
      setMessage("Nettleseren lot oss ikke lagre kampene.");
      return;
    }
    trackEvent("my-matches", { action: "link-used" });
    setMessage(`${kamper(added.length)} lagt til i lista di.`);
    dropHash();
  };

  return (
    <div className={styles.linked} role="status">
      <p>
        <strong>Lenken har {kamper(found.ids.length)}.</strong>{" "}
        {added.length === 0
          ? "Alle ligger i lista di fra før."
          : `${before > 0 ? `${before} ligger i lista di fra før. ` : ""}Vil du legge ${added.length === 1 ? "den" : "dem"} til på denne enheten?`}
        {found.missing > 0 && ` ${kamper(found.missing)} finnes ikke i arkivet lenger.`}
        {message && ` ${message}`}
      </p>
      <div className={styles.actions}>
        {added.length > 0 && <button type="button" className="button-link" onClick={add}>Legg til {kamper(added.length)}</button>}
        <button type="button" className="button-link secondary" onClick={dropHash}>{added.length > 0 ? "Nei takk" : "Lukk"}</button>
      </div>
    </div>
  );
}

export function MyMatches() {
  const { ids, ready, set, replace, clear } = useMyMatches();
  const { loaded, failed, retry } = useRegister();
  const [saveFailed, setSaveFailed] = useState(false);
  // Den som kommer tilbake til en ferdig liste, vil se tallene, ikke rulle forbi
  // førti rader med kryss. Uten kamper er kryssene det eneste å gjøre her.
  const [wantsToPick, setPicking] = useState(false);

  const mine = useMemo(() => (loaded ? matchUp(ids, loaded.matches) : null), [ids, loaded]);
  const summary = useMemo(() => (loaded && mine ? summarise(loaded.data, mine.seen) : null), [loaded, mine]);

  // En kamp som har fått ny adresse, lagres med den nye, så krysset også står
  // på kampsiden.
  useEffect(() => {
    if (mine?.moved) replace([...mine.seen.map((match) => match.id), ...mine.unknown]);
  }, [mine, replace]);

  if (failed) {
    return (
      <p className={styles.message}>
        Kamplista kunne ikke hentes. Kryssene dine er trygge.{" "}
        <button type="button" className="contribution-ask" onClick={retry}>Prøv igjen</button>
      </p>
    );
  }
  if (!ready || !loaded || !mine || !summary) return <p className={styles.message} role="status">Henter kamplista …</p>;

  const attended = new Set(mine.seen.map((match) => match.id));
  const picking = wantsToPick || summary.matches === 0;
  const change = (changed: string[], value: boolean) => {
    // Første kryss skal ikke lukke lista leseren holder på med.
    setPicking(true);
    setSaveFailed(!set(changed, value));
  };

  return (
    <>
      {saveFailed && (
        <p className={styles.warning} role="alert">
          Nettleseren lot oss ikke lagre. Det skjer gjerne i privat modus eller når lagring er slått av.
        </p>
      )}
      <LinkedList stored={ids} register={loaded.matches} onAdd={(added) => set(added, true)} />
      {summary.matches > 0 && (
        <>
          <Figures summary={summary} />
          <p className={styles.story}>
            {summary.matches === 1
              ? <>Kampen din er <MatchLink match={summary.first!} />. Kryss av flere under.</>
              : <>
                  Den første kampen din er <MatchLink match={summary.first!} />, og den siste er <MatchLink match={summary.last!} />.
                  {summary.penaltyWins + summary.penaltyLosses > 0 && <> {penaltyLine(summary)}</>}
                </>}
          </p>
          <div className={styles.after}>
            {!picking && <button type="button" className="button-link" onClick={() => setPicking(true)}>Kryss av flere kamper</button>}
            <ShareButton
              path="/mine-kamper"
              title="Mine kamper i AaFK-arkivet"
              text={`Jeg har sett AaFK ${summary.matches === 1 ? "én gang" : `${summary.matches} ganger`}: ${summary.wins} seire, ${summary.draws} uavgjort og ${summary.losses} tap.`}
              label="Del tallene"
            />
          </div>
        </>
      )}

      {picking && <SeasonPicker matches={loaded.matches} attended={attended} onChange={change} />}

      {summary.matches > 0 && (
        <>
          <section className="content-section" aria-labelledby="spillerne-dine">
            <div className="section-heading"><h2 id="spillerne-dine">Spillerne du har sett</h2></div>
            <div className={styles.columns}>
              <TallyList title="Flest kamper" unit="kamper" rows={summary.players} href={(id) => `/personer/${id}`} empty="Arkivet kjenner ikke laget i disse kampene." />
              <TallyList title="Flest mål" unit="mål" rows={summary.scorers} href={(id) => `/personer/${id}`} empty="Ingen kjente målscorere i disse kampene." />
            </div>
            {summary.withLineup < summary.matches && (
              <p className={styles.note}>
                Arkivet kjenner hele laget i {summary.withLineup} av {kamper(summary.matches)}. I resten står bare
                målscorerne, eller ingen, så du har sett flere enn lista viser.
              </p>
            )}
          </section>

          <section className="content-section" aria-labelledby="banene-dine">
            <div className="section-heading"><h2 id="banene-dine">Baner og motstandere</h2></div>
            <div className={styles.columns}>
              <TallyList title="Baner" unit="kamper" rows={summary.venues} href={(id, row) => (row.isHome ? `/hjemmebaner#${id}` : null)} empty="Arkivet vet ikke hvor disse kampene gikk." />
              <TallyList title="Motstandere" unit="kamper" rows={summary.opponents} href={(id) => `/motstander/${id}`} empty="" />
            </div>
            {summary.withoutVenue > 0 && (
              <p className={styles.note}>
                Banen er ukjent i {summary.withoutVenue} av kampene. Husker du hvor det var? Kampsiden har et skjema.
              </p>
            )}
          </section>

          <MatchLog matches={mine.seen} />
        </>
      )}

      <Keep
        seen={mine.seen}
        unknown={mine.unknown}
        stored={ids}
        register={loaded.matches}
        onAdd={(added) => set(added, true)}
        onClear={clear}
      />
    </>
  );
}

function MatchLink({ match }: { match: MyMatch }) {
  return <><Link href={`/kamp/${match.id}`}>{keepScores(withScore(match))}</Link> {formatDate(match.date)}</>;
}

/** Straffekampene står som uavgjort i tellingen. Uten linja ser cupfinalen i 2009 ut som en kamp ingen vant. */
function penaltyLine({ penaltyWins: won, penaltyLosses: lost }: { penaltyWins: number; penaltyLosses: number }): string {
  const total = won + lost;
  if (total === 1) return `Én av de uavgjorte ${won === 1 ? "vant" : "tapte"} AaFK på straffer.`;
  if (lost === 0) return `${total} av de uavgjorte vant AaFK på straffer.`;
  if (won === 0) return `${total} av de uavgjorte tapte AaFK på straffer.`;
  return `${total} av de uavgjorte gikk til straffer: ${won} vunnet og ${lost} tapt.`;
}

function Figures({ summary }: { summary: ReturnType<typeof summarise> }) {
  const tiles: [label: string, value: ReactNode][] = [
    ["Kamper", summary.matches],
    ["Seire", summary.wins],
    ["Uavgjort", summary.draws],
    ["Tap", summary.losses],
    ["Mål", <span key="goals">{summary.goalsFor}–{summary.goalsAgainst}</span>],
    ["Baner", summary.venues.length],
    ["Motstandere", summary.opponents.length],
    ["Spillere", summary.players.length],
  ];
  return (
    <dl className={styles.tiles} aria-label="Tallene dine">
      {tiles.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

/**
 * Kampene i én sesong med et kryss på hver.
 *
 * De fleste husker sesonger, ikke enkeltkamper, og den som hadde sesongkort,
 * skal slippe femten klikk for hvert år. Derfor kan alle hjemmekampene i serien
 * krysses av samlet.
 */
function SeasonPicker({ matches, attended, onChange }: {
  matches: MyMatch[];
  attended: ReadonlySet<string>;
  onChange: (ids: string[], attended: boolean) => void;
}) {
  const id = useId();
  const seasons = useMemo(() => [...new Set(matches.map((match) => match.season))].sort((a, b) => b - a), [matches]);
  const [season, setSeason] = useState(seasons[0]!);
  const counted = useRef(false);
  const shown = matches.filter((match) => match.season === season).reverse();
  const home = shown.filter((match) => match.league && match.isHome && !match.neutral);
  const allHome = home.length > 0 && home.every((match) => attended.has(match.id));
  const place = seasons.indexOf(season);
  const ticked = shown.filter((match) => attended.has(match.id)).length;

  const change = (ids: string[], value: boolean) => {
    if (!counted.current) {
      counted.current = true;
      trackEvent("my-matches", { action: "ticked" });
    }
    onChange(ids, value);
  };

  return (
    <section className="content-section" aria-labelledby={`${id}-title`}>
      <div className="section-heading">
        <h2 id={`${id}-title`}>Kryss av kampene</h2>
        <span className="muted small" role="status">{ticked} av {kamper(shown.length)} i {season}</span>
      </div>
      <div className={styles.controls}>
        <button type="button" className={styles.step} disabled={place === seasons.length - 1} onClick={() => setSeason(seasons[place + 1]!)}>
          <span aria-hidden="true">←</span><span className="sr-only">Sesongen før</span>
        </button>
        <label htmlFor={`${id}-season`} className="sr-only">Sesong</label>
        <select id={`${id}-season`} className={styles.select} value={season} onChange={(event) => setSeason(Number(event.target.value))}>
          {seasons.map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
        <button type="button" className={styles.step} disabled={place === 0} onClick={() => setSeason(seasons[place - 1]!)}>
          <span aria-hidden="true">→</span><span className="sr-only">Sesongen etter</span>
        </button>
        {home.length > 1 && (
          <button type="button" className="contribution-trigger" onClick={() => change(home.map((match) => match.id), !allHome)}>
            {allHome ? "Fjern" : "Kryss av"} alle {home.length} hjemmekampene i serien
          </button>
        )}
      </div>
      <ul className={styles.picker}>
        {shown.map((match) => {
          const { score, qualifier, label } = scoreOf(match);
          return (
            <li key={match.id}>
              <label>
                <input type="checkbox" checked={attended.has(match.id)} onChange={(event) => change([match.id], event.target.checked)} />
                <span className={styles.date}>{formatDateShort(match.date)}</span>
                <span className={styles.teams}>{teams(match)}</span>
                <span className={styles.meta}>{match.competition}</span>
                <span className={styles.score} title={label}>{score}{qualifier && <small> {qualifier}</small>}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Så mange rader en liste viser før «Vis alle». */
const FIRST_ROWS = 10;

function TallyList<T extends Tally>({ title, unit, rows, href, empty }: {
  title: string;
  unit: string;
  rows: T[];
  href: (id: string, row: T) => string | null;
  empty: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <div className={styles.tally}>
      <h3>{title}</h3>
      {rows.length === 0 ? <p className={styles.note}>{empty}</p> : (
        <ol>
          {shown.map((row) => {
            const target = row.id === null ? null : href(row.id, row);
            return (
              <li key={row.id ?? row.name}>
                <span>{target ? <Link href={target}>{row.name}</Link> : row.name}</span>
                <strong>{row.count}<span className="sr-only"> {unit}</span></strong>
              </li>
            );
          })}
        </ol>
      )}
      {rows.length > FIRST_ROWS && (
        <button type="button" className="contribution-ask" onClick={() => setAll(!all)}>
          {all ? "Vis færre" : `Vis alle ${rows.length}`}
        </button>
      )}
    </div>
  );
}

function MatchLog({ matches }: { matches: MyMatch[] }) {
  const seasons = useMemo(() => {
    const grouped = new Map<number, MyMatch[]>();
    for (const match of matches) grouped.set(match.season, [...(grouped.get(match.season) ?? []), match]);
    return [...grouped].sort(([a], [b]) => b - a);
  }, [matches]);
  return (
    <section className="content-section" aria-labelledby="kampene-dine">
      <div className="section-heading">
        <h2 id="kampene-dine">Kampene dine</h2>
        <span className="muted small">{seasons.length} {seasons.length === 1 ? "sesong" : "sesonger"}</span>
      </div>
      {seasons.map(([season, list], index) => (
        <details key={season} className={styles.season} open={index === 0}>
          <summary><strong>{season}</strong> <span>{kamper(list.length)}</span></summary>
          <ol className="archive-match-list">
            {list.map((match) => {
              const { score, qualifier, label } = scoreOf(match);
              return (
                <li key={match.id}>
                  <Link href={`/kamp/${match.id}`}>
                    <span className="match-date num">{formatDateShort(match.date)}</span>
                    <span className="match-opponent">
                      <ResultBadge result={match.result} shootout={shootoutFrom(match)} />
                      <span>{teams(match)}</span>
                    </span>
                    <strong className="match-score score" title={label}>
                      {score}{qualifier && <span className="score-qualifier"> {qualifier}</span>}
                    </strong>
                    <span className="match-meta muted">{match.competition}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </details>
      ))}
    </section>
  );
}

/** Lista finnes bare i nettleseren, så leseren må kunne ta vare på den selv. */
function Keep({ seen, unknown, stored, register, onAdd, onClear }: {
  seen: MyMatch[];
  unknown: string[];
  stored: readonly string[];
  register: MyMatch[];
  onAdd: (ids: string[]) => boolean;
  onClear: () => boolean;
}) {
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const total = seen.length + unknown.length;

  function download() {
    const url = URL.createObjectURL(new Blob([exportMyMatches(seen, unknown, withScore)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "mine-aafk-kamper.json";
    link.click();
    // Noen nettlesere leser fila først etter klikket.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    trackEvent("my-matches", { action: "downloaded" });
    setMessage(`${kamper(total)} lagret i fila mine-aafk-kamper.json.`);
  }

  /** Telefonens delingsmeny der den finnes, ellers kopieres lenken. */
  async function move() {
    const url = `${window.location.origin}/mine-kamper#${LINK_KEY}=${encodeMatches(stored)}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Mine AaFK-kamper", url });
        setMessage("Åpne lenken på den andre enheten. Da får du spørsmål om å legge kampene til.");
      } else {
        await navigator.clipboard.writeText(url);
        setMessage("Lenken er kopiert. Åpne den på den andre enheten, så får du spørsmål om å legge kampene til.");
      }
      trackEvent("my-matches", { action: "link-made" });
    } catch (error) {
      // Leseren lukket delingsmenyen. Det er ikke en feil.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("Kunne ikke lage lenken. Last ned lista i stedet.");
    }
  }

  async function upload(file: File) {
    const found = parseMyMatches(await file.text().catch(() => ""));
    if (!found || found.length === 0) {
      setMessage("Fant ingen kamper i fila. Bruk fila du lastet ned herfra.");
      return;
    }
    const known = matchUp(found, register);
    const added = [...known.seen.map((match) => match.id), ...known.unknown].filter((id) => !stored.includes(id));
    if (added.length > 0 && !onAdd(added)) {
      setMessage("Nettleseren lot oss ikke lagre kampene.");
      return;
    }
    trackEvent("my-matches", { action: "uploaded" });
    const before = found.length - added.length;
    setMessage(added.length === 0
      ? "Alle kampene i fila lå der fra før."
      : `${kamper(added.length)} lagt til.${before > 0 ? ` ${before} lå der fra før.` : ""}`);
  }

  return (
    <section className="content-section" aria-labelledby="ta-vare">
      <div className="section-heading"><h2 id="ta-vare">Ta vare på lista</h2></div>
      <p className={styles.keep}>
        Lista ligger bare i denne nettleseren. Arkivet får den aldri, så vi kan heller ikke hente den fram igjen.
        Den forsvinner når du sletter nettleserdata, og Safari kan slette den når det går mer enn en uke mellom
        besøkene. Last den ned når du har krysset av, og hent den inn igjen hvis den blir borte.
      </p>
      <p className={styles.keep}>
        Skal du bruke lista på en annen enhet, kan du sende deg selv en lenke. Hele lista står i lenken, så den som
        får den, ser hvilke kamper du har vært på. Endrer du lista etterpå, må du lage en ny.
      </p>
      <div className={styles.actions}>
        <button type="button" className="button-link" disabled={total === 0} onClick={download}>Last ned lista</button>
        <button type="button" className="button-link secondary" disabled={total === 0} onClick={() => void move()}>Send til en annen enhet</button>
        <button type="button" className="button-link secondary" onClick={() => fileRef.current?.click()}>Hent inn en liste</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Hent inn en liste"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Tømmes, så samme fil kan velges en gang til.
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
        {total > 0 && !confirming && (
          <button type="button" className="contribution-ask" onClick={() => setConfirming(true)}>Slett lista</button>
        )}
        {confirming && (
          <span className={styles.confirm}>
            Slette {kamper(total)}?{" "}
            <button
              type="button"
              className="contribution-ask"
              onClick={() => {
                setMessage(onClear() ? "Lista er slettet." : "Nettleseren lot oss ikke slette lista.");
                setConfirming(false);
              }}
            >
              Ja, slett
            </button>{" "}
            <button type="button" className="contribution-ask" onClick={() => setConfirming(false)}>Avbryt</button>
          </span>
        )}
      </div>
      <p className={styles.status} role="status">{message}</p>
      {unknown.length > 0 && (
        <p className={styles.note}>
          {unknown.length === 1 ? "Én kamp" : `${unknown.length} kamper`} i lista finnes ikke i arkivet lenger, og er ikke talt med:{" "}
          {unknown.join(", ")}. {unknown.length === 1 ? "Den" : "De"} blir liggende i lista.
        </p>
      )}
    </section>
  );
}
