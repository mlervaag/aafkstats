import Link from "next/link";
import type { InsightRows, Line } from "@/lib/match-insights";

/** Én setning av biter med og uten lenke. */
export function LineView({ line }: { line: Line }) {
  return line.map((part, i) => {
    const content = part.href ? <Link href={part.href}>{part.text}</Link> : part.text;
    return part.muted ? <span key={i} className="muted">{content}</span> : <span key={i}>{content}</span>;
  });
}

/**
 * Milepæler, tabellen og startelleveren som rader i faktalista «Rundt kampen».
 *
 * Radene står i samme liste som rekordlista og møtene med motstanderen, ikke i
 * en egen boks: det er opplysninger om kampen, og de skal leses likt.
 */
export function MatchInsightRows({ rows }: { rows: InsightRows }) {
  return (
    <>
      {rows.milestones.length > 0 && (
        <>
          <dt>Milepæler</dt>
          <dd>
            {rows.milestones.map((line, i) => (
              <span key={i} className="match-insight-line"><LineView line={line} /></span>
            ))}
          </dd>
        </>
      )}
      {rows.table && (
        <>
          <dt>Etter kampen</dt>
          <dd><LineView line={rows.table} /></dd>
        </>
      )}
      {rows.lineup && (
        <>
          <dt>Startelleveren</dt>
          <dd>
            {rows.lineup.map((line, i) => (
              <span key={i} className="match-insight-line"><LineView line={line} /></span>
            ))}
          </dd>
        </>
      )}
    </>
  );
}
