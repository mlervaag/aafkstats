import { PLAYED_SQL, all, open } from "@aafkstats/db";
import {
  loadDeclaredCoaches,
  loadSeason,
  loadSeasonCoaches,
  loadStandings,
  type ArchiveMatch,
  type SeasonSummary,
} from "@/lib/archive";
import type { OgStat, ResultMark } from "./card";

/**
 * Hva delingsbildet for en sesong skal vise.
 *
 * Delt i en henting (`loadSeasonCard`) og en ren funksjon (`seasonCard`), slik at
 * reglene for hva som vises når, kan testes uten database og uten å tegne et
 * bilde.
 */

export interface SeasonCardInput {
  year: number;
  lead: SeasonSummary | null;
  /** Andre konkurranser samme år, f.eks. cupen. */
  others: SeasonSummary[];
  /** Seriekampene i dato-rekkefølge, også de som ikke er spilt ennå. */
  leagueMatches: Pick<ArchiveMatch, "status" | "result">[];
  /** Lag i sluttabellen, når arkivet har den. */
  tableSize: number | null;
  /** Målscorerne for hele året, flest mål først. Tom når målene ikke er komplette. */
  scorers: { name: string; goals: number }[];
  coaches: string[];
  sourceResults: number;
}

export interface SeasonCard {
  eyebrow: string;
  badge: { text: string; tone: "accent" | "muted" } | null;
  lines: string[];
  strip: ResultMark[];
  stripCaption: string | null;
  stats: OgStat[];
  alt: string;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
}

/**
 * Toppscoreren, eller flere ved delt førsteplass.
 *
 * Bare når hvert AaFK-mål det året har en målscorer i arkivet. Ellers kan den
 * som står øverst, være feil, og det er bedre å ikke nevne noen.
 */
function topScorerLine(scorers: SeasonCardInput["scorers"]): string | null {
  const top = scorers[0];
  if (!top || top.goals === 0) return null;
  const tied = scorers.filter((s) => s.goals === top.goals).map((s) => s.name);
  if (tied.length > 3) return null;
  const label = tied.length === 1 ? "Toppscorer" : "Toppscorere";
  return `${label}: ${joinNames(tied)} (${plural(top.goals, "mål", "mål")})`;
}

export function seasonCard(input: SeasonCardInput): SeasonCard {
  const { year, lead } = input;

  if (!lead) {
    const n = input.sourceResults;
    return {
      eyebrow: "Historiske kilder",
      badge: { text: "Ufullstendig", tone: "muted" },
      lines: [`${plural(n, "resultat", "resultater")} fra historiske kilder, men ingen komplett kampliste ennå.`],
      strip: [],
      stripCaption: null,
      stats: [],
      alt: `AaFK ${year}: ${plural(n, "resultat", "resultater")} fra historiske kilder.`,
    };
  }

  const eyebrow = [lead.competition, lead.competitionTier ? `nivå ${lead.competitionTier}` : null]
    .filter(Boolean)
    .join(" · ");

  const notStarted = lead.coverage === "not_started";
  const inProgress = !notStarted && (lead.coverage === "in_progress" || lead.scheduled > 0);
  const complete = lead.coverage === "complete";

  let badge: SeasonCard["badge"] = null;
  if (lead.finalPosition !== null && !inProgress) {
    badge = {
      text: input.tableSize ? `${lead.finalPosition}. plass av ${input.tableSize}` : `${lead.finalPosition}. plass`,
      tone: "accent",
    };
  } else if (notStarted) {
    badge = { text: "Terminliste", tone: "accent" };
  } else if (inProgress) {
    badge = { text: "Pågår", tone: "accent" };
  } else if (!complete) {
    badge = { text: "Ufullstendig", tone: "muted" };
  }

  const lines: string[] = [];
  const scorer = topScorerLine(input.scorers);
  if (scorer) lines.push(scorer);
  if (input.coaches.length > 0 && input.coaches.length <= 3) {
    lines.push(`${input.coaches.length === 1 ? "Trener" : "Trenere"}: ${joinNames(input.coaches)}`);
  }
  if (lines.length < 2) {
    const cups = input.others.filter((s) => s.played > 0 && s.competitionType !== "friendly").map((s) => `${s.competition} (${plural(s.played, "kamp", "kamper")})`);
    if (cups.length > 0) lines.push(`Også ${joinNames(cups)}`);
  }

  const strip: ResultMark[] = input.leagueMatches.flatMap((m): ResultMark[] => {
    if (m.status === "scheduled") return ["upcoming"];
    return m.result ? [m.result] : [];
  });
  const remaining = strip.filter((m) => m === "upcoming").length;
  const stripCaption = strip.length >= 4
    ? notStarted
      ? `${plural(remaining, "seriekamp", "seriekamper")} på terminlista`
      : remaining > 0
      ? `Seriekampene så langt · ${plural(remaining, "kamp", "kamper")} igjen`
      : "Seriekampene i rekkefølge"
    : null;

  // Seks nuller på rad er ikke nøkkeltall. Før første kamp står bare ruterekka.
  const stats: OgStat[] = notStarted ? [] : [
    { label: "Kamper", value: lead.played, note: complete || inProgress ? null : "registrert så langt" },
    { label: "Seire", value: lead.wins },
    { label: "Uavgjort", value: lead.draws },
    { label: "Tap", value: lead.losses },
    { label: "Mål", value: `${lead.goalsFor}–${lead.goalsAgainst}` },
  ];

  const altParts = [
    `AaFK ${year} i ${lead.competition}`,
    badge && lead.finalPosition !== null && !inProgress ? badge.text : null,
    ...(notStarted ? [`${plural(lead.scheduled, "kamp", "kamper")} på terminlista`] : [
      `${lead.wins} seire, ${lead.draws} uavgjort og ${lead.losses} tap`,
      `målforskjell ${lead.goalsFor}–${lead.goalsAgainst}`,
    ]),
    scorer,
  ].filter(Boolean);

  return { eyebrow, badge, lines: lines.slice(0, 2), strip, stripCaption, stats, alt: `${altParts.join(", ")}.` };
}

