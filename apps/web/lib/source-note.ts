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
};

export function publicSourceNote(note: string): string {
  return PUBLIC_NOTES[note.trim()] ?? note;
}
