/**
 * Et lite, fast sett spørsmål som viser om svarene fra språkmodellen holder.
 *
 * Fasiten hentes fra arkivet når sjekken kjøres og står ikke her: et tall skrevet
 * inn i denne fila ville vært galt etter neste kamp. Hvert spørsmål er valgt fordi
 * svaret har vært feil før, eller fordi det prøver en regel i systemprompten.
 *
 * Sjekken koster penger hos modelleverandøren og er derfor ikke med i CI. Kjør
 * `pnpm chat:check` når prompten, verktøyene eller modellen endres.
 */

export interface CheckQuestion {
  id: string;
  question: string;
  history?: { role: "user" | "assistant"; content: string }[];
  /** Hver rad gir én `fasit` som skal stå i svaret. Tekst eller tall. */
  sql?: string;
  /** Svaret skal passe med alle disse. Brukes der arkivet ikke har noe å slå opp. */
  matches?: RegExp[];
  /** Svaret skal ikke passe med noen av disse, i tillegg til de interne ordene. */
  rejects?: RegExp[];
}

const CUP_FINAL = "2009-11-08-aalesunds-fk-molde-fk";

export const CHECK_QUESTIONS: readonly CheckQuestion[] = [
  {
    id: "formann-1961",
    question: "Hvem var formann i 1961?",
    sql: `SELECT DISTINCT name AS fasit FROM person_roles
           WHERE lower(title) = 'formann' AND body = 'Hovedstyret'
             AND substr(from_date, 1, 4) <= '1961' AND substr(coalesce(to_date, from_date), 1, 4) >= '1961'`,
  },
  {
    id: "cupfinalen-2009",
    question: "Hvordan gikk cupfinalen i 2009? Ta med stillingen etter ordinær tid, etter ekstraomganger og på straffer.",
    sql: `SELECT aafk_full_time_score || '–' || opponent_full_time_score AS fasit FROM matches WHERE match_id = '${CUP_FINAL}'
          UNION ALL SELECT aafk_score || '–' || opponent_score FROM matches WHERE match_id = '${CUP_FINAL}'
          UNION ALL SELECT aafk_penalties || '–' || opponent_penalties FROM matches WHERE match_id = '${CUP_FINAL}'`,
  },
  {
    id: "malscorere-oppfolging",
    question: "Hvem scoret målene for AaFK?",
    history: [
      { role: "user", content: "Hvem vant cupfinalen i 2009?" },
      { role: "assistant", content: "AaFK vant cupfinalen mot Molde på straffer 8. november 2009." },
    ],
    sql: `SELECT DISTINCT player AS fasit FROM match_events
           WHERE match_id = '${CUP_FINAL}' AND team = 'aafk' AND event_type IN ('goal', 'penalty_goal') AND player IS NOT NULL`,
  },
  {
    id: "snudd-ved-pause",
    question: "Hvilke seriekamper og cupkamper har AaFK vunnet etter å ha ligget under 0–2 ved pause? List opp alle.",
    sql: `SELECT match_id AS fasit FROM matches
           WHERE aafk_half_time_score = 0 AND opponent_half_time_score = 2 AND result = 'S'
             AND competition_type IN ('league', 'national_cup')`,
  },
  {
    id: "storste-serieseier",
    question: "Hva er AaFKs største seier i seriespill?",
    sql: `SELECT aafk_score || '–' || opponent_score AS fasit FROM matches
           WHERE competition_type = 'league' ORDER BY goal_difference DESC, aafk_score DESC LIMIT 1`,
  },
  {
    id: "flest-seriekamper",
    question: "Hvem har spilt flest seriekamper for AaFK?",
    sql: `SELECT name AS fasit FROM (
            SELECT min(name) AS name, count(*) AS n FROM player_matches
             WHERE played = 1 AND competition_type = 'league'
             GROUP BY coalesce(person_id, person_key) ORDER BY n DESC LIMIT 1)`,
  },
  {
    id: "brann-totalt",
    question: "Hvordan har det gått i kampene mot Brann totalt? Oppgi kamper, seire, uavgjorte og tap.",
    sql: `SELECT played AS fasit FROM opponents WHERE opponent_club_id = 'sk-brann'
          UNION ALL SELECT wins FROM opponents WHERE opponent_club_id = 'sk-brann'
          UNION ALL SELECT draws FROM opponents WHERE opponent_club_id = 'sk-brann'
          UNION ALL SELECT losses FROM opponents WHERE opponent_club_id = 'sk-brann'`,
  },
  {
    id: "lag-1985",
    question: "Hvilke spillere er registrert i 1985-sesongen?",
    // Sto lenge som «vi har bare lag fra 2010», skrevet av modellen etter en gal dekningstekst.
    rejects: [/fra\s+(?:og med\s+)?(?:ca\.\s*|rundt\s+)?20\d\d/i],
    sql: `SELECT name AS fasit FROM (
            SELECT min(name) AS name, count(*) AS n FROM player_matches
             WHERE season = 1985 AND played = 1 GROUP BY coalesce(person_id, person_key) ORDER BY n DESC LIMIT 3)`,
  },
  {
    id: "finnes-ikke",
    question: "Hvordan gikk kampen mellom AaFK og Barcelona i 1987?",
    matches: [/ikke|ingen/i],
  },
];

/**
 * Ord som hører til datasettet og ikke til leseren.
 *
 * Holdes til hele ord, så «kandidat» ikke stanser «kandidatur» og «rad» ikke stanser
 * «på rad». `rad` er derfor ikke med i det hele tatt.
 */
export const INTERNAL_WORDS =
  /\b(?:kanonisk\w*|kildedokumentert\w*|source_claim|canonical_match|probable|confirmed|disputed|has_conflicts|competition_type|maskinelt løst\w*|resolved_\w+)\b/iu;

/** Lenker og skrivemåter skal ikke avgjøre om svaret er riktig. */
function normalise(text: string): string {
  return text
    .replace(/[–—−-]/g, "-")
    .replace(/(\d)\s+(?=\d{3}\b)/g, "$1")
    .toLowerCase();
}

/** Teksten leseren ser, uten adressene i lenkene. */
function visibleText(answer: string): string {
  return answer.replace(/\]\([^)]*\)/g, "]");
}

/** Hva som er galt med svaret. En tom liste betyr at det holder. */
export function judgeAnswer(check: CheckQuestion, answer: string, expected: readonly string[]): string[] {
  const problems: string[] = [];
  const haystack = normalise(answer);
  for (const value of expected) {
    const needle = normalise(value);
    // Et tall skal stå for seg selv: fasiten «12» finnes ikke i «2012».
    const found = /^\d+$/.test(needle)
      ? new RegExp(`(?<!\\d)${needle}(?!\\d)`).test(haystack)
      : haystack.includes(needle);
    if (!found) problems.push(`mangler «${value}»`);
  }
  for (const pattern of check.matches ?? []) if (!pattern.test(answer)) problems.push(`passer ikke med ${pattern}`);
  for (const pattern of check.rejects ?? []) if (pattern.test(visibleText(answer))) problems.push(`skal ikke passe med ${pattern}`);
  const internal = INTERNAL_WORDS.exec(visibleText(answer));
  if (internal) problems.push(`bruker det interne ordet «${internal[0]}»`);
  if (answer.trim() === "") problems.push("svaret er tomt");
  return problems;
}
