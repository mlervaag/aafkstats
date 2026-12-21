"use client";

import { useEffect, useRef, useState } from "react";
import { stripProseDashes } from "@aafkstats/query/style";
import { DirectResults, focusFirstResult, openFirstDirectResult, useDirectSearch } from "@/components/DirectSearch";
import { ThinkingLine } from "@/components/ThinkingLine";
import {
  historyFromTurns,
  parseFollowUp,
  type ConversationTurn,
  type FollowUp,
} from "@/lib/chat-followup";
import { trackEvent } from "@/lib/analytics";
import { absolutizeAnswerLinks, shareableAnswerText } from "@/lib/chat-answer";
import { looksLikeQuestion, onHandedOverQuestion } from "@/lib/search-question";

interface ExecutedQuery {
  sql: string;
  durationMs: number;
  rowCount: number;
  error?: string;
}

/**
 * En bred pott med forslagsspørsmål. Vi viser bare noen få om gangen (se
 * SUGGESTION_COUNT), men trekker et nytt, tilfeldig utvalg for hvert besøk slik
 * at flaten føles levende og folk oppdager flere sider av arkivet over tid.
 *
 * Alle spørsmålene kan besvares ut fra arkivet, og er slike en supporter ville
 * stilt. Spørsmål om selve datasettet («hvor mange kamper er registrert?») hører
 * hjemme på /data.
 */
const SUGGESTION_POOL = [
  // Kamper og resultater
  "Hva er den eldste kampen i arkivet?",
  "Hvilken motstander har vi tapt flest ganger mot?",
  "Hvilken motstander har vi møtt flest ganger?",
  "Hva er AaFKs største seier i seriespill?",
  "Hvilke lag har AaFK aldri slått?",
  "Hvordan har det gått i kampene mot Molde?",
  "Hvordan har det gått i kampene mot Brann?",
  "Hva var resultatet sist AaFK møtte Rosenborg?",
  "Når snudde AaFK sist 0–2 ved pause til seier?",
  "Hvordan gikk cupfinalen i 2009?",
  "Hvilke straffekonkurranser har AaFK vunnet?",
  "Hva er den lengste rekka uten tap i serien?",
  // Tilskuere
  "Hvilken kamp hadde flest tilskuere?",
  "Hvor mange så hjemmekampene i 2013?",
  // Sesonger og konkurranser
  "Hvilken sesong scoret AaFK flest seriemål?",
  "Hvordan gikk 2011-sesongen?",
  "Når rykket AaFK opp til øverste divisjon?",
  "Hvordan gikk det i Europa League?",
  // Personer, trenere og spillere
  "Hvem har spilt flest seriekamper for AaFK?",
  "Hvem har scoret flest seriemål for AaFK?",
  "Hvem scoret på straffer i cupfinalen 2009?",
  "Hvem var trener på 1990-tallet?",
  "Hvem var formann i 1961?",
  "Hvem har vært formann lengst?",
  "Hvem stiftet klubben?",
  "Hvilke hedersmedlemmer har klubben?",
];

const SUGGESTION_COUNT = 4;

/** Fisher–Yates-blanding som gir et tilfeldig utvalg uten å endre kildelista. */
function pickSuggestions(pool: readonly string[], count: number): string[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, count);
}

type AskSource = "form" | "suggestion" | "followup" | "typed-followup" | "site-search";

/** Kildene som bygger videre på samtalen, og derfor sender med historikken. */
const CONTINUES: ReadonlySet<AskSource> = new Set(["followup", "typed-followup"]);

/**
 * Direkte person-, kilde- og kampsøk, og en avgrenset arkivsamtale.
 *
 * Hovedfeltet starter en samtale. Etter første spørsmål tar samtalen over plassen:
 * leseren kan ta oppfølgingen modellen foreslår, skrive sin egen under svaret,
 * eller starte på nytt. Søkefeltet er borte så lenge, slik at et tilfeldig
 * tastetrykk ikke sletter et svar som fortsatt er kontekst. Et låst felt ville
 * sett ut som om samtalen ikke tok imot flere spørsmål.
 */
