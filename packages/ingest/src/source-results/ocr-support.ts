/**
 * Står kildepåstanden på siden den viser til?
 *
 * En kildepåstand sier at en publikasjon trykker et resultat på en bestemt
 * side. Medlemsbladet for 1960 hadde nitten påstander med side 69 som kilde,
 * og ingen av dem står i bladet: de var laget for å passe med en
 * prosaoppsummering, ikke lest fra resultatlisten ni sider før. Ingen kontroll
 * fanget det, fordi ingen kontroll holdt påstanden opp mot siden.
 *
 * OCR-teksten kan ikke bekrefte en påstand, men den kan peke ut dem som må
 * leses i faksimile: står verken motstanderen eller resultatet på siden, er
 * det verdt å se etter hvorfor. Dette er et søkehjelpemiddel, ikke en dom.
 */

/** Én linje fra OCR-fila, med plassen på siden. */
export interface OcrLine {
  top: number;
  left: number;
  text: string;
}

const TEXT_LINE = /<TextLine\b([^>]*)>([\s\S]*?)<\/TextLine>/gi;
const STRING_TAG = /<String\b([^>]*?)\/?>/gi;
const ATTRIBUTE = /([\w:]+)\s*=\s*"([^"]*)"/g;

function attributesOf(tag: string): Map<string, string> {
  return new Map([...tag.matchAll(ATTRIBUTE)].map((match) => [match[1]!, match[2]!]));
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_all, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, "&");
}

/** Linjene på siden, slik OCR-fila har dem. */
export function readOcrLines(xml: string): OcrLine[] {
  const lines: OcrLine[] = [];
  for (const line of xml.matchAll(TEXT_LINE)) {
    const position = attributesOf(line[1]!);
    const words = [...line[2]!.matchAll(STRING_TAG)].map((word) => decodeXml(attributesOf(word[1]!).get("CONTENT") ?? "").trim()).filter((word) => word !== "");
    if (words.length === 0) continue;
    lines.push({ top: Number(position.get("VPOS") ?? 0), left: Number(position.get("HPOS") ?? 0), text: words.join(" ") });
  }
  return lines;
}

/**
 * Hvor godt siden støtter påstanden, fra sterkest til svakest.
 *
 * - `line`: motstanderen og resultatet står på samme linje, i påstandens rekkefølge.
 * - `line_reversed`: samme linje, men tallene står motsatt vei. Det er riktig
 *   når kilden skriver hjemmelaget først, og en feil når den ikke gjør det.
 * - `near`: resultatet står noen linjer unna motstanderen, som i løpende tekst.
 * - `page`: begge står på siden, men ikke ved hverandre.
 * - `opponent_only`, `score_only`, `none`: siden mangler den ene eller begge.
 */
export type OcrSupport = "line" | "line_reversed" | "near" | "page" | "opponent_only" | "score_only" | "none";

/** Påstander med slik støtte trenger ikke leses i faksimile for å vite at de står på siden. */
export const SUPPORTED: ReadonlySet<OcrSupport> = new Set(["line", "line_reversed"]);

const SCORE = /(\d{1,2})\s*[—–\-−‒―]+\s*(\d{1,2})/g;
/** Skrivemåter kildene bruker for klubber arkivet fører under ett navn. */
const ALIASES: Record<string, string[]> = {
  kfk: ["kfk", "kristiansund"],
  clausenengen: ["clausenengen", "cfk"],
  skarbøvik: ["skarbøvik", "skarbovik"],
};

const squash = (value: string) => value.toLowerCase().replace(/[^a-zæøå0-9]/g, "");

/** Formene motstanderen kan stå med: hele navnet og hvert ledd som er langt nok til å være entydig. */
export function opponentForms(opponent: string): string[] {
  const name = opponent.split("(")[0]!;
  const forms = new Set([squash(name), ...name.split(/[\s/-]+/).map(squash).filter((part) => part.length >= 4)]);
  for (const [key, aliases] of Object.entries(ALIASES)) {
    if (squash(name).includes(key)) for (const alias of aliases) forms.add(alias);
  }
  forms.delete("");
  return [...forms];
}

/** Antall tegn som må endres for å gjøre det ene ordet til det andre. */
function editDistance(left: string, right: string): number {
  let previous = Array.from({ length: right.length + 1 }, (_value, index) => index);
  for (let row = 1; row <= left.length; row++) {
    const current = [row];
    for (let column = 1; column <= right.length; column++) {
      current[column] = Math.min(previous[column]! + 1, current[column - 1]! + 1, previous[column - 1]! + (left[row - 1] === right[column - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[right.length]!;
}

function namesOpponent(text: string, forms: string[]): boolean {
  const joined = squash(text);
  const words = text.split(/[\s—–-]+/).map(squash);
  return forms.some((form) =>
    joined.includes(form)
    // OCR-en bytter gjerne én bokstav. Korte navn tåler ikke det: «Herd» og «Hødd» er to klubber.
    || (form.length >= 6 && words.some((word) => Math.abs(word.length - form.length) <= 1 && editDistance(word, form) <= 1)));
}

function scoresIn(text: string): Array<[number, number]> {
  return [...text.matchAll(SCORE)].map((match) => [Number(match[1]), Number(match[2])]);
}

/** Linjer i samme høyde regnes som én: en tabell leses ofte som to kolonner. */
const SAME_ROW = 25;
/** Løpende tekst: resultatet kan stå et par linjer fra navnet. */
const SAME_PARAGRAPH = 160;

export function ocrSupport(lines: OcrLine[], claim: { opponent: string; score: [number, number] }): OcrSupport {
  const forms = opponentForms(claim.opponent);
  const [aafk, opponent] = claim.score;
  const has = (scores: Array<[number, number]>, first: number, second: number) => scores.some(([left, right]) => left === first && right === second);
  const either = (scores: Array<[number, number]>) => has(scores, aafk, opponent) || has(scores, opponent, aafk);

  let best: OcrSupport = "none";
  let opponentSeen = false;
  let scoreSeen = false;
  for (const line of lines) {
    if (either(scoresIn(line.text))) scoreSeen = true;
    if (!namesOpponent(line.text, forms)) continue;
    opponentSeen = true;
    const within = (distance: number) => lines.filter((other) => Math.abs(other.top - line.top) <= distance).flatMap((other) => scoresIn(other.text));
    const row = within(SAME_ROW);
    if (has(row, aafk, opponent)) return "line";
    if (has(row, opponent, aafk)) best = "line_reversed";
    else if (best === "none" && either(within(SAME_PARAGRAPH))) best = "near";
  }
  if (best !== "none") return best;
  if (opponentSeen && scoreSeen) return "page";
  if (opponentSeen) return "opponent_only";
  return scoreSeen ? "score_only" : "none";
}
