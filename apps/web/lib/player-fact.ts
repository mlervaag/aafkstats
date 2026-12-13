import { all, open, PLAYED_SQL } from "@aafkstats/db";
import { getPlayerMatches, type PlayerIdentity } from "@aafkstats/query/services/player-matches";
import { getDerivedPlayerById } from "@/lib/derived-players";
import { formatDate } from "@/lib/date";
import { getPersonById, getPersonSeasons } from "@/lib/people";
import { LINEUP_COVERAGE, loadLineupCoverage } from "@/lib/og/player";
import { shootoutWords } from "@/lib/score";
import {
  HIGHLIGHT_IDS,
  highlights,
  played,
  type Highlight,
  type HighlightId,
  type PlayerMatch,
} from "@/lib/player-career";

/**
 * Ett faktum fra «Verdt å vite» på egen adresse, til deling.
 *
 * Faktumet regnes alltid over hele karrieren. Filtrene på spillersiden ligger
 * bare i nettleseren, og en delt lenke skal vise det samme for alle som åpner
 * den. Derfor deles bare faktaene i ufiltrert visning.
 */

export interface PlayerFact {
  personId: string;
  name: string;
  fact: Highlight;
  /** «Hjemme, 3–1 seier» for fakta som gjelder én kamp. */
  matchLine: string | null;
  /** Hvorfor faktumet kan være ufullstendig, eller null når arkivet er komplett for det. */
  caveat: string | null;
}

export function isHighlightId(value: string): value is HighlightId {
  return (HIGHLIGHT_IDS as readonly string[]).includes(value);
}

export function playerFactPath(personId: string, factId: HighlightId): string {
  return `/personer/${personId}/fakta/${factId}`;
}

/** «1975–1981» eller «1975, 1977–1978»: sammenhengende år slås sammen. */
export function yearRanges(years: number[]): string {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const year of [...sorted.slice(1), Number.NaN]) {
    if (year === prev! + 1) {
      prev = year;
      continue;
    }
    if (start !== undefined) parts.push(start === prev ? `${start}` : `${start}–${prev}`);
    start = year;
    prev = year;
  }
  return parts.join(", ");
}

function years(from: number, to: number): number[] {
  const out: number[] = [];
  for (let year = from; year <= to; year++) out.push(year);
  return out;
}

/**
 * Når et delt faktum trenger et forbehold.
 *
 * Arkivet har lagoppstillinger fra omkring 1982. Før det kjennes en spiller
 * bare fra kampene der han scoret, og en «første kamp» fra 1976 er da bare den
 * første kampen arkivet vet om. På spillersiden står det i «Hva arkivet vet»;
 * i en delt lenke må det stå ved faktumet selv.
 */
export interface FactCoverage {
  /** Andelen kamper med lagoppstilling per sesong (`loadLineupCoverage`). */
  lineups: Map<number, number>;
  /** Andelen AaFK-mål med kjent målscorer per sesong (`loadScorerCoverage`). */
  scorers: Map<number, number>;
}

/**
 * Et år regnes som komplett for mål når nesten alle målene har scorer. Noen få
 * mål uten navn finnes i de fleste moderne sesonger; de skal ikke gi forbehold
 * på hvert eneste mål-faktum.
 */
export const SCORER_COVERAGE = 0.9;

export function factCaveat(
  id: HighlightId,
  matches: PlayerMatch[],
  coverage: FactCoverage,
  knownSeasons: number[] = [],
): string | null {
  const playedSeasons = matches.filter(played).map((match) => match.season);
  const all = [...playedSeasons, ...knownSeasons];
  if (all.length === 0) return null;
  const spanStart = Math.min(...all);
  const spanEnd = Math.max(...all);
  // Kampfakta avhenger av oppstillingene, målfakta av om målscorerne er kjent:
  // før 1982 kjennes mange mål uten at oppstillingen gjør det.
  const uncovered = (from: number, to: number) =>
    years(from, to).filter((year) => (coverage.lineups.get(year) ?? 0) < LINEUP_COVERAGE);
  const unscored = (from: number, to: number) =>
    years(from, to).filter((year) => (coverage.scorers.get(year) ?? 0) < SCORER_COVERAGE);

  switch (id) {
    case "forste-kamp": {
      const first = matches.find(played);
      if (!first) return null;
      const gaps = uncovered(spanStart, first.season);
      return gaps.length > 0
        ? "Den første kampen arkivet kjenner. Det kan finnes tidligere kamper arkivet ikke har oppstilling fra."
        : null;
    }
    case "siste-kamp": {
      const last = matches.filter(played).at(-1);
      if (!last) return null;
      const gaps = uncovered(last.season, spanEnd);
      return gaps.length > 0
        ? "Den siste kampen arkivet kjenner. Det kan finnes senere kamper arkivet ikke har oppstilling fra."
        : null;
    }
    case "forste-mal": {
      const first = matches.find((match) => match.goals.length > 0);
      if (!first) return null;
      const gaps = unscored(spanStart, first.season);
      return gaps.length > 0 ? `Det første målet arkivet kjenner. Arkivet er ikke komplett for ${yearRanges(gaps)}.` : null;
    }
    case "flest-mal-i-en-kamp":
    case "flest-mal-mot": {
      const gaps = unscored(spanStart, spanEnd);
      return gaps.length > 0 ? `Regnet ut fra kampene arkivet kjenner. Arkivet er ikke komplett for ${yearRanges(gaps)}.` : null;
    }
    case "resultater":
      // Resultatene regnes allerede bare på kampene med kjent oppstilling, og
      // teksten sier det.
      return null;
  }
}

