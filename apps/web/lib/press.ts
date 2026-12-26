import { all, open } from "@aafkstats/db";
import type { OpponentInsights, OpponentStreak, RecordMatch, Tally } from "@aafkstats/query";
import type { PendingMilestone } from "@aafkstats/query/services/match-insights";
import { formatDate, formatWeekdayDate } from "@/lib/date";
import { tallyWords } from "@/lib/pre-match";
import { shootoutWords } from "@/lib/score";

/**
 * Fakta foran en kamp, som hele setninger en redaksjon kan lime inn.
 *
 * «Før kampen» på kampsiden viser de samme tallene som en faktaliste. Der står
 * sammenhengen rundt. En setning som kopieres ut, mister den, så hver setning
 * her må tåle å stå alene: laget er nevnt, tallene sier hva de teller, og
 * datoen har årstall.
 */

export const PRESS_CREDIT = "Kilde: AaFK-arkivet, aafkarkivet.no";

export interface PressFact {
  text: string;
  /** Siden i arkivet der tallet kan etterprøves. */
  href: string;
}

export interface PressMatch {
  matchId: string;
  date: string;
  kickoff: string | null;
  competition: string;
  round: number | null;
  venue: string | null;
  isHome: boolean;
  neutralVenue: boolean;
  opponentClubId: string;
  /** Kortnavnet, slik laget heter i en avis: HamKam og ikke Hamarkameratene. */
  opponent: string;
}

/** De neste kampene på terminlista fra og med `today`. */
export function loadPressMatches(today: string, limit: number): PressMatch[] {
  const db = open();
  try {
    return all<Omit<PressMatch, "isHome" | "neutralVenue"> & { isHome: number; neutralVenue: number }>(
      db,
      `SELECT m.id AS matchId, m.match_date AS date, m.kickoff, m.competition_name AS competition,
              CASE WHEN m.round_derived THEN NULL ELSE m.round END AS round,
              m.venue_name AS venue, m.is_home AS isHome, m.neutral_venue AS neutralVenue,
              m.opponent_club_id AS opponentClubId, coalesce(c.short_name, c.name) AS opponent
         FROM core_matches m
         JOIN core_clubs c ON c.id = m.opponent_club_id
        WHERE m.status = 'scheduled' AND m.match_date >= ?
        ORDER BY m.match_date, coalesce(m.kickoff, ''), m.id
        LIMIT ?`,
      today,
      limit,
    ).map((row) => ({ ...row, isHome: row.isHome === 1, neutralVenue: row.neutralVenue === 1 }));
  } finally {
    db.close();
  }
}

export function pressTitle(match: Pick<PressMatch, "isHome" | "opponent">): string {
  return match.isHome ? `AaFK–${match.opponent}` : `${match.opponent}–AaFK`;
}

/** «Søndag 7. mars 2027 kl. 18.00 · Norgesmesterskapet, 4. runde». */
export function pressWhen(match: PressMatch): string {
  // Året er med, for teksten kopieres ut og leses kanskje lenge før kampen.
  const when = `${formatWeekdayDate(match.date)} ${match.date.slice(0, 4)}`;
  const parts = [
    `${when[0]!.toUpperCase()}${when.slice(1)}${match.kickoff ? ` kl. ${match.kickoff.replace(":", ".")}` : ""}`,
    `${match.competition}${match.round ? `, ${match.round}. runde` : ""}`,
    match.venue,
  ];
  return parts.filter(Boolean).join(" · ");
}

function played(match: RecordMatch, opponent: string): string {
  const score = match.isHome
    ? `AaFK–${opponent} ${match.aafkScore}–${match.opponentScore}`
    : `${opponent}–AaFK ${match.opponentScore}–${match.aafkScore}`;
  const words = shootoutWords(match.shootout);
  return `${score}${words ? ` (AaFK ${words})` : ""}, ${formatDate(match.date)}`;
}

const RUN: Record<OpponentStreak["kind"], (n: number, opponent: string) => string> = {
  unbeaten: (n, opponent) => `AaFK har ikke tapt noen av de ${n} siste kampene mot ${opponent}`,
  winless: (n, opponent) => `AaFK har ikke vunnet noen av de ${n} siste kampene mot ${opponent}`,
  wins: (n, opponent) => `AaFK har vunnet de ${n} siste kampene mot ${opponent}`,
  losses: (n, opponent) => `AaFK har tapt de ${n} siste kampene mot ${opponent}`,
};

function joined(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
}

