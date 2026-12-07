/**
 * Faktaboksen i et kampreferat, lest av kode.
 *
 * ## Hvorfor ikke la modellen lese den
 *
 * Fra 1970-tallet trykker avisene en boks ved referatet:
 *
 *     Kampfakta: KFK-Aalesund 0-2 (0-1) 800 tilskuere
 *     15. min.: John H. Aam 0-1  80. min.: Stig Kavli 0-2
 *     Dommer: Leif Henriksen, Hamar
 *
 * Alt i den er tall og navn i fast rekkefølge. Stillingen etter hvert mål sier
 * selv hvem som scoret: 0–1 etter 0–0 er et bortemål, og det er regning, ikke
 * skjønn. En språkmodell er dårlig til å telle og har ingenting å tilføre her.
 *
 * Boksen gir dermed en lesning som er uavhengig av modellens. Når de to er
 * enige om målscorerne, er det to lesere av samme tekst. Når de er uenige,
 * skal et menneske se på kampen.
 *
 * ## Hva som regnes som lest
 *
 * Målrekka er bare `complete` når stillingene går ett mål om gangen fra 0–0
 * til sluttresultatet. OCR-en leser «8—0» som «8— o» og «1-1» som «1-l»; en
 * rekke med hull er ikke en fasit, og brukes ikke som en.
 */

export type Score = [home: number, away: number];

export interface FactBoxGoal {
  /** Stillingen etter målet, i boksens egen rekkefølge. */
  score: Score;
  /** Laget som står først eller sist i boksen. Hvem det er, avgjøres mot kampen. */
  side: "first" | "second";
  scorer?: string;
  minute?: number;
}

export interface FactBox {
  fullTime: Score;
  halfTime: Score;
  attendance?: number;
  referee?: string;
  goals: FactBoxGoal[];
  /** Målrekka går uten hull fra 0–0 til sluttresultatet. */
  complete: boolean;
}

const DASH = "[-–—]";
const HEADER = new RegExp(`(\\d{1,2})\\s*${DASH}\\s*(\\d{1,2})\\s*\\(\\s*(\\d{1,2})\\s*${DASH}\\s*(\\d{1,2})\\s*\\)`, "u");
const RUNNING_SCORE = new RegExp(`(?<![\\d.])(\\d{1,2})\\s*${DASH}\\s*(\\d{1,2})(?![\\d.]*\\d)`, "gu");
const NAME = "\\p{Lu}[\\p{L}'’-]+(?:\\s+(?:\\p{Lu}\\.\\s*)?\\p{Lu}[\\p{L}'’-]+){0,2}";
// Minuttet kan stå mellom stillingen og navnet: «1-0 (48) Kai Birger Myrold».
const NAME_AFTER = new RegExp(`^\\s*(?:\\((\\d{1,3})\\)\\s*)?(${NAME})(?!\\s*:)`, "u");
const NAME_BEFORE = new RegExp(`(${NAME})\\s*$`, "u");
/** Ledetekster i boksen. De har stor forbokstav og står rett etter et navn. */
const LABEL = /\s+(?:Banens|Dommer\w*|Spillerbytte\w*|Bytter|Gult|Gule|Rødt|Røde|Kort|Advarsler|Mål|Scoringer|Tilskuere|Lagene|Aalesunds?|Ålesunds?)$/u;
/** Etter boksen kommer referatet, og tall der er ikke lenger stillinger. */
const BOX_LENGTH = 1200;

export function readFactBox(text: string): FactBox | undefined {
  const header = HEADER.exec(text);
  if (!header) return undefined;
  const fullTime: Score = [Number(header[1]), Number(header[2])];
  const halfTime: Score = [Number(header[3]), Number(header[4])];
  // «2–1 (3–0)» er ikke et resultat med pausestilling, det er to tall som
  // tilfeldigvis står etter hverandre.
  if (halfTime[0] > fullTime[0] || halfTime[1] > fullTime[1]) return undefined;

  const start = header.index + header[0].length;
  const box = text.slice(start, start + BOX_LENGTH);
  const attendance = /(?<![\d.])(\d{1,3}(?:[ .]\d{3})|\d{2,5})\s+tilskuere/iu.exec(`${text.slice(Math.max(0, header.index - 80), header.index)} ${box.slice(0, 400)}`);
  const referee = new RegExp(`Dommer\\w*:\\s*(${NAME})`, "u").exec(box);

  const goals: FactBoxGoal[] = [];
  let current: Score = [0, 0];
  let nameFirst: boolean | undefined;
  for (const token of box.matchAll(RUNNING_SCORE)) {
    if (current[0] === fullTime[0] && current[1] === fullTime[1]) break;
    const score: Score = [Number(token[1]), Number(token[2])];
    const side = score[0] === current[0] + 1 && score[1] === current[1]
      ? "first"
      : score[0] === current[0] && score[1] === current[1] + 1
        ? "second"
        : undefined;
    if (!side) continue;

    const before = box.slice(0, token.index);
    const after = box.slice(token.index + token[0].length);
    const named = { before: NAME_BEFORE.exec(before), after: NAME_AFTER.exec(after) };
    // Avisene setter navnet enten foran stillingen («Aam 0-1») eller etter
    // («0-1 Leonhardsen»), og holder seg til én måte gjennom boksen.
    if (nameFirst === undefined && (named.before || named.after)) nameFirst = !named.after;
    const scorer = (nameFirst ? named.before : named.after) ?? undefined;
    const scorerName = scorer ? (nameFirst ? scorer[1] : scorer[2]) : undefined;

    const around = nameFirst
      ? before.slice(0, scorer ? scorer.index : before.length)
      : before;
    const minute = /(\d{1,3})\.?\s*min\.?\s*:?\s*$/iu.exec(around)
      ?? (!nameFirst && scorer?.[1] ? scorer : null)
      ?? /^\s*\((\d{1,3})\)/u.exec(after.slice(scorer && !nameFirst ? scorer[0].length : 0));

    goals.push({
      score,
      side,
      ...(scorerName ? { scorer: scorerName.replace(/\s+/g, " ").replace(LABEL, "") } : {}),
      ...(minute && Number(minute[1]) <= 130 ? { minute: Number(minute[1]) } : {}),
    });
    current = score;
  }

  return {
    fullTime,
    halfTime,
    ...(attendance ? { attendance: Number(attendance[1]!.replace(/[ .]/g, "")) } : {}),
    ...(referee ? { referee: referee[1]!.replace(/\s+/g, " ") } : {}),
    goals,
    complete: goals.length > 0 && current[0] === fullTime[0] && current[1] === fullTime[1] && goals.every((goal) => goal.scorer),
  };
}

