import type { Shootout } from "@aafkstats/query";
import type { ArchiveMatch } from "@/lib/archive";

/**
 * Feltene et resultat faktisk leses ut av.
 *
 * Direktesøket har sin egen radtype og trenger nøyaktig den samme lesningen.
 * Da den ikke kunne bruke funksjonen her, fikk den sin egen — og den mistet
 * både straffesparkkonkurransen, ekstraomgangene og skillet mot terminlista.
 */
export type ScorableMatch = Pick<
  ArchiveMatch,
  | "status"
  | "kickoff"
  | "isHome"
  | "aafkScore"
  | "opponentScore"
  | "afterExtraTime"
  | "decidedOnPenalties"
  | "wonOnPenalties"
>;

/**
 * Hvordan et resultat skal leses.
 *
 * Sifferet alene forteller ikke hele historien i cupen. Målene fra ekstraomganger
 * ligger allerede inne i tallet, så «2–1» kan like gjerne være avgjort på
 * overtid som i ordinær tid — og en cupkamp som står «3–3» er ikke uavgjort,
 * den ble avgjort på straffer. Uten merknaden ser arkivet ut til å påstå noe
 * som ikke stemmer.
 */
export interface ReadableScore {
  /** Stillingen skrevet hjemmelag–bortelag, slik resultater leses. */
  score: string;
  /** «e.e.o.» eller «str. 5–6», eller null når kampen gikk til ordinær tid. */
  qualifier: string | null;
  /** Full setning til aria-label og tittelattributt. */
  label: string;
}

export function readableScore(match: ScorableMatch): ReadableScore {
  // Terminlista står i samme liste som resten. Uten dette skillet ser en kamp som
  // ikke er spilt ut som en kamp vi mangler resultatet for.
  if (match.status === "scheduled") {
    return {
      score: match.kickoff ?? "–",
      qualifier: null,
      label: match.kickoff ? `Ikke spilt, avspark ${match.kickoff}` : "Ikke spilt ennå",
    };
  }
  if (match.aafkScore === null || match.opponentScore === null) {
    return { score: "–", qualifier: null, label: "Resultat ikke registrert" };
  }

  const home = match.isHome ? match.aafkScore : match.opponentScore;
  const away = match.isHome ? match.opponentScore : match.aafkScore;
  const score = `${home}–${away}`;

  if (match.decidedOnPenalties) {
    const outcome = match.wonOnPenalties === null
      ? "avgjort på straffer"
      : match.wonOnPenalties
        ? "AaFK vant på straffer"
        : "AaFK tapte på straffer";
    return {
      score,
      qualifier: "str.",
      label: `${score} etter ekstraomganger, ${outcome}`,
    };
  }

  if (match.afterExtraTime) {
    return { score, qualifier: "e.e.o.", label: `${score} etter ekstraomganger` };
  }

  return { score, qualifier: null, label: score };
}

export type Result = "S" | "U" | "T";
export type { Shootout };

/** Les straffeutfallet fra radfeltene `ArchiveMatch` og lignende typer bruker. */
export function shootoutFrom(match: { decidedOnPenalties: boolean; wonOnPenalties: boolean | null }): Shootout {
  if (!match.decidedOnPenalties || match.wonOnPenalties === null) return null;
  return match.wonOnPenalties ? "won" : "lost";
}

/**
 * Merket en kamp får i lister: bokstav, farge og forklaring.
 *
 * En kamp avgjort på straffer står som uavgjort i tellingen (S–U–T, poeng,
 * seiersprosent og rekker), slik statistikk vanligvis føres. Men et grått «U»
 * på raden sa at ingen vant, og da så det ut som første seier mot Brann kom i
 * 2007, enda AaFK slo dem ut av cupen på straffer i 2002. Merket viser derfor
 * hvem som gikk videre, med bokstaven og fargen til utfallet, men som et åpent
 * merke: det skiller seg fra en vanlig seier, og forklaringen står i
 * tittelen og for skjermlesere.
 */
export interface ResultMark {
  letter: Result;
  /** true: avgjort på straffer, tegnes som åpent merke. */
  penalties: boolean;
  label: string;
}

const RESULT_LABELS: Record<Result, string> = { S: "Seier", U: "Uavgjort", T: "Tap" };

export function resultMark(result: Result | string | null, shootout: Shootout): ResultMark | null {
  if (result !== "S" && result !== "U" && result !== "T") return null;
  if (result === "U" && shootout) {
    return shootout === "won"
      ? { letter: "S", penalties: true, label: "Uavgjort, AaFK vant på straffer" }
      : { letter: "T", penalties: true, label: "Uavgjort, AaFK tapte på straffer" };
  }
  return { letter: result, penalties: false, label: RESULT_LABELS[result] };
}

/** «vant på straffer» / «tapte på straffer», til bruk etter et resultat. */
export function shootoutWords(shootout: Shootout): string | null {
  if (shootout === "won") return "vant på straffer";
  if (shootout === "lost") return "tapte på straffer";
  return null;
}

/**
 * Stillingen sett fra AaFK i løpende tekst: «2–1», eller «2–2 (vant på
 * straffer)». Rekordene, motstandersidene og delingsbildene skriver resultatet
 * slik. Uten merknaden står cupfinalen i 2009 som et nakent «2–2».
 */
export function aafkScoreText(m: { aafkScore: number; opponentScore: number; shootout: Shootout }): string {
  const words = shootoutWords(m.shootout);
  return `${m.aafkScore}–${m.opponentScore}${words ? ` (${words})` : ""}`;
}

/**
 * Holder resultatene i en løpende tekst på én linje.
 *
 * En tankestrek er et lovlig sted å dele, så «Uka etter 1–6 mot Skarbøvik» ble
 * til «1–» og «6 mot Skarbøvik» på mobil. Tegnet på hver side av streken er
 * usynlig og sier bare at linja ikke skal brytes der.
 */
export function keepScores(text: string): string {
  return text.replace(/(\d)–(?=\d)/g, "$1\u2060–\u2060");
}
