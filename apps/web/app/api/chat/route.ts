import type { ToolContext } from "@aafkstats/query/tools";
import { checkRateLimit, logQuestion } from "@/lib/rate-limit";
import {
  MAX_QUESTION_CHARS,
  isCrossSite,
  isJsonRequest,
  readBodyLimited,
  sanitizeHistory,
} from "@/lib/chat-request";
import { resolveChatSetup } from "@/lib/chat-model";
import { runAnthropic } from "@/lib/chat-anthropic";
import { runOpenAI } from "@/lib/chat-openai";
import { completedFollowUp, createFollowUpCollector } from "@/lib/chat-followup";

export const runtime = "nodejs";

/**
 * Streaming med verktøybruk kan ta godt over standardgrensen på Vercel. Tallet må
 * ligge innenfor det planen tillater — Hobby har et lavere tak enn Pro. Kuttes svar
 * midt i, er det dette som skal opp (eller effort som skal ned). Hevet fra 60 til
 * 120 i desember 2026: fem runder med oppslag tok 47 s, og når rundene er brukt
 * opp, kommer en svarrunde i tillegg.
 */
export const maxDuration = 120;

interface ChatRequest {
  question: string;
  history?: { role: "user" | "assistant"; content: string }[];
}

/** Én SSE-hendelse. */
function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: Request): Promise<Response> {
  if (isCrossSite(req)) {
    return Response.json({ error: "Forespørselen kom fra et annet nettsted." }, { status: 403 });
  }

  if (!isJsonRequest(req)) {
    return Response.json({ error: "Forespørselen må være JSON." }, { status: 415 });
  }

  const rawBody = await readBodyLimited(req);
  if (rawBody === null) {
    return Response.json({ error: "Forespørselen er for stor." }, { status: 413 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody) as unknown;
  } catch {
    return Response.json({ error: "Ugyldig forespørsel." }, { status: 400 });
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return Response.json({ error: "Ugyldig forespørsel." }, { status: 400 });
  }
  const body = parsed as ChatRequest;

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (question === "") {
    return Response.json({ error: "Spørsmålet er tomt." }, { status: 400 });
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return Response.json(
      { error: `Spørsmålet er for langt (maks ${MAX_QUESTION_CHARS} tegn).` },
      { status: 400 },
    );
  }

  const history = sanitizeHistory(body.history);

  // Ikke røp eller bruk tid på tjenestekonfigurasjonen før forespørselen er
  // kontrollert. Leverandør og modell avgjøres av miljøet; se chat-model.ts.
  const resolved = resolveChatSetup();
  if (!resolved.ok) {
    // Meldingen fra resolveChatSetup er skrevet for den som drifter nettstedet og
    // navngir miljøvariabler. Den hører hjemme i loggen, ikke hos en besøkende.
    console.error(resolved.error);
    return Response.json(
      { error: "Spørrefunksjonen er ikke tilgjengelig akkurat nå. Direktesøket og resten av arkivet virker som vanlig." },
      { status: 503 },
    );
  }
  const setup = resolved.setup;

  const verdict = checkRateLimit(req);
  if (!verdict.allowed) {
    return Response.json(
      { error: verdict.message },
      {
        status: 429,
        headers: verdict.retryAfterSeconds
          ? { "Retry-After": String(verdict.retryAfterSeconds) }
          : undefined,
      },
    );
  }

  // Spørringene modellen faktisk kjørte. Sendes til grensesnittet så brukeren kan se
  // hva svaret bygger på, og logges for feilsøking og misbruksdeteksjon.
  const executedQueries: { sql: string; durationMs: number; rowCount: number; error?: string }[] = [];
  // Ingen tilkobling å sende med: hver spørring åpner arkivfilen skrivebeskyttet
  // i sin egen child-prosess. Standardstien gjelder.
  const ctx: ToolContext = {
    onQuery: (info) => executedQueries.push(info),
  };

  const encoder = new TextEncoder();
  const started = Date.now();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answerLength = 0;
      let inputTokens = 0;
      let outputTokens = 0;
      let cacheReadTokens: number | undefined;
      let cacheWriteTokens: number | undefined;
      let failure: string | null = null;
      const followUp = createFollowUpCollector();

      // Svarlengden telles her, der teksten faktisk går ut, og ikke inne i løkka.
      // Da står tallet også når kallet kaster midtveis, og det er nettopp da det
      // er verdt noe: et svar på null tegn er signaturen på at løkka gikk rundt
      // uten å produsere noe.
      const send = (event: string, data: unknown) => {
        if (event === "text") answerLength += String((data as { text: string }).text).length;
        controller.enqueue(encoder.encode(sse(event, data)));
      };

      try {
        const run = {
          question,
          history,
          ctx,
          send,
          suggestFollowUp: followUp.suggest,
        };
        const result =
          setup.provider === "openai" ? await runOpenAI(setup, run) : await runAnthropic(setup, run);

        inputTokens = result.inputTokens;
        outputTokens = result.outputTokens;
        cacheReadTokens = result.cacheReadTokens;
        cacheWriteTokens = result.cacheWriteTokens;
        failure = result.failure;

        // Ingen tekst og ingen feil gir en tom boks i grensesnittet, som ser ut som
        // et brudd. Si fra i stedet.
        if (answerLength === 0 && failure === null) {
          failure = "Tomt svar fra modellen.";
          send("error", {
            message: "Fant ikke noe svar denne gangen. Prøv å spørre mer avgrenset, for eksempel om én sesong eller én spiller.",
          });
        }

        // Spørringene sendes til slutt, så grensesnittet kan vise dem under svaret.
        send("queries", { queries: executedQueries });
        // Oppfølgingen er metadata og sendes bare etter et fullført hovedsvar.
        const suggestion = completedFollowUp(followUp.get(), answerLength, failure);
        if (suggestion !== null) {
          send("followup", suggestion);
        }
        send("done", { durationMs: Date.now() - started });
      } catch (err) {
        failure = err instanceof Error ? err.message : String(err);
        send("error", {
          message: "Noe gikk galt under svaret. Prøv å formulere spørsmålet på nytt.",
        });
      } finally {
        try {
          logQuestion({
            question,
            answerLength,
            queries: executedQueries,
            durationMs: Date.now() - started,
            inputTokens,
            outputTokens,
            cacheReadTokens,
            cacheWriteTokens,
            error: failure,
            provider: setup.provider,
            model: setup.model,
          });
        } catch {
          // Logging skal aldri velte et svar som ellers gikk bra.
        }
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
