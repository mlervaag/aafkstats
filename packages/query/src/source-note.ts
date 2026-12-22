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
  "Canonical match was not present for an unambiguous link; result retained as source claim.":
    "Arkivet har ingen kamp som passer entydig med resultatet, så det står her for seg selv.",
  "Resultatet er entydig i rapporten, men canonical kamp med denne scorekoblingen er ikke entydig nok til automatisk linking.":
    "Resultatet er entydig i rapporten, men det er ikke avklart hvilken kamp i arkivet det gjelder.",
  "Funnet etablerer ikke en kanonisk personidentitet eller hovedtrenerperiode.":
    "Funnet viser ikke sikkert hvem personen er, eller om vedkommende var hovedtrener.",
};

/**
 * Ord fra arbeidet med dataene, og det en leser skal se i stedet.
 *
 * Nye notater skal skrives uten disse ordene. Kontrollen av det ferdige bygget
 * (`apps/web/scripts/check-content.mts`) stopper dem som ikke står her.
 */
const PLAIN_WORDS: [RegExp, string][] = [
  [/ingen entydig canonical kamp koblet/g, "ingen kamp i arkivet passer entydig"],
  [/løftet til kanonisk kamp/g, "ført som kamp i arkivet"],
  [/utilstrekkelig for umiddelbar kanonisering/g, "ikke nok til å føre kampen i arkivet"],
  [/til en kanonisk person\b/g, "til en bestemt person"],
  [/dagens kanoniske kamp\b/g, "arkivets tidligere verdi"],
  [/og parseren arvet rundenummeret fra kampen over/g, "og rundenummeret fulgte med fra kampen over"],
  [/name_then_year-regelen/g, "lesingen"],
  [/\bfrom er datoen klubben meldte\b/g, "Datoen i arkivet er dagen klubben meldte"],
  [/mens offentlig contentsearch gir OCR-kandidater/g, "mens det åpne søket bare gir maskinlest tekst"],
  [/\bKildedokumentert oppføring\b/g, "Oppføringen i arkivet"],
  [/\bkildedokumenterte (oppføring\w*)/g, "$1"],
  // Regelen bak en avgjørelse sto med hvem som vedtok den og når. Regelen er
  // det leseren trenger.
  [/(når de er uenige) \([^()]*\d{4}\)/g, "$1"],
  // Rettighetsnotatene forklarer et statusfelt leseren ikke ser navnet på.
  [/Statusen er «accepted_risk» og ikke «granted»(?: nettopp)? fordi det er en beslutning, ikke en tillatelse/g, "Dette er en beslutning, ikke en tillatelse"],
  [/Statusen er «accepted_risk» og ikke «granted», siden ingen har gitt uttrykkelig tillatelse — arkivet skal si hva det vet, ikke pynte på det/g, "Ingen har gitt uttrykkelig tillatelse"],
  [/ Naturlig samarbeidspartner framfor skrapemål\./g, ""],
  // Neste steg er en huskelapp til den som driver arkivet, med e-postadressen den gjelder.
  [/ Neste steg: .*?\.(?=\s|$)/gs, ""],
];

/** Kortnavnet på en kilde i arkivet, slik det kan stå midt i et notat. */
const SOURCE_ID = /(?<![\w/.-])[a-z0-9æøå]+(?:-[a-z0-9æøå]+)+(?![\w-])/g;

/** Notatet i leserens ord. Med `titles` byttes kildenes kortnavn mot titlene. */
export function publicSourceNote(note: string, titles?: ReadonlyMap<string, string>): string {
  const known = PUBLIC_NOTES[note.trim()];
  if (known) return known;
  let text = note
    // Registreringen la til hvorfor et navn ikke er koblet til en klubb, med
    // id-er fra datamodellen. Det er et arbeidsnotat, ikke noe om kampen.
    .replace(/\s*Ikke koblet til klubb:.*$/s, "")
    // Notatet ble da sitert i fnutter, som blir stående alene uten forklaringen.
    .replace(/^'(.*)'$/s, "$1")
    // «skann 44» er nummeret på bildet i Nasjonalbibliotekets skanning av
    // medlemsbladet. Pagineringen begynner på nytt i hvert hefte, så det er
    // det eneste entydige sidetallet, men ordet sier ingenting til en leser.
    .replace(/\bskann (\d+)/g, "skannet side $1");
  for (const [pattern, plain] of PLAIN_WORDS) text = text.replace(pattern, plain);
  if (titles) text = text.replace(SOURCE_ID, (id) => titles.get(id) ?? id);
  return text.trim();
}
