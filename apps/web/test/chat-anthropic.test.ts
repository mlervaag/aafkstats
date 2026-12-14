import { afterEach, describe, expect, it, vi } from "vitest";
import { runAnthropic } from "../lib/chat-anthropic";
import { FINAL_ROUND_NOTE, MAX_ITERATIONS } from "../lib/chat-model";
import { FOLLOW_UP_TOOL_NAME } from "../lib/chat-followup";

/** Én strømmet melding i SSE-formatet Messages API sender. */
function sseMessage(content: "tool" | "text", round: number): string {
  const events: [string, unknown][] = [
    ["message_start", {
      type: "message_start",
      message: {
        id: `msg_${round}`, type: "message", role: "assistant", model: "claude-sonnet-5",
        content: [], stop_reason: null, stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 0 },
      },
    }],
  ];
  if (content === "tool") {
    const input = JSON.stringify({ question: "Vil du se mer?", yesLabel: "Ja", yesPrompt: "Vis mer" });
    events.push(
      ["content_block_start", {
        type: "content_block_start", index: 0,
        content_block: { type: "tool_use", id: `toolu_${round}`, name: FOLLOW_UP_TOOL_NAME, input: {} },
      }],
      ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: input } }],
    );
  } else {
    events.push(
      ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
      ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Svaret." } }],
    );
  }
  events.push(
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", {
      type: "message_delta",
      delta: { stop_reason: content === "tool" ? "tool_use" : "end_turn", stop_sequence: null },
      usage: { output_tokens: 5 },
    }],
    ["message_stop", { type: "message_stop" }],
  );
  return events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ANTHROPIC_API_KEY;
});

describe("runAnthropic", () => {
  it("gir modellen en svarrunde uten verktøy når oppslagene er brukt opp", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      bodies.push(body);
      const kind = body.tool_choice ? "text" : "tool";
      return new Response(sseMessage(kind, bodies.length), {
        headers: { "content-type": "text/event-stream" },
      });
    }));

    const sent: [string, unknown][] = [];
    const result = await runAnthropic(
      { provider: "anthropic", model: "claude-sonnet-5" },
      {
        question: "Hvem har flest kamper?",
        history: [],
        ctx: {},
        send: (event, data) => sent.push([event, data]),
        suggestFollowUp: () => true,
      },
    );

    expect(bodies).toHaveLength(MAX_ITERATIONS + 1);
    const final = bodies.at(-1) as { tool_choice: unknown; tools: unknown[]; messages: { role: string; content: { type: string; text?: string }[] }[] };
    expect(final.tool_choice).toEqual({ type: "none" });
    expect(final.tools.length).toBeGreaterThan(0);
    const lastUser = final.messages.at(-1)!;
    expect(lastUser.role).toBe("user");
    expect(lastUser.content.at(-1)).toEqual({ type: "text", text: FINAL_ROUND_NOTE });
    expect(lastUser.content[0]?.type).toBe("tool_result");
    expect(sent).toContainEqual(["text", { text: "Svaret." }]);
    expect(result.failure).toBeNull();
    expect(result.inputTokens).toBe(10 * (MAX_ITERATIONS + 1));
  });

  it("kjører ingen ekstra runde når modellen svarer selv", async () => {
    process.env.ANTHROPIC_API_KEY = "test";
    const fetchMock = vi.fn(async () => new Response(sseMessage("text", 1), {
      headers: { "content-type": "text/event-stream" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await runAnthropic(
      { provider: "anthropic", model: "claude-sonnet-5" },
      { question: "Hei", history: [], ctx: {}, send: () => {}, suggestFollowUp: () => true },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
