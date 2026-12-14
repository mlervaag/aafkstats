"use client";

import { useEffect } from "react";

/**
 * Åpner en lukket `<details>` når adressen peker på noe inni den.
 *
 * Direktesøket lenker til enkeltobservasjoner med `#observasjon-…`, og på en
 * lang sesongside kan observasjonen ligge bak «Vis de andre». Uten dette ville
 * lenken lande på en lukket knapp i nettlesere som ikke åpner slike av seg selv.
 */
export function OpenTargetDetails() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const target = document.getElementById(id);
      const details = target?.closest("details");
      if (!target || !details || details.open) return;
      details.open = true;
      target.scrollIntoView();
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