function resultWord(result: string | null): string {
  if (result === "S") return " seier";
  if (result === "T") return " tap";
  if (result === "U") return " uavgjort";
  return "";
}

export function matchLine(match: PlayerMatch): string | null {
  const where = match.isHome ? "Hjemme" : "Borte";
  if (match.aafkScore === null || match.opponentScore === null) return where;
  // En straffekamp står som uavgjort i tellingen, men «uavgjort» alene sier
  // ikke at AaFK gikk videre.
  const shootout = shootoutWords(match.shootout);
  if (shootout) return `${where}, ${match.aafkScore}–${match.opponentScore}, ${shootout}`;
  return `${where}, ${match.aafkScore}–${match.opponentScore}${resultWord(match.result)}`;
}

/**
 * Andelen av AaFKs mål i hver sesong der målscoreren er kjent. Selvmål telles
 * som kjent; de har ingen AaFK-scorer å mangle. Samme regel som toppscoreren på
 * sesongbildet (`lib/og/season.ts`).
 */
export function loadScorerCoverage(): Map<number, number> {
  const db = open();
  try {
    const rows = all<{ season: number; goals: number; named: number }>(
      db,
      `SELECT g.season, g.goals, coalesce(n.named, 0) AS named
         FROM (SELECT season, sum(aafk_score) AS goals FROM matches WHERE ${PLAYED_SQL} GROUP BY season) g
         LEFT JOIN (
           SELECT e.season, count(*) AS named
             FROM match_events e JOIN matches m ON m.match_id = e.match_id
            WHERE e.team = 'aafk' AND e.event_type IN ('goal', 'penalty_goal', 'own_goal')
              AND (e.event_type = 'own_goal' OR e.player IS NOT NULL)
              AND m.status IN ('played', 'awarded')
            GROUP BY e.season
         ) n ON n.season = g.season`,
    );
    return new Map(rows.map((r) => [r.season, r.goals > 0 ? r.named / r.goals : 1]));
  } finally {
    db.close();
  }
}

/** Alle faktaene for en person eller en spiller kjent fra oppstillingene, eller null. */
export function loadPlayerFacts(personId: string): PlayerFact[] | null {
  let who: PlayerIdentity;
  let name: string;
  let knownSeasons: number[] = [];
  const person = getPersonById(personId);
  if (person) {
    who = { personId };
    name = person.name;
    knownSeasons = getPersonSeasons(personId).map((season) => season.season);
  } else {
    const derived = getDerivedPlayerById(personId);
    if (!derived) return null;
    who = { personKey: derived.personKey };
    name = derived.name;
  }

  const matches = getPlayerMatches(who);
  const coverage = { lineups: loadLineupCoverage(), scorers: loadScorerCoverage() };
  return highlights(matches, { formatDate }).map((fact) => {
    const match = fact.href ? matches.find((entry) => entry.url === fact.href) : undefined;
    return {
      personId,
      name,
      fact,
      matchLine: match ? matchLine(match) : null,
      caveat: factCaveat(fact.id, matches, coverage, knownSeasons),
    };
  });
}

/** Ett faktum, eller null når personen eller faktumet ikke finnes. */
export function loadPlayerFact(personId: string, factId: string): PlayerFact | null {
  if (!isHighlightId(factId)) return null;
  return loadPlayerFacts(personId)?.find((entry) => entry.fact.id === factId) ?? null;
}

export function playerFactDescription(data: PlayerFact): string {
  const { fact } = data;
  const text = `${data.name}, ${fact.label.toLowerCase()}: ${fact.value}. ${capitalize(fact.detail)}.`;
  return data.caveat ? `${text} ${data.caveat}` : text;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
