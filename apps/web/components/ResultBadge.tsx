import { resultMark, type Result, type Shootout } from "@/lib/score";

/**
 * Resultatmerket i alle kamplister. Én komponent, så en kamp avgjort på
 * straffer ser lik ut på sesongsiden, spillersiden, trenersiden og i søket.
 */
export function ResultBadge({ result, shootout }: { result: Result | string | null; shootout: Shootout }) {
  const mark = resultMark(result, shootout);
  if (!mark) return null;
  return (
    <span
      className={`result-badge result-${mark.letter}${mark.penalties ? " result-pens" : ""}`}
      title={mark.label}
      aria-label={mark.label}
      role="img"
    >
      {mark.letter}
    </span>
  );
}
