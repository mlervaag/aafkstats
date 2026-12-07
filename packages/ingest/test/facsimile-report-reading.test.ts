import { describe, expect, it, vi } from "vitest";
import {
  labelScorers,
  pageTiles,
  parseReading,
  printedName,
  printedResult,
  readFacsimile,
  readingPrompt,
  tileUrl,
  type FacsimileReading,
} from "../src/facsimile/report-reading.js";

const reading: FacsimileReading = {
  reportFound: true,
  tiles: [5, 8],
  aalesundGoals: 4,
  opponentGoals: 2,
  halfTimeAalesund: 1,
  halfTimeOpponent: 1,
  aalesundScorers: [
    { name: "Nedregård", minute: 15, ownGoal: false },
    { name: "Nedregård", minute: 75, ownGoal: false },
    { name: "Arnfinn Gjærde", minute: null, ownGoal: false },
  ],
  opponentScorers: [{ name: "Wiik", minute: 11, ownGoal: false }],
  attendance: null,
  referee: null,
  note: "Fullt referat.",
};

describe("siden delt i ruter", () => {
  it("dekker hele siden, i leseretning og med overlapp mot naboruta", () => {
    const tiles = pageTiles(3, 4, 0.06);
    expect(tiles).toHaveLength(12);
    expect(tiles[0]).toEqual({ number: 1, region: "pct:0,0,35.33,26.5" });
    // Andre rute starter før første slutter, så en spalte på kanten står hel i én av dem.
    expect(tiles[1]!.region).toBe("pct:31.33,0,37.33,26.5");
    expect(tiles[11]!.region).toBe("pct:64.67,73.5,35.33,26.5");
    for (const tile of tiles) {
      const [left, top, width, height] = tile.region.slice(4).split(",").map(Number) as [number, number, number, number];
      expect(left + width).toBeLessThanOrEqual(100.01);
      expect(top + height).toBeLessThanOrEqual(100.01);
    }
  });

  it("avviser en inndeling som ikke gir ruter", () => {
    expect(() => pageTiles(0, 4)).toThrow(/positive heltall/);
  });

  it("ber NB om utsnittet i full oppløsning", () => {
    expect(tileUrl("https://www.nb.no/services/image/resolver/URN:x_005_null/", "pct:0,0,35.33,26.5")).toBe(
      "https://www.nb.no/services/image/resolver/URN:x_005_null/pct:0,0,35.33,26.5/full/0/native.jpg",
    );
  });
});

describe("spørsmålet til bildemodellen", () => {
  const prompt = readingPrompt({ date: "1962-08-05", opponent: "Clausenengen", newspaper: "Tidens krav", issued: "1962-08-06", page: "5" }, 12);

  it("nevner lagene, datoen og siden", () => {
    expect(prompt).toContain("Tidens krav 1962-08-06, side 5");
    expect(prompt).toContain("Clausenengen, spilt 1962-08-05");
    expect(prompt).toContain("12 ruter");
  });

  it("røper verken resultat eller hjemmebane, så leseren bare har trykken", () => {
    expect(prompt).not.toMatch(/\d\s*[–-]\s*\d(?!\d)/);
    expect(prompt).not.toMatch(/hjemme|borte/i);
  });
});

describe("svaret fra bildemodellen", () => {
  it("leses felt for felt", () => {
    expect(parseReading({ ...reading, referee: "  Olsen ", note: " Fullt referat. " })).toEqual({ ...reading, referee: "Olsen" });
  });

  it("avvises når et tall ikke er et tall", () => {
    expect(() => parseReading({ ...reading, aalesundGoals: "4" })).toThrow(/aalesundGoals/);
    expect(() => parseReading({ ...reading, aalesundScorers: [{ name: "Aas", minute: null }] })).toThrow(/uten navn/);
    expect(() => parseReading(null)).toThrow(/ikke et objekt/);
  });

  it("stryker plassbetegnelsen foran navnet og mål uten navn", () => {
    const parsed = parseReading({
      ...reading,
      aalesundScorers: [
        { name: "ih. Nedregård", minute: null, ownGoal: false },
        { name: "y. h. Tolås", minute: 20, ownGoal: false },
        { name: "", minute: 44, ownGoal: false },
        { name: "senterløperen", minute: 60, ownGoal: false },
      ],
    });
    expect(parsed.aalesundScorers.map((scorer) => scorer.name)).toEqual(["Nedregård", "Tolås"]);
    expect(printedName("John Nergård")).toBe("John Nergård");
  });

  it("gir én fasitoppføring per målscorer og holder selvmål utenfor", () => {
    expect(labelScorers(reading)).toEqual(["Nedregård", "Arnfinn Gjærde"]);
    expect(labelScorers({ ...reading, aalesundScorers: [{ name: "Wiik", minute: 3, ownGoal: true }] })).toEqual([]);
  });

  it("sier om trykt resultat er arkivets", () => {
    expect(printedResult(reading, { aafkGoals: 4, opponentGoals: 2 })).toBe("agrees");
    expect(printedResult(reading, { aafkGoals: 1, opponentGoals: 0 })).toBe("differs");
    expect(printedResult({ ...reading, opponentGoals: null }, { aafkGoals: 4, opponentGoals: 2 })).toBe("not_stated");
    expect(printedResult({ ...reading, reportFound: false }, { aafkGoals: 4, opponentGoals: 2 })).toBe("not_stated");
  });
});

describe("kallet til bildemodellen", () => {
  it("sender bildene i rekkefølge og binder svaret til skjemaet", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(reading) }] }],
          usage: { input_tokens: 35_000, output_tokens: 300 },
        }),
        { status: 200 },
      ),
    );
    const answer = await readFacsimile({
      apiKey: "hemmelig",
      model: "testmodell",
      prompt: "Les siden.",
      images: [new Uint8Array([1, 2, 3]), new Uint8Array([4])],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(answer).toEqual({ reading, inputTokens: 35_000, outputTokens: 300 });
    const init = fetchImpl.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer hemmelig");
    const body = JSON.parse(init.body as string) as {
      model: string;
      input: Array<{ content: Array<{ type: string; text?: string; image_url?: string; detail?: string }> }>;
      text: { format: { type: string; strict: boolean } };
    };
    expect(body.model).toBe("testmodell");
    expect(body.input[0]!.content.map((part) => part.type)).toEqual(["input_text", "input_image", "input_image"]);
    expect(body.input[0]!.content[1]).toMatchObject({ image_url: "data:image/jpeg;base64,AQID", detail: "high" });
    expect(body.text.format).toMatchObject({ type: "json_schema", strict: true });
  });

  it("melder feilen fra tjenesten uten å ta med nøkkelen", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: { message: "for stort bilde" } }), { status: 400 }));
    const failed = readFacsimile({ apiKey: "hemmelig", model: "m", prompt: "p", images: [], fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(failed).rejects.toThrow("OpenAI svarte 400: for stort bilde");
    await expect(failed).rejects.not.toThrow(/hemmelig/);
  });
});