export function AskBox() {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  // Start deterministisk (samme på server og klient), og trekk et tilfeldig
  // utvalg etter montering slik at forslagene skifter for hvert besøk uten å
  // gi hydreringsavvik.
  const [suggestions, setSuggestions] = useState<string[]>(
    () => SUGGESTION_POOL.slice(0, SUGGESTION_COUNT),
  );
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [nextQuestion, setNextQuestion] = useState("");
  const conversationRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const askRef = useRef<AbortController | null>(null);
  const turnSequence = useRef(0);

  useEffect(() => {
    setSuggestions(pickSuggestions(SUGGESTION_POOL, SUGGESTION_COUNT));
  }, []);

  // Søket i toppmenyen sender spørsmål hit. Lytteren settes opp én gang, så den må
  // hente dagens `ask` og ikke den fra første opptegning.
  const askLatest = useRef<(question: string) => void>(() => undefined);
  useEffect(() => { askLatest.current = (handedOver) => void ask(handedOver, "site-search"); });
  useEffect(() => onHandedOverQuestion((handedOver) => askLatest.current(handedOver)), []);

  const hasConversation = turns.length > 0;
  const isLoading = turns.some((turn) => turn.state === "loading");
  const {
    data: directResults,
    state: searchState,
    show: showSearch,
    fresh: searchFresh,
  } = useDirectSearch(question, hasConversation);
  // Søket Enter gjaldt, ikke bare at Enter ble trykket. Et flagg alene overlevde
  // «Nytt søk» og omskriving, og sendte da neste søk av gårde uoppfordret
  // — i verste fall to bokstaver som et spørsmål til språkmodellen.
  const pendingSubmit = useRef<string | null>(null);
  useEffect(() => {
    if (searchFresh && pendingSubmit.current !== null && pendingSubmit.current === question.trim()) {
      submitFromKeyboard();
    }
    // submitFromKeyboard leser gjeldende tilstand; det er bare overgangen til
    // ferskt svar som skal utløse den.
  }, [searchFresh]);

  /**
   * Enter åpner første treff. Er teksten et spørsmål, eller finnes det ingen
   * treff, går den til arkivet i stedet, som om knappen var trykket.
   */
  function submitFromKeyboard() {
    if (looksLikeQuestion(question)) {
      pendingSubmit.current = null;
      void ask(question, "form");
      return;
    }
    if (!searchFresh) {
      // Enter kom før svaret på det som står i feltet. Da venter vi på det i
      // stedet for å åpne et treff fra forrige søk eller ikke gjøre noe.
      pendingSubmit.current = question.trim().length >= 2 ? question.trim() : null;
      return;
    }
    pendingSubmit.current = null;
    if (directResults.total > 0) {
      openFirstDirectResult(directResults);
    } else if (question.trim() !== "" && !isLoading) {
      void ask(question, "form");
    }
  }

  function updateTurn(id: string, change: (turn: ConversationTurn) => ConversationTurn) {
    setTurns((current) => current.map((turn) => turn.id === id ? change(turn) : turn));
  }

  function reset() {
    askRef.current?.abort();
    askRef.current = null;
    pendingSubmit.current = null;
    setQuestion("");
    setNextQuestion("");
    setTurns([]);
    setActiveTool(null);
    setCopiedTurnId(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function ask(q: string, source: AskSource, previousTurns: ConversationTurn[] = []) {
    const trimmed = q.trim();
    if (trimmed === "" || isLoading) return;
    pendingSubmit.current = null;

    askRef.current?.abort();
    const controller = new AbortController();
    askRef.current = controller;
    const id = `turn-${++turnSequence.current}`;
    const turn: ConversationTurn = {
      id,
      question: trimmed,
      answer: "",
      queries: [],
      followUp: null,
      state: "loading",
    };
    const baseTurns = CONTINUES.has(source) ? previousTurns : [];
    setTurns([...baseTurns, turn]);
    // Knappen eller feltet spørsmålet kom fra, forsvinner nå. Uten dette havner
    // tastaturbrukeren øverst på siden igjen.
    if (baseTurns.length === 0) requestAnimationFrame(() => conversationRef.current?.focus());
    setActiveTool(null);
    setCopiedTurnId(null);

    trackEvent("ask-submitted", { source });
    const startedAt = performance.now();
    const answered = (status: "ok" | "error") =>
      trackEvent("ask-answered", {
        status,
        seconds: Math.round((performance.now() - startedAt) / 100) / 10,
      });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, history: historyFromTurns(baseTurns) }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        updateTurn(id, (current) => ({
          ...current,
          state: "error",
          error: data.error ?? "Noe gikk galt. Prøv igjen om litt.",
        }));
        answered("error");
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("Ingen svarstrøm");
      const decoder = new TextDecoder();
      let buffer = "";
      let failed = false;
      let completed = false;

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (controller.signal.aborted) return;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const eventLine = frame.split("\n").find((line) => line.startsWith("event: "));
          const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
          if (!eventLine || !dataLine) continue;
          const event = eventLine.slice(7).trim();
          const data = JSON.parse(dataLine.slice(6)) as Record<string, unknown>;

          if (event === "text") {
            setActiveTool(null);
            updateTurn(id, (current) => ({
              ...current,
              answer: current.answer + String(data.text ?? ""),
            }));
          } else if (event === "tool") {
            setActiveTool(String(data.name ?? ""));
          } else if (event === "queries") {
            updateTurn(id, (current) => ({
              ...current,
              queries: (data.queries as ExecutedQuery[]) ?? [],
            }));
          } else if (event === "followup") {
            const followUp = parseFollowUp(data);
            if (followUp) {
              updateTurn(id, (current) => ({ ...current, followUp }));
              trackEvent("followup-shown", {});
            }
          } else if (event === "error") {
            failed = true;
            updateTurn(id, (current) => ({
              ...current,
              state: "error",
              followUp: null,
              error: String(data.message ?? "Ukjent feil"),
            }));
          } else if (event === "done") {
            completed = true;
            setActiveTool(null);
            updateTurn(id, (current) => ({
              ...current,
              state: failed ? "error" : "done",
              followUp: failed ? null : current.followUp,
            }));
          }
        }
      }

      if (!completed) {
        updateTurn(id, (current) => ({
          ...current,
          state: failed ? "error" : "done",
          followUp: failed ? null : current.followUp,
        }));
      }
      answered(failed ? "error" : "ok");
    } catch (streamError) {
      if (streamError instanceof Error && streamError.name === "AbortError") return;
      updateTurn(id, (current) => ({
        ...current,
        state: "error",
        followUp: null,
        error: "Mistet forbindelsen. Prøv igjen.",
      }));
      answered("error");
    } finally {
      if (askRef.current === controller) askRef.current = null;
    }
  }

  function acceptFollowUp(turnId: string, followUp: FollowUp) {
    if (isLoading) return;
    trackEvent("followup-yes", {});
    const previousTurns = turns.map((turn) =>
      turn.id === turnId ? { ...turn, followUp: null } : turn,
    );
    void ask(followUp.yesPrompt, "followup", previousTurns);
  }

  /** Spørsmålet leseren skriver selv under svaret. */
  function askNext() {
    const next = nextQuestion.trim();
    if (next === "" || isLoading) return;
    setNextQuestion("");
    void ask(next, "typed-followup", turns.map((turn) => ({ ...turn, followUp: null })));
  }

  function declineFollowUp(turnId: string) {
    trackEvent("followup-no", {});
    setTurns((current) => current.map((turn) =>
      turn.id === turnId ? { ...turn, followUp: null } : turn,
    ));
  }

  async function copyAnswer(turn: ConversationTurn) {
    const visible = stripProseDashes(shareableAnswerText(turn.answer), false);
    try {
      await navigator.clipboard.writeText(visible);
      setCopiedTurnId(turn.id);
      trackEvent("answer-copied", {});
      window.setTimeout(() => {
        setCopiedTurnId((current) => current === turn.id ? null : current);
      }, 1800);
    } catch {
      setCopiedTurnId(null);
    }
  }

  return (
    <section className="ask" aria-labelledby="sporre">
      <h2 id="sporre">Søk i arkivet</h2>
      {!hasConversation && (<>
        <p className="prose muted">
          Søk på et navn, en motstander, et år eller en dato. Du kan også stille et
          spørsmål, så svarer en språkmodell ut fra arkivet.
        </p>

        <form className="ask-form" onSubmit={(event) => {
          event.preventDefault();
          submitFromKeyboard();
        }}>
          <input
            ref={inputRef}
            className="ask-input"
            type="search"
            value={question}
            maxLength={1000}
            placeholder="Molde, Aarøy, 2009 …"
            aria-label="Søk i arkivet"
            // Bare mens lista finnes. En peker til en id som ikke står i
            // dokumentet er en feil skjermlesere melder fra om.
            aria-controls={showSearch ? "direkte-treff" : undefined}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => {
              pendingSubmit.current = null;
              setQuestion(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") reset();
              focusFirstResult(event, "direkte-treff");
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submitFromKeyboard();
              }
            }}
          />
          <button
            className="ask-button"
            type="button"
            disabled={question.trim() === ""}
            onClick={() => void ask(question, "form")}
          >
            Spør arkivet
          </button>
        </form>

        {showSearch && (
          <DirectResults
            id="direkte-treff"
            query={question}
            data={directResults}
            state={searchState}
            emptyText="Ingen treff i søket. Spør arkivet, eller prøv et navn, et år eller en dato."
          />
        )}

        <div className="suggestions" role="group" aria-label="Forslag til spørsmål">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="suggestion"
              onClick={() => {
                setQuestion(suggestion);
                void ask(suggestion, "suggestion");
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </>)}

      {hasConversation && (
        <div className="answer-head">
          <p className="small muted">Samtale med arkivet</p>
          <button type="button" className="answer-reset" onClick={reset}>
            Nytt søk
          </button>
        </div>
      )}

      <div className="conversation" ref={conversationRef} tabIndex={-1}>
        {turns.map((turn, index) => {
          const visibleAnswer = stripProseDashes(turn.answer, turn.state === "loading");
          const isActive = index === turns.length - 1;
          return (
            <article className="conversation-turn" key={turn.id}>
              <p className="conversation-question small muted">
                {index === 0 ? "Du spurte" : "Oppfølging"}: «{turn.question}»
              </p>
              <div
                className="answer"
                aria-live={isActive ? "polite" : undefined}
                aria-busy={turn.state === "loading"}
              >
                {turn.answer === "" && turn.state === "loading" ? (
                  <ThinkingLine activeTool={isActive ? activeTool : null} />
                ) : (
                  <Answer text={visibleAnswer} />
                )}

                {turn.error && (
                  <p className="notice notice-error" role="alert">{turn.error}</p>
                )}

                {turn.state === "done" && turn.answer !== "" && (
                  <div className="answer-actions">
                    <button type="button" onClick={() => void copyAnswer(turn)}>
                      {copiedTurnId === turn.id ? "Kopiert" : "Kopier svar"}
                    </button>
                  </div>
                )}

                {turn.queries.length > 0 && (
                  <details className="queries">
                    <summary>
                      Vis spørringen{turn.queries.length > 1 ? `e (${turn.queries.length})` : ""} som ble kjørt
                    </summary>
                    {turn.queries.map((query, queryIndex) => (
                      <div key={`${query.sql}-${queryIndex}`}>
                        <pre>{query.sql}</pre>
                        <p className="small muted">
                          {query.error
                            ? `Feilet: ${query.error}`
                            : `${query.rowCount} rader · ${query.durationMs} ms`}
                        </p>
                      </div>
                    ))}
                  </details>
                )}
              </div>

              {turn.state === "done" && turn.followUp && (
                <div className="answer-followup" role="group" aria-label="Forslag til oppfølging">
                  <p>{turn.followUp.question}</p>
                  <div className="answer-followup-actions">
                    <button
                      type="button"
                      onClick={() => acceptFollowUp(turn.id, turn.followUp!)}
                    >
                      {turn.followUp.yesLabel}
                    </button>
                    <button type="button" onClick={() => declineFollowUp(turn.id)}>
                      Nei
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {hasConversation && (
        <form className="ask-form ask-next" onSubmit={(event) => {
          event.preventDefault();
          askNext();
        }}>
          <input
            className="ask-input"
            type="text"
            value={nextQuestion}
            maxLength={1000}
            placeholder="Spør videre om svaret …"
            aria-label="Still et oppfølgingsspørsmål"
            autoComplete="off"
            enterKeyHint="send"
            onChange={(event) => setNextQuestion(event.target.value)}
          />
          <button className="ask-button" type="submit" disabled={isLoading || nextQuestion.trim() === ""}>
            {isLoading ? "Svarer …" : "Spør videre"}
          </button>
        </form>
      )}
    </section>
  );
}

function Answer({ text }: { text: string }) {
  const lines = absolutizeAnswerLinks(text).split("\n");
  const blocks: React.ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]!.trim();
    if (!line) { index += 1; continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const content = inline(heading[2]!, `h-${index}`);
      blocks.push(heading[1]!.length === 1 ? <h2 key={index}>{content}</h2> : <h3 key={index}>{content}</h3>);
      index += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index]!.trim())) {
        items.push(<li key={index}>{inline(lines[index]!.trim().replace(/^[-*]\s+/, ""), `u-${index}`)}</li>);
        index += 1;
      }
      blocks.push(<ul key={`ul-${index}`}>{items}</ul>);
      continue;
    }
    if (/^\d+[.)]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index]!.trim())) {
        items.push(<li key={index}>{inline(lines[index]!.trim().replace(/^\d+[.)]\s+/, ""), `o-${index}`)}</li>);
        index += 1;
      }
      blocks.push(<ol key={`ol-${index}`}>{items}</ol>);
      continue;
    }
    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index]!.trim() && !/^(#{1,3})\s+|^[-*]\s+|^\d+[.)]\s+/.test(lines[index]!.trim())) {
      paragraph.push(lines[index]!.trim());
      index += 1;
    }
    blocks.push(<p key={`p-${index}`}>{inline(paragraph.join(" "), `p-${index}`)}</p>);
  }
  return <div className="answer-content">{blocks}</div>;
}

function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\[[^\]]+\]\((?:\/[^)\s]*|https?:\/\/[^)\s]+)\))/g;
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    if (start > last) parts.push(text.slice(last, start));
    const token = match[0];
    const link = /^\[([^\]]+)\]\((\/[^)\s]*|https?:\/\/[^)\s]+)\)$/.exec(token);
    parts.push(link
      ? <a key={`${keyPrefix}-${start}`} href={link[2]}>{link[1]}</a>
      : <strong key={`${keyPrefix}-${start}`}>{token.slice(2, -2)}</strong>);
    last = start + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
