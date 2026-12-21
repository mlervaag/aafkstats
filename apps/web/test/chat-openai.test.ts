import { afterEach, describe, expect, it, vi } from "vitest";
import { runOpenAI } from "../lib/chat-openai";
import { FINAL_ROUND_NOTE, MAX_ITERATIONS } from "../lib/chat-model";
import { FOLLOW_UP_TOOL_NAME } from "../lib/chat-followup";

/** Én strømmet runde i SSE-formatet Responses API sender. */
function sseRound(kind: "tool" | "text", round: number): string {
  const output = kind === "tool"
    ? [{
        type: "function_call", id: `fc_${round}`, call_id: `call_${round}`, name: FOLLOW_UP_TOOL_NAME,
        arguments: JSON.stringify({ question: "Vil du se mer?", yesLabel: "Ja", yesPrompt: "Vis mer" }),
        status: "completed",
      }]
    : [{
        type: "message", id: `msg_${round}`, role: "assistant", status: "completed",
        content: [{ type: "output_text", text: "Svaret.", annotations: [] }],
      }];
  const events: unknown[] = kind === "text"
    ? [{ type: "response.output_text.delta", item_id: `msg_${round}`, output_index: 0, content_index: 0, delta: "Svaret." }]
    : [];
  events.push({
    type: "response.completed",
    response: { id: `resp_${round}`, object: "response", status: "completed", output, usage: { input_tokens: 10, output_tokens: 5 } },
  });
  return events
    .map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join("");
}

const stream = (kind: "tool" | "text", round: number) =>
  new Response(sseRound(kind, round), { headers: { "content-type": "text/event-stream" } });

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.OPENAI_API_KEY;
});

describe("runOpenAI", () => {
  it("gir modellen en svarrunde uten verktøy når oppslagene er brukt opp", async () => {
    process.env.OPENAI_API_KEY = "test";
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      bodies.push(body);
      return stream(body.tool_choice === "none" ? "text" : "tool", bodies.length);
    }));

    const sent: [string, unknown][] = [];
    const result = await runOpenAI(
      { provider: "openai", model: "gpt-5.6-terra" },
      {
        question: "Hvem har flest kamper?",
        history: [],
        ctx: {},
        send: (event, data) => sent.push([event, data]),
        suggestFollowUp: () => true,
      },
    );

    expect(bodies).toHaveLength(MAX_ITERATIONS + 1);
    const final = bodies.at(-1) as { tool_choice: unknown; input: { type?: string; role?: string; content?: unknown }[] };
    expect(final.tool_choice).toBe("none");
    expect(final.input.at(-1)).toEqual({ role: "user", content: FINAL_ROUND_NOTE });
    expect(final.input.at(-2)?.type).toBe("function_call_output");
    expect(sent).toContainEqual(["text", { text: "Svaret." }]);
    expect(result).toEqual({ inputTokens: 10 * (MAX_ITERATIONS + 1), outputTokens: 5 * (MAX_ITERATIONS + 1), failure: null });
  });

  it("kjører ingen ekstra runde når modellen svarer selv", async () => {
    process.env.OPENAI_API_KEY = "test";
    const fetchMock = vi.fn(async () => stream("text", 1));
    vi.stubGlobal("fetch", fetchMock);

    await runOpenAI(
      { provider: "openai", model: "gpt-5.6-terra" },
      { question: "Hei", history: [], ctx: {}, send: () => {}, suggestFollowUp: () => true },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
