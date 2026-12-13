import { loadOpponent, type ArchiveMatch, type OpponentSummary } from "@/lib/archive";
import { formatDate } from "@/lib/date";
import { shootoutFrom, shootoutWords } from "@/lib/score";
import type { OgStat, ResultMark } from "./card";

/** Hva delingsbildet for en motstander skal vise. Ren funksjon, testes uten database. */

export interface OpponentCard {
  opponent: string;
  eyebrow: string;
  strip: ResultMark[];
  stripCaption: string | null;
  lastMeeting: string | null;
  nextMeeting: string | null;
  stats: OgStat[];
  alt: string;
}

/** Flere ruter enn dette blir for små til å lese i en feed. */
export const MAX_STRIP = 60;

export function opponentCard(summary: OpponentSummary, matches: ArchiveMatch[]): OpponentCard {
  // Nyeste først fra databasen; stripa leses fra venstre, eldst først.
  const chronological = [...matches].sort((a, b) => a.date.localeCompare(b.date));
  const decided = chronological.filter((m) => m.result !== null);
  const strip = decided.slice(-MAX_STRIP).map((m): ResultMark => {
    const shootout = shootoutFrom(m);
    return shootout === "won" ? "S-str" : shootout === "lost" ? "T-str" : m.result as ResultMark;
  });
  const stripCaption = decided.length > MAX_STRIP
    ? `De siste ${MAX_STRIP} kampene med resultat`
    : decided.length >= 3 ? "Alle kampene med resultat, eldst til venstre" : null;

  const last = decided.at(-1);
  const lastShootout = last ? shootoutWords(shootoutFrom(last)) : null;
  const lastMeeting = last
    ? `Sist: ${last.isHome ? `AaFK ${last.aafkScore}–${last.opponentScore} ${summary.opponent}` : `${summary.opponent} ${last.opponentScore}–${last.aafkScore} AaFK`}${lastShootout ? `, AaFK ${lastShootout}` : ""}, ${formatDate(last.date)}`
    : null;
  const next = chronological.find((m) => m.status === "scheduled");
  const nextMeeting = next ? `Neste: ${next.isHome ? "hjemme" : "borte"} ${formatDate(next.date)}` : null;

  const firstYear = summary.firstMeeting.slice(0, 4);
  const lastYear = summary.lastMeeting?.slice(0, 4) ?? firstYear;
  const span = firstYear === lastYear ? firstYear : `${firstYear}–${lastYear}`;
  const eyebrow = summary.played > 0
    ? `Innbyrdes oppgjør · ${span} · ${summary.played} ${summary.played === 1 ? "kamp" : "kamper"}`
    : "Innbyrdes oppgjør";

  const stats: OgStat[] = summary.played > 0
    ? [
        { label: "Seire", value: summary.wins },
        { label: "Uavgjort", value: summary.draws },
        { label: "Tap", value: summary.losses },
        { label: "Mål", value: `${summary.goalsFor}–${summary.goalsAgainst}` },
      ]
    : [];

  const alt = summary.played > 0
    ? `AaFK mot ${summary.opponent}: ${summary.played} kamper ${span}, ${summary.wins} seire, ${summary.draws} uavgjort og ${summary.losses} tap.`
    : `AaFK mot ${summary.opponent} i AaFK-arkivet.`;

  return { opponent: summary.opponent, eyebrow, strip, stripCaption, lastMeeting, nextMeeting, stats, alt };
}

export function loadOpponentCard(id: string): OpponentCard | null {
  const data = loadOpponent(id);
  return data ? opponentCard(data.summary, data.matches) : null;
}
