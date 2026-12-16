"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { trackEvent } from "@/lib/analytics";

/**
 * Stallen i to visninger av de samme spillerne: tallene og kamp for kamp.
 *
 * Begge visningene er rendret på serveren og ligger i siden. Knappen bytter
 * bare hvilken som vises, så uten JavaScript står tallene. Lenker til
 * #troppen åpner kamp for kamp.
 */
export function SquadViews({ numbers, matches }: { numbers: ReactNode; matches: ReactNode }) {
  const [view, setView] = useState<"numbers" | "matches">("numbers");
  const id = useId();

  useEffect(() => {
    const fromHash = () => {
      if (window.location.hash !== "#troppen") return;
      setView("matches");
      requestAnimationFrame(() => document.getElementById("troppen")?.scrollIntoView());
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  const tab = (key: "numbers" | "matches", label: string) => (
    <button
      type="button"
      role="tab"
      id={`${id}-${key}-tab`}
      aria-selected={view === key}
      aria-controls={`${id}-${key}`}
      className="squad-view-tab"
      onClick={() => {
        if (key !== view) trackEvent("view-switched", { view: key === "matches" ? "squad-matches" : "squad-numbers" });
        setView(key);
      }}
    >
      {label}
    </button>
  );

  return (
    <>
      <div className="squad-view-tabs" role="tablist" aria-label="Visning av stallen">
        {tab("numbers", "Tall")}
        {tab("matches", "Kamp for kamp")}
      </div>
      <div role="tabpanel" id={`${id}-numbers`} aria-labelledby={`${id}-numbers-tab`} hidden={view !== "numbers"}>
        {numbers}
      </div>
      <div role="tabpanel" id={`${id}-matches`} aria-labelledby={`${id}-matches-tab`} hidden={view !== "matches"}>
        {matches}
      </div>
    </>
  );
}
