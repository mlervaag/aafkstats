/**
 * Spørsmålene en kampside stiller der arkivet har et hull.
 *
 * Bidragsskjemaet lå bak én knapp øverst på kampen, og spurte «Hva vil du
 * fortelle?». Den som visste at målet i 34. minutt var Arne Larsens, måtte selv
 * finne ut at det var et bidrag, og at det hørte hjemme der. Nå står spørsmålet
 * ved hullet, og skjemaet åpner med det ferdig formulert.
 *
 * Alt her er rene funksjoner av kampdata siden allerede har. Ingen ekstra
 * spørringer per side, så byggetiden står seg.
 */

/** Målhendelsene som har en målscorer på AaFKs side. Selvmål er motstanderens. */
const SCORING_TYPES = new Set(["goal", "penalty_goal"]);

/**
 * Plassholdere kildene eller innhøstingen har satt i stedet for et navn.
 * `<TBD>` står i to kamper fra 2026 og ble vist som den sto.
 */
const PLACEHOLDER = /^\s*<?\s*(tbd|tba|ukjent|unknown|n\.?\s?n\.?|\?+)\s*>?\s*$/i;

export type ScorerGap = "unknown" | "surname";

export interface GoalEventLike {
  type: string;
  team: "home" | "away";
  minute?: number;
  stoppage?: number;
  player?: string;
}

/** Sant når navnet ikke er et navn, men en plassholder for et ukjent. */
export function isPlaceholderName(name: string | undefined): boolean {
  return name === undefined || name.trim() === "" || PLACEHOLDER.test(name);
}

/**
 * Hva som mangler ved målscoreren, eller `null` når ingenting gjør det.
 *
 * `surname` er et navn på ett ord som ikke er koblet til en person: kildene
 * fra før krigen skriver ofte bare «Hansen». Et fullt navn uten personside er
 * ikke et hull leseren kan fylle, bare en side arkivet ikke har laget ennå.
 */
export function scorerGap(event: GoalEventLike, aafkSide: "home" | "away", linked: (name: string) => boolean): ScorerGap | null {
  if (event.team !== aafkSide || !SCORING_TYPES.has(event.type)) return null;
  if (isPlaceholderName(event.player)) return "unknown";
  const name = event.player!.trim();
  if (!/\s/.test(name) && !linked(name)) return "surname";
  return null;
}

function minuteText(event: GoalEventLike): string | null {
  if (event.minute === undefined) return null;
  return `${event.minute}${event.stoppage ? `+${event.stoppage}` : ""}. minutt`;
}

/**
 * Spørsmålet ved et mål med ukjent eller ufullstendig målscorer.
 *
 * Spørsmålet foreslår ingen kandidat. Et etternavn som arkivet kan knytte til
 * én spiller, er allerede koblet etter regelen i `surname-links.ts`. Det som
 * står igjen, har enten flere mulige spillere eller ingen spiller med fullt navn
 * i nærheten. Da ville «Var det …?» gjette der arkivet med vilje lar være.
 */
export function scorerPrompt(event: GoalEventLike, gap: ScorerGap): string {
  const minute = minuteText(event);
  if (gap === "unknown") {
    return minute
      ? `Hvem scoret AaFK-målet i ${minute}?`
      : "Hvem scoret dette AaFK-målet? Kilden oppgir verken navn eller minutt.";
  }
  const name = event.player!.trim();
  return minute
    ? `Hvem er «${name}», som scoret for AaFK i ${minute}? Kilden oppgir bare etternavnet.`
    : `Hvem er «${name}», som scoret for AaFK? Kilden oppgir bare etternavnet.`;
}

/**
 * Hvor mange av AaFKs mål kampen ikke har en hendelse for.
 *
 * Et mål er kjent når det står som en hendelse: en AaFK-scorer, med eller uten
 * navn, eller et selvmål av motstanderen. Et selvmål står på laget som fikk
 * målet (DATAMODELL.md), så et selvmål ført på AaFK er motstanderens. Et mål
 * med plassholder i stedet for navn telles som kjent her, fordi det har sitt
 * eget spørsmål ved hendelsen.
 *
 * `aafkGoals` er AaFKs mål med ekstraomganger, slik hendelsene teller dem.
 * Tidligere spurte kampsiden bare når ingen mål var kjent, og 60 kamper med
 * noen av målscorerne manglet ble stående uten spørsmål.
 */
export function unknownAafkGoals(aafkGoals: number | null, events: GoalEventLike[], aafkSide: "home" | "away"): number {
  if (aafkGoals === null || aafkGoals <= 0) return 0;
  const known = events.filter((event) =>
    event.team === aafkSide && (event.type === "own_goal" || SCORING_TYPES.has(event.type))).length;
  return Math.max(0, aafkGoals - known);
}

/**
 * Spørsmålet når AaFK scoret mål arkivet ikke har målscorer for. `missing` er
 * hvor mange av dem; er det alle, spørres det om kampen som helhet.
 */
export function missingScorersPrompt(aafkGoals: number, missing: number = aafkGoals): string {
  if (missing < aafkGoals) {
    const known = aafkGoals - missing;
    return missing === 1
      ? `Arkivet kjenner ${known} av de ${aafkGoals} AaFK-målene i denne kampen. Hvem scoret det siste?`
      : `Arkivet kjenner ${known} av de ${aafkGoals} AaFK-målene i denne kampen. Hvem scoret de ${missing} andre?`;
  }
  return aafkGoals === 1
    ? "Hvem scoret AaFK-målet i denne kampen?"
    : `Hvem scoret de ${aafkGoals} AaFK-målene i denne kampen?`;
}

/** Opplysninger som mangler på en spilt kamp, med ordene siden bruker. */
export function missingFacts(match: { venue_name: string | null; kickoff: string | null }): string[] {
  const missing: string[] = [];
  if (!match.venue_name) missing.push("stadion");
  if (!match.kickoff) missing.push("avsparkstid");
  return missing;
}

/** «stadion og avsparkstid», for setningen og spørsmålet. */
export function joinNorwegian(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} og ${words.at(-1)}`;
}
