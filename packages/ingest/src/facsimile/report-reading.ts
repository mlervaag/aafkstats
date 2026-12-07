/**
 * Lesing av et kampreferat rett fra faksimilen.
 *
 * Jev-piloten leser OCR-teksten. Skal den måles, må fasiten komme fra noe annet
 * enn den samme teksten, og det er bildet av siden. En bildemodell leser siden
 * uten å få vite hva arkivet eller Jev mener om kampen, og svaret brukes bare
 * som fasit og kontroll — aldri som kanoniske data.
 */

/** Ett utsnitt av siden, i IIIF-prosent, lest fra venstre mot høyre og ovenfra og ned. */
export interface Tile {
  /** Nummeret modellen ser, fra 1. */
  number: number;
  /** IIIF-regionen `pct:x,y,b,h`. */
  region: string;
}

/**
 * Siden delt i ruter med litt overlapp.
 *
 * En hel avisside sendt som ett bilde skaleres ned til noe modellen ikke kan
 * lese, og da dikter den navn. Tolv ruter i full oppløsning leses riktig.
 * Overlappet gjør at en spalte som deles av en rutekant, står hel i naboruta.
 */
export function pageTiles(columns = 3, rows = 4, overlap = 0.06): Tile[] {
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1) {
    throw new Error("Antall kolonner og rader må være positive heltall");
  }
  const percent = (value: number) => Number((value * 100).toFixed(2));
  const tiles: Tile[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const left = Math.max(0, (column - overlap) / columns);
      const top = Math.max(0, (row - overlap) / rows);
      const right = Math.min(1, (column + 1 + overlap) / columns);
      const bottom = Math.min(1, (row + 1 + overlap) / rows);
      tiles.push({
        number: tiles.length + 1,
        region: `pct:${percent(left)},${percent(top)},${percent(right - left)},${percent(bottom - top)}`,
      });
    }
  }
  return tiles;
}

/** Adressen til ett utsnitt i full oppløsning hos NBs bildetjeneste. */
export function tileUrl(imageService: string, region: string): string {
  return `${imageService.replace(/\/$/, "")}/${region}/full/0/native.jpg`;
}

export interface ReadingMatch {
  /** Kampdato som ÅÅÅÅ-MM-DD. */
  date: string;
  opponent: string;
  newspaper: string;
  issued: string;
  page: string;
}

/**
 * Spørsmålet til bildemodellen.
 *
 * Det nevner lagene og datoen, men verken resultatet arkivet fører, hvem som
 * hadde hjemmebane eller noe Jev har svart. Leseren skal ikke ha noe å lene seg
 * på annet enn trykken.
 */
export function readingPrompt(match: ReadingMatch, tiles: number): string {
  return [
    `Bildene er én avisside (${match.newspaper} ${match.issued}, side ${match.page}), delt i ${tiles} ruter som er nummerert fra 1, fra venstre mot høyre og ovenfra og ned. Rutene overlapper litt.`,
    `Finn omtalen av fotballkampen mellom Aalesund (også skrevet Ålesund, AaFK eller ÅFK) og ${match.opponent}, spilt ${match.date}.`,
    "Svar bare med det som står på trykk om denne kampen. Siden omtaler ofte flere kamper; ta ikke med mål eller navn fra andre kamper, heller ikke fra junior- eller reservelag.",
    "Skriv navn nøyaktig slik avisa skriver dem. Et selvmål føres på laget som fikk målet, med ownGoal satt.",
    "Bruk null der avisa ikke oppgir noe, og tomme lister der ingen målscorere navngis. Gjett aldri: kan et navn eller et tall ikke leses sikkert, så utelat det og si det i note.",
    "Sett reportFound til false hvis siden ikke omtaler kampen, eller bare kunngjør den på forhånd.",
    "note skal være én eller to korte setninger med dine egne ord om hva omtalen er og hva som eventuelt er usikkert, uten sitater.",
  ].join("\n");
}

const SCORERS_SCHEMA = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["name", "minute", "ownGoal"],
    properties: {
      name: { type: "string" },
      minute: { type: ["integer", "null"] },
      ownGoal: { type: "boolean" },
    },
  },
} as const;

/** Svarformen modellen er bundet til. Strengt skjema, så svaret aldri må tolkes. */
export const READING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "reportFound",
    "tiles",
    "aalesundGoals",
    "opponentGoals",
    "halfTimeAalesund",
    "halfTimeOpponent",
    "aalesundScorers",
    "opponentScorers",
    "attendance",
    "referee",
    "note",
  ],
  properties: {
    reportFound: { type: "boolean" },
    tiles: { type: "array", items: { type: "integer" } },
    aalesundGoals: { type: ["integer", "null"] },
    opponentGoals: { type: ["integer", "null"] },
    halfTimeAalesund: { type: ["integer", "null"] },
    halfTimeOpponent: { type: ["integer", "null"] },
    aalesundScorers: SCORERS_SCHEMA,
    opponentScorers: SCORERS_SCHEMA,
    attendance: { type: ["integer", "null"] },
    referee: { type: ["string", "null"] },
    note: { type: "string" },
  },
} as const;

export interface ReadScorer {
  name: string;
  minute: number | null;
  ownGoal: boolean;
}

export interface FacsimileReading {
  reportFound: boolean;
  /** Rutene omtalen står i, så et menneske eller en ny lesing finner den igjen. */
  tiles: number[];
  aalesundGoals: number | null;
  opponentGoals: number | null;
  halfTimeAalesund: number | null;
  halfTimeOpponent: number | null;
  aalesundScorers: ReadScorer[];
  opponentScorers: ReadScorer[];
  attendance: number | null;
  referee: string | null;
  note: string;
}

