"use client";

import { useDeferredValue, useEffect, useState, type KeyboardEvent } from "react";
import type { SearchHit, SearchKind, SearchMatch, SearchResults } from "@/lib/search";
import { trackEvent } from "@/lib/analytics";
import { formatDateShort, formatObservationDate } from "@/lib/date";
import { readableScore, shootoutFrom } from "@/lib/score";
import { ResultBadge } from "./ResultBadge";

const EMPTY_RESULTS: SearchResults = { results: [], total: 0, approximate: false };

/** Grensen i `/api/search`. Lengre tekst er et spørsmål, og ikke noe å slå opp. */
const MAX_QUERY = 100;
/** Så mange treff vises før «Vis flere». Nok til å fylle flaten uten at den må rulles. */
const FIRST_SHOWN = 8;

export type DirectSearchState = "idle" | "loading" | "done" | "error";

export function useDirectSearch(query: string, disabled = false) {
  const deferredQuery = useDeferredValue(query);
  const [data, setData] = useState<SearchResults>(EMPTY_RESULTS);
  // Hvilket søk `data` er svaret på. Forrige treffliste blir stående mens neste
  // søk går, så lista ikke blinker — men da må Enter vite at den er utdatert.
  const [resultQuery, setResultQuery] = useState("");
  const [state, setState] = useState<DirectSearchState>("idle");

  useEffect(() => {
    const value = deferredQuery.trim();
    if (disabled || value.length < 2 || value.length > MAX_QUERY) {
      setData(EMPTY_RESULTS);
      setResultQuery(value.length > MAX_QUERY ? value : "");
      setState("idle");
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setState("loading");
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(value)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Søket feilet");
        setData((await response.json()) as SearchResults);
        setResultQuery(value);
        setState("done");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        // En feil er ikke det samme som null treff. Før sto det «Ingen direkte
        // treff», og leseren trodde arkivet manglet det hen lette etter.
        setData(EMPTY_RESULTS);
        setResultQuery(value);
        setState("error");
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [deferredQuery, disabled]);

  const current = query.trim();
  const shownLength = deferredQuery.trim().length;
  return {
    data,
    state,
    show: !disabled && shownLength >= 2 && shownLength <= MAX_QUERY,
    /**
     * Sant når trefflista er svaret på det som står i feltet nå. Uten denne
     * åpnet Enter første treff fra forrige søk hvis man skrev fort og trykket
     * før det nye svaret var kommet.
     */
    fresh: state !== "loading" && current.length >= 2 && resultQuery === current,
  };
}

/**
 * Åpner første treff med den samme målingen som et museklikk.
 *
 * Enter-stien gikk tidligere rett til URL-en og hoppet dermed over Analytics.
 */
export function openFirstDirectResult(data: SearchResults): void {
  const first = data.results[0];
  if (!first) return;
  trackEvent("search-opened", { kind: first.kind, position: 1 });
  window.location.assign(first.url);
}

/** Pil ned i søkefeltet går til første treff, så lista kan brukes uten mus. */
export function focusFirstResult(event: KeyboardEvent<HTMLInputElement>, resultsId: string): void {
  if (event.key !== "ArrowDown") return;
  const first = document.getElementById(resultsId)?.querySelector<HTMLAnchorElement>("a");
  if (!first) return;
  event.preventDefault();
  first.focus();
}

function moveBetweenResults(event: KeyboardEvent<HTMLUListElement>): void {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("a")];
  const next = links[links.indexOf(document.activeElement as HTMLAnchorElement) + (event.key === "ArrowDown" ? 1 : -1)];
  event.preventDefault();
  next?.focus();
}

const KIND_LABELS: Record<SearchKind, string> = {
  season: "Sesong",
  opponent: "Motstander",
  person: "Person",
  venue: "Bane",
  story: "Historie",
  day: "Dato",
  page: "Side",
  match: "Kamp",
  observation: "Omtale",
  source: "Kilde",
};

export function DirectResults({
  id,
  query,
  data,
  state,
  emptyText,
  onAsk,
}: {
  id: string;
  query: string;
  data: SearchResults;
  state: DirectSearchState;
  emptyText: string;
  /** Sender teksten til språkmodellen. Utelates der knappen allerede står ved feltet. */
  onAsk?: () => void;
}) {
  // Hvilket søk lista er brettet ut for. Et nytt søk starter sammenfoldet igjen.
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const expanded = expandedFor === query;
  const shown = expanded ? data.results : data.results.slice(0, FIRST_SHOWN);
  const heading = data.approximate ? "Fant ikke akkurat det. Mente du:" : "Treff i arkivet";
  return (
    <div id={id} className="live-results">
      <div className="live-results-heading">
        <strong>{heading}</strong>
        {/* Bare tellingen leses opp. Lå hele lista i den levende regionen, fikk
            skjermleseren opptil førti treff opplest på nytt for hvert tastetrykk. */}
        <span className="small muted live-count" role="status">
          {state === "loading" ? "Søker …" : state === "error" ? "Feil" : `${data.total} treff`}
        </span>
      </div>
      {state === "error" ? (
        <p className="small muted live-empty" role="alert">
          Søket feilet. Sjekk nettforbindelsen og prøv igjen.
        </p>
      ) : state === "done" && data.total === 0 ? (
        <p className="small muted live-empty">{emptyText}</p>
      ) : (
        <ul className="match-results" onKeyDown={moveBetweenResults}>
          {shown.map((hit, position) => (
            <li key={`${hit.kind}:${hit.id}`}>
              {hit.match
                ? <MatchResult hit={hit} match={hit.match} position={position + 1} />
                : <PageResult hit={hit} position={position + 1} />}
            </li>
          ))}
        </ul>
      )}
      {(onAsk || data.results.length > shown.length) && (
        <div className="live-results-foot">
          {data.results.length > shown.length && (
            <button type="button" className="live-more" onClick={() => setExpandedFor(query)}>
              Vis {data.results.length - shown.length} treff til
            </button>
          )}
          {onAsk && (
            <button type="button" className="live-ask" onClick={onAsk}>
              Spør arkivet om «{query.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Alt som ikke er en kamp. Omtaler kan være flere setninger, og kuttes visuelt
 * etter to linjer: treffet skal kjennes igjen, ikke leses i søket.
 */
function PageResult({ hit, position }: { hit: SearchHit; position: number }) {
  const when = hit.period ?? (hit.date ? formatObservationDate(hit.date) : null);
  return (
    <a className="person-result-link" href={hit.url} onClick={() => trackEvent("search-opened", { kind: hit.kind, position })}>
      <span className="result-kind">{KIND_LABELS[hit.kind]}</span>
      <strong>{hit.title}</strong>
      <span className="small muted result-excerpt">{hit.description}</span>
      {when ? <span className="num muted">{when}</span> : null}
    </a>
  );
}

function MatchResult({ hit, match, position }: { hit: SearchHit; match: SearchMatch; position: number }) {
  const { score, qualifier, label } = readableScore(match);
  const upcoming = match.status === "scheduled";
  return (
    <a className="match-result-link" href={hit.url} onClick={() => trackEvent("search-opened", { kind: "match", position })}>
      <span className="num muted">{formatDateShort(match.date)}</span>
      <span className="result-opponent">
        {match.result
          ? <ResultBadge result={match.result} shootout={shootoutFrom(match)} />
          : upcoming
            ? <span className="result-badge result-upcoming" aria-hidden="true">·</span>
            : null}
        {hit.title}
      </span>
      <strong className="score" title={label}>
        {score}
        {qualifier ? <span className="score-qualifier"> {qualifier}</span> : null}
      </strong>
      <span className="small muted">
        {upcoming ? "Ikke spilt · " : ""}{match.competition}
      </span>
    </a>
  );
}
