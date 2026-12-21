"use client";

import { useEffect, useRef, useState } from "react";
import { DirectResults, focusFirstResult, openFirstDirectResult, useDirectSearch } from "@/components/DirectSearch";
import { useEmptySearchTracking } from "@/lib/analytics";
import { askOnFrontPage, looksLikeQuestion } from "@/lib/search-question";

export function GlobalSearch() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const { data, state, show, fresh } = useDirectSearch(query);
  useEmptySearchTracking("site", query, fresh && state === "done" && data.total === 0);

  function open() {
    if (dialogRef.current?.open) return;
    dialogRef.current?.showModal();
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  /**
   * «/» og Ctrl/⌘+K åpner søket fra hvor som helst på siden, slik de gjør på de
   * fleste nettsteder med søk. «/» ignoreres mens noen skriver i et felt — ellers
   * ville en skråstrek i spørsmålsboksen eller bidragsskjemaet stjålet fokus.
   */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      const shortcut = (event.key === "k" || event.key === "K") && (event.metaKey || event.ctrlKey);
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditable(event.target);
      if (!shortcut && !slash) return;
      event.preventDefault();
      open();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function close() {
    dialogRef.current?.close();
    pendingOpen.current = null;
    setQuery("");
  }

  // Enter før svaret på det som står i feltet er kommet, venter på det. Se
  // tilsvarende i AskBox.
  //
  // Det som huskes er søket Enter gjaldt, ikke bare at Enter ble trykket. Et
  // flagg alene overlevde at søket ble lukket eller teksten skrevet om, og
  // åpnet da første treff på et helt annet søk — uten at noen trykket Enter.
  const pendingOpen = useRef<string | null>(null);
  function openFirstResult() {
    const current = query.trim();
    if (looksLikeQuestion(current)) {
      ask();
      return;
    }
    if (!fresh) {
      pendingOpen.current = current.length >= 2 ? current : null;
      return;
    }
    pendingOpen.current = null;
    openFirstDirectResult(data);
  }
  /** Spørsmålet besvares på forsida, der samtalen har plass. */
  function ask() {
    const question = query.trim();
    if (question === "") return;
    close();
    askOnFrontPage(question);
  }
  useEffect(() => {
    if (fresh && pendingOpen.current !== null && pendingOpen.current === query.trim()) openFirstResult();
  }, [fresh]);

  return (
    <div className="global-search">
      <button className="header-control" type="button" onClick={open} aria-keyshortcuts="/ Control+K Meta+K">
        Søk
      </button>
      <dialog
        ref={dialogRef}
        className="search-dialog"
        aria-labelledby="global-search-title"
        onClose={() => {
          pendingOpen.current = null;
          setQuery("");
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="search-dialog-inner">
          <div className="search-dialog-head">
            <h2 id="global-search-title">Søk i hele arkivet</h2>
            <button className="search-dialog-close" type="button" onClick={close} aria-label="Lukk søket">×</button>
          </div>
          <p className="small muted">
            Finn motstandere, sesonger, spillere, kamper og historier.
          </p>
          <form onSubmit={(event) => {
            event.preventDefault();
            openFirstResult();
          }}>
            <label className="sr-only" htmlFor="global-search-input">Søk i arkivet</label>
            <input
              ref={inputRef}
              id="global-search-input"
              className="ask-input"
              type="search"
              value={query}
              maxLength={100}
              placeholder="Molde, Aarøy, 2009 eller 8. november …"
              aria-controls={show ? "global-search-results" : undefined}
              autoComplete="off"
              enterKeyHint="go"
              onChange={(event) => {
                pendingOpen.current = null;
                setQuery(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  openFirstResult();
                }
                focusFirstResult(event, "global-search-results");
              }}
            />
          </form>
          {show ? (
            <DirectResults
              id="global-search-results"
              data={data}
              state={state}
              query={query}
              onAsk={ask}
              emptyText="Ingen treff. Prøv et navn, en motstander, et år eller en dato."
            />
          ) : (
            <p className="search-dialog-hint small muted">Skriv minst to tegn.</p>
          )}
        </div>
      </dialog>
    </div>
  );
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}
