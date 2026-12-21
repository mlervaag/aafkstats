/** Skilt fra `search.ts`, som leser arkivfila og derfor ikke kan følge med til nettleseren. */

/**
 * Sant når teksten er et spørsmål og ikke noe å slå opp.
 *
 * Et spørsmål kan ha tilfeldige ordtreff i en observasjon. Enter skal da spørre
 * arkivet, og ikke åpne en side som bare deler noen ord med spørsmålet.
 */
export function looksLikeQuestion(text: string): boolean {
  const value = text.trim().toLocaleLowerCase("nb");
  if (value.endsWith("?")) return true;
  return /^(?:hv(?:em|a|or|ilke[nt]?|ordan)|når|har|er|var|vant|finnes|kan|fortell|forklar)\s/.test(value) && value.split(/\s+/).length >= 3;
}

const HANDOVER_KEY = "aafk-sporsmal";
const HANDOVER_EVENT = "aafk:sporsmal";

/**
 * Sender et spørsmål fra søket i toppmenyen til samtalen på forsida.
 *
 * Teksten går gjennom nettleserens lager og ikke gjennom adressen: en lenke med
 * spørsmålet i ville startet et modellkall for hver robot som fulgte den, og lagt
 * søketeksten i loggene.
 */
export function askOnFrontPage(question: string): void {
  if (window.location.pathname === "/") {
    window.dispatchEvent(new CustomEvent(HANDOVER_EVENT, { detail: question }));
    return;
  }
  window.sessionStorage.setItem(HANDOVER_KEY, question);
  window.location.assign("/#sporre");
}

/** Tar imot spørsmålet på forsida. Gir tilbake en funksjon som slutter å lytte. */
export function onHandedOverQuestion(ask: (question: string) => void): () => void {
  const waiting = window.sessionStorage.getItem(HANDOVER_KEY);
  if (waiting) {
    window.sessionStorage.removeItem(HANDOVER_KEY);
    ask(waiting);
  }
  const listener = (event: Event) => ask((event as CustomEvent<string>).detail);
  window.addEventListener(HANDOVER_EVENT, listener);
  return () => window.removeEventListener(HANDOVER_EVENT, listener);
}