const sum = (insights: OpponentInsights): Tally => {
  const parts = [insights.home, insights.away, insights.neutral];
  const total = (key: keyof Tally) => parts.reduce((n, part) => n + part[key], 0);
  return {
    played: total("played"), wins: total("wins"), draws: total("draws"), losses: total("losses"),
    goalsFor: total("goalsFor"), goalsAgainst: total("goalsAgainst"),
  };
};

/** Under dette sier største seier og toppscorer det samme som resultatene selv. */
const MIN_MEETINGS = 4;

/** Én delt førsteplass på flere enn dette er ikke en opplysning. */
const MAX_SHARED = 3;

export function milestoneFact(milestone: PendingMilestone, fallback: string): PressFact {
  const unit = milestone.kind === "matches" ? "kamper" : "mål";
  const count = milestone.exact ? `${milestone.count} ${unit}` : `${milestone.count} registrerte ${unit}`;
  return {
    text: `${milestone.player.name} har ${count} for AaFK i serie, cup, europacup og kvalifisering, og mangler ${milestone.target - milestone.count} på ${milestone.target}.`,
    href: milestone.player.id ? `/personer/${milestone.player.id}` : fallback,
  };
}

/** Setningene foran én kamp. `milestones` gjelder bare den aller neste tellende kampen. */
export function pressFacts(match: PressMatch, insights: OpponentInsights, milestones: readonly PendingMilestone[] = []): PressFact[] {
  const { opponent } = match;
  const opponentPage = `/motstander/${match.opponentClubId}`;
  const fromMilestones = milestones.map((milestone) => milestoneFact(milestone, `/kamp/${match.matchId}`));
  const all = sum(insights);
  if (all.played === 0) {
    return [
      { text: `Arkivet har ingen tidligere kamp mellom AaFK og ${opponent} i serie eller cup.`, href: opponentPage },
      ...fromMilestones,
    ];
  }

  const facts: PressFact[] = [{
    text: all.played === 1
      ? `AaFK og ${opponent} har møttes én gang før i serie, cup, europacup og kvalifisering.`
      : `AaFK og ${opponent} har møttes ${all.played} ganger i serie, cup, europacup og kvalifisering: ${tallyWords(all)} for AaFK, med ${all.goalsFor}–${all.goalsAgainst} i mål.`,
    href: opponentPage,
  }];

  const side = match.isHome ? insights.home : insights.away;
  // På nøytral bane sier hjemme- og bortestatistikken ingenting om kampen.
  if (!match.neutralVenue && side.played > 1 && side.played < all.played) {
    facts.push({
      text: `${match.isHome ? "Hjemme" : "Borte"} mot ${opponent} har AaFK ${tallyWords(side)} på ${side.played} kamper, med ${side.goalsFor}–${side.goalsAgainst} i mål.`,
      href: opponentPage,
    });
  }
  const last = insights.lastMeeting;
  if (last) facts.push({ text: `Forrige møte var ${played(last, opponent)}.`, href: last.url });

  const run = insights.currentRun;
  if (run) {
    facts.push({ text: `${RUN[run.kind](run.length, opponent)}. Den første i rekka var ${played(run.from, opponent)}.`, href: run.from.url });
  }
  if (all.played >= MIN_MEETINGS) {
    if (insights.biggestWin) facts.push({ text: `AaFKs største seier mot ${opponent} er ${played(insights.biggestWin, opponent)}.`, href: insights.biggestWin.url });
    if (insights.biggestDefeat) facts.push({ text: `AaFKs største tap mot ${opponent} er ${played(insights.biggestDefeat, opponent)}.`, href: insights.biggestDefeat.url });
    const top = insights.topScorers[0];
    const shared = insights.topScorers.filter((scorer) => scorer.goals === top?.goals);
    if (top && shared.length <= MAX_SHARED) {
      const known = insights.goalsWithScorer < insights.goalsScored
        ? ` Arkivet har en AaFK-målscorer på ${insights.goalsWithScorer} av de ${insights.goalsScored} målene.`
        : "";
      facts.push({
        text: `${joined(shared.map((scorer) => scorer.name))} har flest mål for AaFK mot ${opponent}: ${top.goals}${shared.length > 1 ? " hver" : ""}.${known}`,
        href: top.url ?? opponentPage,
      });
    }
  }
  return [...facts, ...fromMilestones];
}

/** Teksten som havner på utklippstavla. Kilden følger med, så den ikke må huskes. */
export function pressCopyText(facts: readonly PressFact[], heading?: string): string {
  if (facts.length === 1 && !heading) return `${facts[0]!.text} (${PRESS_CREDIT})`;
  return [...(heading ? [heading, ""] : []), ...facts.map((fact) => `• ${fact.text}`), "", PRESS_CREDIT].join("\n");
}