/**
 * Målscorerne for et år, eller ingen hvis noen av AaFKs mål mangler målscorer.
 *
 * Telles fra hendelsene, ikke fra stallen: stallen bygger på lagoppstillinger,
 * som mangler før ca. 1982, mens målscorerne ofte er kjent langt tilbake.
 * Selvmål teller for AaFK, men gir ingen AaFK-målscorer.
 */
function loadCompleteScorers(year: number): { name: string; goals: number }[] {
  const db = open();
  try {
    const totals = all<{ goals: number; scored: number }>(
      db,
      `SELECT
         (SELECT coalesce(sum(aafk_score), 0) FROM matches WHERE season = ? AND ${PLAYED_SQL}) AS goals,
         (SELECT count(*) FROM match_events e JOIN matches m ON m.match_id = e.match_id
           WHERE e.season = ? AND e.team = 'aafk'
             AND e.event_type IN ('goal', 'penalty_goal', 'own_goal')
             AND (e.event_type = 'own_goal' OR e.player IS NOT NULL)
             AND m.status IN ('played', 'awarded')) AS scored`,
      year,
      year,
    )[0];
    if (!totals || totals.goals === 0 || totals.goals !== totals.scored) return [];
    return all<{ name: string; goals: number }>(
      db,
      `SELECT e.player AS name, count(*) AS goals
         FROM match_events e
        WHERE e.season = ? AND e.team = 'aafk' AND e.event_type IN ('goal', 'penalty_goal')
          AND e.player IS NOT NULL
        GROUP BY e.player
        ORDER BY goals DESC, name`,
      year,
    );
  } finally {
    db.close();
  }
}

export function loadSeasonCard(year: number): SeasonCard | null {
  const data = loadSeason(year);
  if (!data) return null;
  const lead = data.summaries[0] ?? null;
  const leagueMatches = lead ? data.matches.filter((m) => m.competition === lead.competition) : [];
  const tableSize = lead && lead.finalPosition !== null
    ? loadStandings(lead.competitionId, year).table.length || null
    : null;
  const coaches = loadSeasonCoaches(year).map((c) => c.name);
  const declared = coaches.length === 0 ? loadDeclaredCoaches(year).map((c) => c.name) : [];
  return seasonCard({
    year,
    lead,
    others: data.summaries.slice(1),
    leagueMatches,
    tableSize,
    scorers: loadCompleteScorers(year),
    coaches: [...new Set([...coaches, ...declared])],
    sourceResults: data.sourceResults.length,
  });
}
