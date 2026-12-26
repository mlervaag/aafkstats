"use client";

import { useCallback, useSyncExternalStore } from "react";
import { parseMyMatches, serialiseMyMatches } from "./my-matches";

/**
 * Lista over kamper leseren har vært på, lagret i nettleseren og ingen andre
 * steder.
 *
 * `localStorage` kan være slått av, full eller tømt. Alt som skriver, svarer
 * derfor med om det gikk, så siden kan si fra i stedet for å vise et kryss som
 * er borte ved neste besøk.
 */
const KEY = "aafk-mine-kamper";

const EMPTY: readonly string[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; ids: readonly string[] } = { raw: null, ids: EMPTY };

function read(): readonly string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  // useSyncExternalStore krever samme objekt så lenge innholdet er det samme.
  if (raw !== cached.raw) cached = { raw, ids: raw === null ? EMPTY : parseMyMatches(raw) ?? EMPTY };
  return cached.ids;
}

function write(ids: Iterable<string>): boolean {
  try {
    const raw = serialiseMyMatches(ids);
    localStorage.setItem(KEY, raw);
    if (localStorage.getItem(KEY) !== raw) return false;
  } catch {
    return false;
  }
  for (const listener of listeners) listener();
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Samme liste i to faner: den andre fanen får vite om endringen herfra.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const never = () => () => {};

/** Lista, og funksjonene som endrer den. `ready` er usann til siden kjører i nettleseren. */
export function useMyMatches() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  const ready = useSyncExternalStore(never, () => true, () => false);

  /** Leser lista på nytt før den skrives, så en endring i en annen fane ikke går tapt. */
  const set = useCallback((changed: readonly string[], attended: boolean): boolean => {
    const next = new Set(read());
    for (const id of changed) {
      if (attended) next.add(id);
      else next.delete(id);
    }
    return write(next);
  }, []);

  const replace = useCallback((all: readonly string[]): boolean => write(all), []);

  const clear = useCallback((): boolean => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      return false;
    }
    for (const listener of listeners) listener();
    return true;
  }, []);

  return { ids, ready, set, replace, clear };
}
