import { formatDate } from "./date";

/**
 * Setningene kampsiden skriver om sine egne kilder.
 *
 * Ren tekstlogikk uten database og React, slik at ordvalget kan testes. Det var
 * her siden påsto «hentet fra én kilde» over en liste med tre, og skrev ut
 * `extraTime.home` til leseren.
 */

/**
 * Feltet i en konflikt, slik en leser sier det i en setning: «Kildene er uenige
 * om tilskuertallet». Kolonnenavnet (`attendance`) er en intern nøkkel og står
 * ikke på siden.
 */
export function conflictFieldName(field: string): string {
  if (field === "attendance") return "tilskuertallet";
  if (field === "referee") return "dommeren";
  if (field === "date") return "datoen";
  if (field === "venueId") return "stadion";
  if (field === "status") return "om kampen ble spilt";
  if (field === "competition.round") return "runden";
  if (/^(home|away)\.score$/.test(field)) return "resultatet";
  if (/^(home|away)\.halfTimeScore$/.test(field)) return "pausestillingen";
  if (/^(home|away)\.clubId$/.test(field)) return "lagene";
  if (/^extraTime\b/.test(field)) return "ekstraomgangene";
  if (/^penaltyShootout\b/.test(field)) return "straffesparkkonkurransen";
  if (field === "kickoff") return "avsparkstidspunktet";
  if (field.startsWith("competition")) return "turneringen";
  if (field.startsWith("stats")) return "kampstatistikken";
  if (field.startsWith("lineups")) return "lagoppstillingen";
  if (field.startsWith("events")) return "kamphendelsene";
  // Et felt uten eget navn her skal ikke skrives ut som kolonnenavn. Leseren får
  // vite at det finnes en uenighet; verdiene står i den åpnede lista.
  return "en opplysning om kampen";
}

/**
 * Én setning om hva kildene er uenige om. Står synlig når uenigheten er lukket.
 * Er alle avgjort, står den i fortid: arkivet har da valgt, og uenigheten er
 * kildehistorikk.
 */
export function conflictSummary(conflicts: { field: string; resolved: boolean }[]): string {
  const names = [...new Set(conflicts.map((conflict) => conflictFieldName(conflict.field)))];
  const what = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
  const open = conflicts.some((conflict) => !conflict.resolved);
  return `Kildene ${open ? "er" : "var"} uenige om ${what}`;
}

/**
 * Kildene en kamp bygger på, talt slik leseren ser dem.
 *
 * Samme avisside kan stå tre ganger i dataene: som historisk kilde, og én gang
 * for hver gjennomgang hos Nasjonalbiblioteket. Den er fortsatt én kilde. Det
 * de har felles, er Nasjonalbibliotekets ID for utgaven, som står både i
 * adressen og sist i kildens egen ID.
 */
export function countSources(
  providers: { providerId: string; url?: string | null }[],
  sources: { sourceId: string }[],
): number {
  const key = (text: string) => /[a-f0-9]{32}/.exec(text)?.[0] ?? text;
  return new Set([
    ...providers.map((p) => key(p.url || p.providerId)),
    ...sources.map((s) => key(s.sourceId)),
  ]).size;
}

/** Hvor godt opplysningene på kampsiden er kontrollert, i én setning. */
export function confidenceNote(confidence: string, played: boolean, sourceCount: number): string {
  // En kamp på terminlista er ikke usikker fordi den mangler resultat. Den er
  // ikke spilt, og et kildeforbehold hører ikke hjemme under en dato som
  // klubben selv har publisert.
  if (!played) {
    return confidence === "confirmed"
      ? "Dato og motstander er hentet fra terminlista. Resultatet kommer når kampen er spilt."
      : "Dato og motstander er foreløpige, og kan bli endret.";
  }
  if (confidence === "disputed") {
    return "Kildene er uenige om noe i denne kampen. Se hva det gjelder lenger opp på siden.";
  }
  if (confidence === "confirmed") {
    return sourceCount > 1
      ? "Opplysningene er kontrollert mot kildene over."
      : "Opplysningene er kontrollert mot kilden over.";
  }
  if (sourceCount > 1) return `Opplysningene er satt sammen fra ${sourceCount} kilder.`;
  return sourceCount === 1
    ? "Opplysningene er hentet fra én kilde, og er ikke kontrollert mot flere."
    : "Arkivet har ikke registrert hvor opplysningene kommer fra.";
}

/** Hendelsene i kampen, slik de står på siden. */
export const eventNames: Record<string, string> = {
  goal: "Mål",
  own_goal: "Selvmål",
  penalty_goal: "Straffemål",
  missed_penalty: "Straffebom",
  yellow_card: "Gult kort",
  second_yellow_card: "Andre gule",
  red_card: "Rødt kort",
  substitution: "Bytte",
  var_decision: "VAR",
};

/** Hvordan kampen gikk, når det er det kildene er uenige om. */
const STATUS_NAMES: Record<string, string> = {
  played: "spilt",
  awarded: "avgjort uten spill",
  abandoned: "avbrutt",
  cancelled: "avlyst",
  postponed: "utsatt",
  scheduled: "ikke spilt",
};

/**
 * Verdien en kilde oppgir, i leserens ord.
 *
 * De fleste er tall og navn og står som de er. Klubber, hendelser, datoer og
 * kampstatus ligger som koder i arkivet, og sto slik på siden: «valder»,
 * «penalty_goal».
 */
export function conflictValue(field: string, value: string | number | null, clubs: ReadonlyMap<string, string>): string {
  if (value === null) return "ingen verdi";
  const text = String(value);
  if (field.endsWith(".clubId")) return clubs.get(text) ?? text;
  if (field.endsWith(".type")) return eventNames[text] ?? text;
  if (field === "status") return STATUS_NAMES[text] ?? text;
  if (field === "date" && /^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  return text;
}