export interface FactBoxAgainstMatch {
  /** Sluttresultatet i boksen er det arkivet har, uansett hvilket lag som står først. */
  agreesWithArchive: boolean;
  /** Målrekka er hel, og det er klart hvilket lag som er Aalesund. */
  complete: boolean;
  aafkScorers: string[];
  aafkGoals: Array<{ scorer: string; minute?: number }>;
  opponentGoals: Array<{ scorer: string; minute?: number }>;
  /** Pausestillingen sett fra Aalesund. */
  halfTime?: { aafk: number; opponent: number };
  attendance?: number;
  referee?: string;
}

/**
 * Boksen holdt opp mot kampen arkivet har.
 *
 * Boksen sier ikke hvem som er hjemmelag; noen aviser setter eget lag først.
 * Hvem som er Aalesund avgjøres derfor av tallene: stemmer sluttresultatet med
 * arkivet i bare én av de to rekkefølgene, er det den. Ved uavgjort stemmer
 * begge, og da brukes rekkefølgen arkivet har. Stemmer ingen, er boksen og
 * arkivet uenige om resultatet, og ingen mål fordeles.
 */
export function factBoxAgainstMatch(box: FactBox, match: { isHome: boolean; aafkGoals: number; opponentGoals: number }): FactBoxAgainstMatch {
  const [first, second] = box.fullTime;
  const aafkFirst = first === match.aafkGoals && second === match.opponentGoals;
  const aafkSecond = second === match.aafkGoals && first === match.opponentGoals;
  const facts = {
    ...(box.attendance !== undefined ? { attendance: box.attendance } : {}),
    ...(box.referee ? { referee: box.referee } : {}),
  };
  if (!aafkFirst && !aafkSecond) return { agreesWithArchive: false, complete: false, aafkScorers: [], aafkGoals: [], opponentGoals: [], ...facts };

  const aafkSide = aafkFirst && aafkSecond ? (match.isHome ? "first" : "second") : aafkFirst ? "first" : "second";
  const goalsOf = (side: "first" | "second") => box.goals
    .filter((goal) => goal.side === side && goal.scorer)
    .map((goal) => ({ scorer: goal.scorer!, ...(goal.minute !== undefined ? { minute: goal.minute } : {}) }));
  const aafkGoals = goalsOf(aafkSide);
  return {
    agreesWithArchive: true,
    complete: box.complete,
    aafkScorers: [...new Set(aafkGoals.map((goal) => goal.scorer))],
    aafkGoals,
    opponentGoals: goalsOf(aafkSide === "first" ? "second" : "first"),
    halfTime: aafkSide === "first" ? { aafk: box.halfTime[0], opponent: box.halfTime[1] } : { aafk: box.halfTime[1], opponent: box.halfTime[0] },
    ...facts,
  };
}

export interface ArchiveFacts {
  halfTime?: { aafk: number; opponent: number };
  attendance?: number;
  referee?: string;
}

export interface FactComparison {
  field: "halfTime" | "attendance" | "referee";
  /** `confirms`: avisa og arkivet sier det samme. `new`: arkivet har ikke feltet. `differs`: de er uenige. */
  outcome: "confirms" | "new" | "differs";
  printed: string;
  archive?: string;
}

/**
 * Hva boksen sier om feltene arkivet fører, felt for felt.
 *
 * En annen avis er verdt mest når den sier det samme som arkivet allerede
 * har, eller noe annet. Derfor skilles det mellom et felt som er nytt og et
 * som er bekreftet. Ingenting her skrives noe sted; det er et grunnlag for
 * den som skal kontrollere kampen.
 */
export function compareFacts(box: FactBoxAgainstMatch, archive: ArchiveFacts): FactComparison[] {
  const rows: FactComparison[] = [];
  const add = (field: FactComparison["field"], printed: string | undefined, known: string | undefined, same: boolean) => {
    if (printed === undefined) return;
    rows.push({ field, printed, ...(known === undefined ? { outcome: "new" as const } : { outcome: same ? "confirms" as const : "differs" as const, archive: known }) });
  };
  const half = (value: { aafk: number; opponent: number } | undefined) => (value ? `${value.aafk}–${value.opponent}` : undefined);
  add("halfTime", half(box.halfTime), half(archive.halfTime), half(box.halfTime) === half(archive.halfTime));
  add("attendance", box.attendance?.toString(), archive.attendance?.toString(), box.attendance === archive.attendance);
  // Dommeren står med fullt navn i boksen og ofte bare etternavn i arkivet.
  const surname = (name: string | undefined) => name?.trim().split(/\s+/).at(-1)?.toLowerCase();
  add("referee", box.referee, archive.referee, surname(box.referee) === surname(archive.referee));
  return rows;
}