/**
 * Navnet uten plassbetegnelsen avisa setter foran.
 *
 * Eldre referater skriver «ih. Nedregård» og «y. h. Tolås». Plassen er ikke en
 * del av navnet, og med den på ville samme mann stått som to i fasiten.
 */
export function printedName(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words.findIndex((word) => /^\p{Lu}/u.test(word));
  return first === -1 ? "" : words.slice(first).join(" ");
}

/** Svaret fra modellen, kontrollert felt for felt før noe bygger på det. */
export function parseReading(value: unknown): FacsimileReading {
  if (typeof value !== "object" || value === null) throw new Error("Lesingen er ikke et objekt");
  const record = value as Record<string, unknown>;
  const count = (field: string): number | null => {
    const entry = record[field];
    if (entry === null) return null;
    if (typeof entry !== "number" || !Number.isInteger(entry) || entry < 0) throw new Error(`${field} er ikke et ikke-negativt heltall`);
    return entry;
  };
  const scorers = (field: string): ReadScorer[] => {
    const entries = record[field];
    if (!Array.isArray(entries)) throw new Error(`${field} er ikke en liste`);
    return entries.flatMap((entry: unknown) => {
      const scorer = entry as Partial<ReadScorer> | null;
      if (!scorer || typeof scorer.name !== "string" || typeof scorer.ownGoal !== "boolean") {
        throw new Error(`${field} har en oppføring uten navn eller selvmålsmerke`);
      }
      // Et mål avisa ikke setter navn på, kommer som tomt navn. Det er ingen målscorer.
      const name = printedName(scorer.name);
      return name === "" ? [] : [{ name, minute: typeof scorer.minute === "number" ? scorer.minute : null, ownGoal: scorer.ownGoal }];
    });
  };
  if (typeof record.reportFound !== "boolean") throw new Error("reportFound mangler");
  if (!Array.isArray(record.tiles) || record.tiles.some((tile) => !Number.isInteger(tile))) throw new Error("tiles er ikke en liste med heltall");
  if (typeof record.note !== "string") throw new Error("note mangler");
  if (record.referee !== null && typeof record.referee !== "string") throw new Error("referee er verken tekst eller null");
  return {
    reportFound: record.reportFound,
    tiles: record.tiles as number[],
    aalesundGoals: count("aalesundGoals"),
    opponentGoals: count("opponentGoals"),
    halfTimeAalesund: count("halfTimeAalesund"),
    halfTimeOpponent: count("halfTimeOpponent"),
    aalesundScorers: scorers("aalesundScorers"),
    opponentScorers: scorers("opponentScorers"),
    attendance: count("attendance"),
    referee: record.referee?.trim() || null,
    note: record.note.trim(),
  };
}

/**
 * Navnene som går inn i fasiten: Aalesunds egne målscorere, hver én gang.
 *
 * Et selvmål av motstanderen gir Aalesund et mål, men ingen målscorer, så det
 * holdes utenfor — slik fasiten for de koblede referatene også gjør.
 */
export function labelScorers(reading: FacsimileReading): string[] {
  const names: string[] = [];
  for (const scorer of reading.aalesundScorers) {
    if (!scorer.ownGoal && !names.includes(scorer.name)) names.push(scorer.name);
  }
  return names;
}

export type PrintedResult = "agrees" | "differs" | "not_stated";

/** Om resultatet på trykk er det arkivet fører. Uten begge tall er det ikke oppgitt. */
export function printedResult(reading: FacsimileReading, archive: { aafkGoals: number; opponentGoals: number }): PrintedResult {
  if (!reading.reportFound || reading.aalesundGoals === null || reading.opponentGoals === null) return "not_stated";
  return reading.aalesundGoals === archive.aafkGoals && reading.opponentGoals === archive.opponentGoals ? "agrees" : "differs";
}

export interface VisionRequest {
  apiKey: string;
  model: string;
  prompt: string;
  /** JPEG-bildene i den rekkefølgen spørsmålet nummererer dem. */
  images: Uint8Array[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface VisionAnswer {
  reading: FacsimileReading;
  inputTokens: number;
  outputTokens: number;
}

interface ResponsesBody {
  error?: { message?: string } | null;
  output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}

/**
 * Ett kall til OpenAIs Responses-API med siden som bilder og svaret som skjema.
 *
 * Nøkkelen sendes bare i Authorization-hodet og havner aldri i feilmeldinger.
 */
export async function readFacsimile(request: VisionRequest): Promise<VisionAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), request.timeoutMs ?? 600_000);
  try {
    const response = await (request.fetchImpl ?? fetch)("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${request.apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: request.model,
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: request.prompt },
              ...request.images.map((image) => ({
                type: "input_image",
                image_url: `data:image/jpeg;base64,${Buffer.from(image).toString("base64")}`,
                detail: "high",
              })),
            ],
          },
        ],
        text: { format: { type: "json_schema", name: "kampreferat", strict: true, schema: READING_SCHEMA } },
      }),
    });
    const body = (await response.json()) as ResponsesBody;
    if (!response.ok || body.error) throw new Error(`OpenAI svarte ${response.status}: ${body.error?.message ?? "ukjent feil"}`);
    const text = (body.output ?? [])
      .filter((item) => item.type === "message")
      .flatMap((item) => item.content ?? [])
      .map((part) => part.text ?? "")
      .join("");
    return {
      reading: parseReading(JSON.parse(text)),
      inputTokens: body.usage?.input_tokens ?? 0,
      outputTokens: body.usage?.output_tokens ?? 0,
    };
  } finally {
    clearTimeout(timer);
  }
}
