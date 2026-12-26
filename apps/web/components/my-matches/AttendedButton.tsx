"use client";

import { useState } from "react";
import { useMyMatches } from "@/lib/my-matches-store";
import styles from "./AttendedButton.module.css";

/**
 * «Jeg var på kampen» på kampsiden.
 *
 * Klikket telles ikke. En hendelse herfra ville hatt adressen til kampen med
 * seg, og siden lover at arkivet ikke får vite hvilke kamper noen krysser av.
 */
export function AttendedButton({ matchId }: { matchId: string }) {
  const { ids, ready, set } = useMyMatches();
  const [failed, setFailed] = useState(false);
  const attended = ids.includes(matchId);

  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={`contribution-trigger ${styles.button}`}
        aria-pressed={attended}
        onClick={() => setFailed(!set([matchId], !attended))}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
          <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          {attended && <path d="m4.75 8.25 2.25 2.25 4.25-4.75" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
        Jeg var på kampen
      </button>
      <span className={styles.status} role="status">
        {failed
          ? "Nettleseren lot oss ikke lagre krysset."
          : ready && attended
            ? <a href="/mine-kamper">Se dine {ids.length === 1 ? "tall" : `${ids.length} kamper`}</a>
            : null}
      </span>
    </span>
  );
}
