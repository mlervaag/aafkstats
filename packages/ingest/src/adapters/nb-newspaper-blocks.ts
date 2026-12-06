/**
 * En avisside lest avsnitt for avsnitt.
 *
 * ## Hvorfor avisene ikke kan bruke bokleseren
 *
 * `nb-pages.ts` bygger siden opp fra ordkoordinater fordi OCR-blokkene i bøkene
 * ikke er til å stole på: en tospaltet bokside kan ha én blokk tvers over begge
 * spaltene. For avisene er det omvendt. Sunnmørsposten 21. august 1922, side 3,
 * har seks spalter med smale renner, og spaltefinneren ser dem som én. Da blir
 * hver «linje» seks spalter limt sammen:
 *
 *     «Hvalfangeren «Vikertangen» er Med dette apparat har brødrene»
 *
 * Avis-OCR-en har derimot delt siden i avsnitt (`<TextBlock>`) som holder seg
 * innenfor én spalte, og rekkefølgen i fila følger artikkelen. Kampreferatet
 * mot Selbak 1. september 1930 ligger som blokk 51 til 72, i leserekkefølge,
 * uten at ett ord fra naboartikkelen er blandet inn. Derfor leses avisene etter
 * blokkene, og koordinatene brukes bare til å si hvor avsnittet står.
 */

/** Ett avsnitt på en avisside, i rekkefølgen OCR-fila oppgir. */
export interface NewspaperBlock {
  /** Plass i fila. To avsnitt i samme artikkel ligger nær hverandre. */
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

const TEXT_BLOCK = /<TextBlock\b([^>]*)>([\s\S]*?)<\/TextBlock>/gi;
const TEXT_LINE = /<TextLine\b[^>]*>([\s\S]*?)<\/TextLine>/gi;
const STRING_TAG = /<String\b([^>]*?)\/?>/gi;
const ATTRIBUTE = /([\w:]+)\s*=\s*"([^"]*)"/g;

export function readNewspaperBlocks(xml: string): NewspaperBlock[] {
  const blocks: NewspaperBlock[] = [];

  for (const block of xml.matchAll(TEXT_BLOCK)) {
    const position = attributesOf(block[1]!);
    const lines: string[] = [];

    for (const line of block[2]!.matchAll(TEXT_LINE)) {
      const words: string[] = [];
      for (const word of line[1]!.matchAll(STRING_TAG)) {
        const attributes = attributesOf(word[1]!);
        const part = attributes.get("SUBS_TYPE");
        // Et delt ord står to ganger: første halvdel bærer hele ordet i
        // `SUBS_CONTENT`, andre halvdel skal ikke telles en gang til.
        if (part === "HypPart2") continue;
        const text = decodeXml((part === "HypPart1" ? attributes.get("SUBS_CONTENT") : undefined) ?? attributes.get("CONTENT") ?? "").trim();
        if (text !== "") words.push(text);
      }
      if (words.length > 0) lines.push(words.join(" "));
    }

    const text = joinBlockLines(lines);
    if (text === "") continue;
    blocks.push({
      index: blocks.length,
      x: numberOf(position.get("HPOS")),
      y: numberOf(position.get("VPOS")),
      width: numberOf(position.get("WIDTH")),
      height: numberOf(position.get("HEIGHT")),
      text,
    });
  }

  return blocks;
}

/**
 * Limer linjene i et avsnitt sammen og reparerer orddelingen OCR-en ikke merket.
 *
 * Avisene fra mellomkrigstida deler ord med både bindestrek og stjerne
 * («Rol* lon», «Nor* ges»), fordi setteriets delestrek ofte leses som `*`.
 * Uten denne reparasjonen finnes ikke motstanderens navn i teksten, og
 * referatet blir ikke funnet.
 */
