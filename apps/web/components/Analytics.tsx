"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { externalAnalytics, pageTypeOf, redactEvent, trackEvent } from "@/lib/analytics";
import { LINK_KEY } from "@/lib/my-matches-link";
import { DETAILS_ATTR, ONWARD_ATTR, isDetailsBlock, isOnwardBlock } from "@/lib/analytics-attrs";

/**
 * All måling på nettstedet, samlet ett sted.
 *
 * To lag, med hver sin jobb:
 *
 *   • Web Analytics teller sidevisninger og de få hendelsene i `lib/analytics`.
 *   • Speed Insights måler hvor raskt sidene faktisk laster hos folk — ikke i
 *     et testverktøy. Det er den målingen som betyr noe for et nettsted som i
 *     hovedsak er tekst og tabeller.
 *
 * Ingen av dem setter informasjonskapsler. `beforeSend` er stedet der vi
 * bestemmer hva som slipper ut; se `lib/analytics.ts` for hvorfor.
 */
export function Analytics() {
  return (
    <>
      <VercelAnalytics beforeSend={redactEvent} />
      <SpeedInsights beforeSend={redactEvent} />
      <ExternalAnalytics />
      <MarkedElements />
    </>
  );
}

/**
 * Én lytter for alt som er merket med `lib/analytics-attrs`.
 *
 * Blokkene og lenkene står mest i serverkomponenter uten eget skript. Klikket
 * fanges her i stedet, så de kan forbli det. Lytteren ser på klikket før
 * nettleseren handler på det: for `<details>` betyr det at blokken fortsatt er
 * lukket når noen trykker for å åpne den. Blokker som åpnes av en lenke til et
 * anker inni dem (`OpenTargetDetails`), telles ikke. Det er ikke noen som
 * trykket på dem.
 */
function MarkedElements() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const page = pageTypeOf(window.location.pathname);

      const summary = event.target.closest("summary");
      const details = summary?.parentElement;
      if (details instanceof HTMLDetailsElement && !details.open) {
        const block = details.getAttribute(DETAILS_ATTR);
        if (isDetailsBlock(block)) trackEvent("details-opened", { block, page });
        return;
      }

      const link = event.target.closest("a[href]");
      if (!link) return;
      const block = link.closest(`[${ONWARD_ATTR}]`)?.getAttribute(ONWARD_ATTR);
      if (isOnwardBlock(block)) trackEvent("onward-clicked", { block, page });
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}

/**
 * Plausible-kompatibel måling ved siden av Vercel, hvis den er konfigurert.
 *
 * Skriptet lastes først etter at siden er interaktiv, og aldri når nettleseren
 * har bedt om å slippe sporing, eller når adressen har en liste fra «Mine
 * kamper» etter #. Skriptet leser hele adressen og har ikke noe filter vi kan
 * sette. Sjekken må skje etter montering — serveren vet
 * ikke hva nettleseren mener, og et skript i HTML-en fra serveren ville gitt
 * ulik utgang på de to sidene.
 */
function ExternalAnalytics() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const signals = navigator as Navigator & { globalPrivacyControl?: boolean };
    setAllowed(
      navigator.doNotTrack !== "1" && signals.globalPrivacyControl !== true
      && !window.location.hash.startsWith(`#${LINK_KEY}=`),
    );
  }, []);

  if (!allowed || externalAnalytics.domain === "") return null;

  return (
    <Script
      defer
      strategy="afterInteractive"
      data-domain={externalAnalytics.domain}
      src={externalAnalytics.src}
    />
  );
}
