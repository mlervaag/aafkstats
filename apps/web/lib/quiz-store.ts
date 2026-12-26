"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { nowInOslo } from "./date";
import { parseProgress, type QuizDay, type QuizProgress } from "./quiz";

/**
 * Svarene på dagens quiz, lagret i nettleseren så de står der når leseren
 * kommer tilbake. Bare den siste dagen tas vare på.
 */
const KEY = "aafk-quiz";

const listeners = new Set<() => void>();
/** Brukes når `localStorage` er slått av. Da varer svarene til siden lukkes. */
let memory: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function write(progress: QuizProgress) {
  memory = JSON.stringify(progress);
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // Svarene står i minnet, og quizen virker likevel.
  }
  for (const listener of listeners) listener();
}

const never = () => () => {};

/**
 * Dagens quiz og svarene så langt.
 *
 * Siden kan være laget i går kveld. Nettleseren vet hvilken dag det er og velger
 * blant dagene som fulgte med.
 */
export function useQuiz(days: readonly QuizDay[]) {
  const today = useSyncExternalStore(never, () => nowInOslo().date, () => days[0]!.date);
  const day = days.find((d) => d.date === today) ?? days[0]!;
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const picks = useMemo(() => parseProgress(raw, day) ?? day.questions.map(() => null), [raw, day]);

  const answer = useCallback((index: number, option: number): (number | null)[] => {
    const next = picks.map((pick, i) => (i === index ? option : pick));
    write({ date: day.date, ids: day.questions.map((q) => q.id), picks: next });
    return next;
  }, [day, picks]);

  return { day, picks, answer };
}
