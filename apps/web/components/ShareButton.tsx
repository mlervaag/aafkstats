"use client";

import { useState } from "react";
import { pageTypeOf, trackEvent } from "@/lib/analytics";
import styles from "./ShareButton.module.css";

/**
 * «Del»: telefonens egen delingsmeny der den finnes, ellers kopieres lenken.
 *
 * Ingen knapper for Facebook, X og så videre. De krever skript eller adresser
 * fra tjenestene selv, og nettstedet henter ingenting utenfra (se
 * innholdspolicyen i `next.config.mjs`). Delingsmenyen på telefonen kjenner
 * allerede appene brukeren har, og en kopiert lenke virker overalt.
 *
 * Lenken som deles, er en egen adresse med eget delingsbilde, ikke siden
 * knappen står på. Det er hele poenget: den som mottar lenken, skal se akkurat
 * det som ble delt.
 */
export function ShareButton({
  path,
  title,
  text,
  label = "Del",
  copyText = false,
  className,
}: {
  /** Stien som deles, f.eks. `/rekorder/flest-mal`. */
  path: string;
  title: string;
  text?: string;
  label?: string;
  /** Ta med teksten når det kopieres, der det er den som er verdt å dele og ikke bare lenken. */
  copyText?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, text, url });
        trackEvent("share", { page: pageTypeOf(path), method: "menu" });
        return;
      }
      await navigator.clipboard.writeText(copyText && text ? `${text}\n${url}` : url);
      trackEvent("share", { page: pageTypeOf(path), method: "copy" });
      setState("copied");
    } catch (error) {
      // Brukeren lukket delingsmenyen. Det er ikke en feil.
      if (error instanceof DOMException && error.name === "AbortError") return;
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2200);
  }

  return (
    <span className={`${styles.wrap} ${className ?? ""}`}>
      <button type="button" className={styles.button} onClick={share} aria-label={`${label}: ${title}`}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
          <path d="M8 1.5v8.5M4.75 4.75 8 1.5l3.25 3.25M3 8.5v5h10v-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{label}</span>
      </button>
      <span className={styles.status} role="status" aria-live="polite">
        {state === "copied" ? (copyText ? "Kopiert" : "Lenken er kopiert") : state === "failed" ? "Kunne ikke kopiere" : ""}
      </span>
    </span>
  );
}