function joinBlockLines(lines: string[]): string {
  let text = "";
  for (const line of lines) {
    if (/[\p{L}][-*]$/u.test(text) && /^\p{Ll}/u.test(line)) text = `${text.slice(0, -1)}${line}`;
    else text = text === "" ? line : `${text} ${line}`;
  }
  return text.replace(/(\p{L})\* (\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").trim();
}

export interface ReportWindowOptions {
  /** Navneformer motstanderen kan stå med i avisa. */
  opponentNames: string[];
  /** Avsnitt som tas med foran første og etter siste treff. */
  before?: number;
  after?: number;
  /** Største avstand i fila mellom to treff som regnes til samme artikkel. */
  maxGap?: number;
  /** Øvre grense for vinduet. Et referat over dette er ikke ett referat. */
  maxBlocks?: number;
}

export interface ReportWindow {
  /** Avsnittene der motstanderen er nevnt. */
  anchors: number[];
  blocks: NewspaperBlock[];
}

/**
 * Avsnittene som kan høre til referatet fra én kamp.
 *
 * Motstanderens navn er ankeret: det står i overskriften og går igjen i
 * teksten, mens «Aalesund» står på hver side av en avis som kommer ut i
 * Ålesund. Treffene samles i klynger etter plass i fila, og den tetteste
 * klyngen vinner. En resultatbørs lenger ned på siden nevner også
 * motstanderen, men bare én gang, og taper derfor mot referatet.
 *
 * Vinduet er bevisst for romslig. Det er kandidater til et senere
 * relevansspørsmål, ikke en påstand om hvor artikkelen slutter.
 */
export function selectReportWindow(blocks: NewspaperBlock[], options: ReportWindowOptions): ReportWindow {
  const forms = options.opponentNames.map(normalizeName).filter((form) => form.length >= 3);
  const anchors = blocks.filter((block) => mentions(block.text, forms)).map((block) => block.index);
  if (anchors.length === 0) return { anchors: [], blocks: [] };

  const maxGap = options.maxGap ?? 8;
  const clusters: number[][] = [];
  for (const anchor of anchors) {
    const current = clusters.at(-1);
    if (current && anchor - current.at(-1)! <= maxGap) current.push(anchor);
    else clusters.push([anchor]);
  }
  // Et avsnitt som nevner begge lagene veier tyngre enn ett som nevner
  // motstanderen to ganger. 21. august 1922 står «Rollon B» to ganger i en
  // notis om B-lagene, og «Aalesunds fk. seiret over Rollon» én gang i notisen
  // om kampen.
  const weight = (cluster: number[]) =>
    cluster.reduce((sum, index) => {
      const text = blocks[index]!.text;
      return sum + countMentions(text, forms) + (mentionsAafk(text) ? 2 : 0);
    }, 0);
  const best = clusters.reduce((winner, cluster) => (weight(cluster) > weight(winner) ? cluster : winner));

  const from = Math.max(0, best[0]! - (options.before ?? 2));
  const to = Math.min(blocks.length - 1, best.at(-1)! + (options.after ?? 4));
  const window = blocks.slice(from, to + 1).slice(0, options.maxBlocks ?? 45);
  return { anchors: best, blocks: window };
}

/**
 * Felles form for sammenligning av navn i OCR-tekst.
 *
 * «Aalesund» og «Ålesund», «Langevaag» og «Langevåg» er samme navn skrevet før
 * og etter rettskrivningen av 1917 og 1938, og avisa bruker begge om hverandre.
 */
export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/aa/g, "å")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function tokens(text: string): string[] {
  return normalizeName(text).split(" ").filter(Boolean);
}

function countMentions(text: string, forms: string[]): number {
  const words = tokens(text);
  let count = 0;
  for (const form of forms) {
    const parts = form.split(" ");
    for (let at = 0; at + parts.length <= words.length; at += 1) {
      const head = parts.slice(0, -1).every((part, offset) => words[at + offset] === part);
      if (head && matchesForm(words[at + parts.length - 1]!, parts.at(-1)!)) count += 1;
    }
  }
  return count;
}

/** Aalesunds FK slik avisa skriver det: «Aalesund», «Ålesunds», «Aa. f.k.», «Å. F. K.». */
export function mentionsAafk(text: string): boolean {
  return /(^| )(ålesunds?|å ?f ?k|a ?f ?k)( |$)/.test(normalizeName(text));
}

function mentions(text: string, forms: string[]): boolean {
  return countMentions(text, forms) > 0;
}

/**
 * Om et ord i teksten er navneformen, alene eller som første ledd.
 *
 * «Selbakspillerne» og «Selbaks» er Selbak. Korte navn får ikke den friheten:
 * «Ørn» som forstavelse ville truffet «ørnen» i en annonse, og «Moss» ville
 * truffet «mosse».
 */
function matchesForm(word: string, form: string): boolean {
  if (word === form || word === `${form}s`) return true;
  return form.length >= 5 && word.startsWith(form);
}

function attributesOf(raw: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const attribute of raw.matchAll(ATTRIBUTE)) attributes.set(attribute[1]!, attribute[2]!);
  return attributes;
}

function numberOf(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_all, code: string) => String.fromCodePoint(Number(code)));
}
