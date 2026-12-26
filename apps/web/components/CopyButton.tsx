"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";

/** Legger en tekst på utklippstavla og sier fra om det gikk. */
export function CopyButton({ text, label, name, what, primary = false }: {
  text: string;
  label: string;
  /** Det skjermlesere hører, når flere knapper på siden har samme etikett. */
  name?: string;
  what: "fact" | "all" | "credit";
  primary?: boolean;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      trackEvent("press-copied", { what, status: "ok" });
    } catch {
      setState("failed");
      trackEvent("press-copied", { what, status: "error" });
    }
    window.setTimeout(() => setState("idle"), 2200);
  }

  return (
    <>
      <button type="button" className={primary ? "button-link" : "contribution-trigger"} onClick={copy} aria-label={name}>
        {state === "copied" ? "Kopiert" : state === "failed" ? "Fikk ikke kopiert" : label}
      </button>
      <span className="sr-only" role="status">
        {state === "copied" ? "Teksten er kopiert" : state === "failed" ? "Teksten kunne ikke kopieres" : ""}
      </span>
    </>
  );
}
