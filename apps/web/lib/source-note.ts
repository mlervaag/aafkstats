/**
 * Kildenotater slik en leser skal se dem.
 *
 * Avisinnhøstingen skrev notatet sitt for seg selv: «lokalt bundet i NB OCR-API
 * innen datoankret søkevindu». Notatet er en del av kildesporet og ligger fast i
 * dataene (historikkvernet i CI stopper endringer i det), så det oversettes her,
 * der det vises. Andre notater står som de er.
 */
const PUBLIC_NOTES: Record<string, string> = {
  "Begge klubber er lokalt bundet i NB OCR-API innen datoankret søkevindu. Faksimilen er ikke kontrollert.":
    "Avissiden er funnet ved søk i Nasjonalbibliotekets tekstgjenkjenning, med begge lagnavn på riktig dato. Faksimilen er ikke kontrollert manuelt.",
  "OCR-bandingen gjelder begge klubber, men resultatet avviker fra canonical. Ingen automatisk overskriving.":
    "Avissiden nevner begge lagene, men resultatet i teksten avviker fra arkivet. Arkivet er ikke endret.",
  "Rapporten oppgir finalen som Molde–AaFK 6–7; canonical-kampen beholder ordinær score 2–2 og straffesparkkonkurranse 5–4.":
    "Rapporten oppgir finalen som Molde–AaFK 6–7, med målene fra straffesparkkonkurransen lagt til. Arkivet skiller 2–2 i kampen fra 5–4 på straffer.",
};

export function publicSourceNote(note: string): string {
  const known = PUBLIC_NOTES[note.trim()];
  if (known) return known;
  return note
    // Registreringen la til hvorfor et navn ikke er koblet til en klubb, med
    // id-er fra datamodellen. Det er et arbeidsnotat, ikke noe om kampen.
    .replace(/\s*Ikke koblet til klubb:.*$/s, "")
    // Notatet ble da sitert i fnutter, som blir stående alene uten forklaringen.
    .replace(/^'(.*)'$/s, "$1")
    // «skann 44» er nummeret på bildet i Nasjonalbibliotekets skanning av
    // medlemsbladet. Pagineringen begynner på nytt i hvert hefte, så det er
    // det eneste entydige sidetallet, men ordet sier ingenting til en leser.
    .replace(/\bskann (\d+)/g, "skannet side $1")
    .trim();
}
