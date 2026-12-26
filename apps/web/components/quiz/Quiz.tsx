"use client";

import { ShareButton } from "@/components/ShareButton";
import { trackEvent } from "@/lib/analytics";
import { formatWeekdayDate } from "@/lib/date";
import { quizShareText, type QuizDay, type QuizQuestion } from "@/lib/quiz";
import { useQuiz } from "@/lib/quiz-store";
import { keepScores } from "@/lib/score";
import styles from "./Quiz.module.css";

/** Det som står på et svar etter at spørsmålet er besvart. */
function mark(index: number, question: QuizQuestion, picked: number | null): "right" | "wrong" | null {
  if (picked === null) return null;
  if (index === question.answer) return "right";
  return index === picked ? "wrong" : null;
}

const VERDICT = { right: "Riktig svar", wrong: "Ditt svar, feil" } as const;

function Question({ question, number, picked, onPick }: {
  question: QuizQuestion; number: number; picked: number | null; onPick: (option: number) => void;
}) {
  const heading = `quiz-${number}`;
  return (
    <li className={styles.question}>
      <h2 id={heading}><span aria-hidden="true">{number}</span>{keepScores(question.question)}</h2>
      <div className={styles.options} role="group" aria-labelledby={heading}>
        {question.options.map((option, i) => {
          const state = mark(i, question, picked);
          return (
            // aria-disabled og ikke disabled: en avslått knapp mister fokus, og da
            // havner den som bruker tastatur øverst på siden etter hvert svar.
            <button
              key={option}
              type="button"
              className={styles.option}
              data-state={state ?? (picked === null ? undefined : "other")}
              aria-disabled={picked !== null}
              onClick={() => { if (picked === null) onPick(i); }}
            >
              <span>{keepScores(option)}</span>
              {state && (
                <span className={styles.mark}>
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                    <path d={state === "right" ? "m3 8.5 3.25 3.25L13 4.75" : "m4 4 8 8M12 4l-8 8"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="sr-only">{VERDICT[state]}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div role="status">
        {picked !== null && (
          <p className={styles.fact}>
            <strong>{picked === question.answer ? "Riktig." : "Feil."}</strong> {keepScores(question.fact)}{" "}
            <a href={question.href}>{question.link}</a>
          </p>
        )}
      </div>
    </li>
  );
}

/** Fem spørsmål. Svaret står fast med en gang det er gitt, og arkivsiden det bygger på lenkes under. */
export function Quiz({ days }: { days: QuizDay[] }) {
  const { day, picks, answer } = useQuiz(days);
  const results = day.questions.map((q, i) => picks[i] === q.answer);
  const right = results.filter(Boolean).length;
  const done = picks.length > 0 && picks.every((pick) => pick !== null);

  function pick(index: number, option: number) {
    const next = answer(index, option);
    if (next.every((p) => p !== null)) {
      trackEvent("quiz-finished", { correct: next.filter((p, i) => p === day.questions[i]!.answer).length });
    }
  }

  return (
    <section aria-label={`Quizen ${formatWeekdayDate(day.date)}`}>
      <p className={styles.date}>Quizen {formatWeekdayDate(day.date)}</p>
      <ol className={styles.list}>
        {day.questions.map((question, i) => (
          <Question key={question.id} question={question} number={i + 1} picked={picks[i] ?? null} onPick={(option) => pick(i, option)} />
        ))}
      </ol>
      <div className={styles.result} role="status">
        {done ? (
          <>
            <p className={styles.score}><strong>{right} av {day.questions.length}</strong> riktige</p>
            <p>Nye spørsmål kommer i morgen.</p>
          </>
        ) : (
          <p className={styles.waiting}>{picks.filter((p) => p !== null).length} av {day.questions.length} besvart</p>
        )}
      </div>
      {done && <ShareButton path="/quiz" title="Dagens AaFK-quiz" text={quizShareText(results)} label="Del resultatet" copyText />}
    </section>
  );
}
