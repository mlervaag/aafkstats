import type { OpponentInsights, OpponentStreak, Tally } from "@aafkstats/query";
import type { PendingMilestone } from "@aafkstats/query/services/match-insights";
import type { Line } from "@/lib/match-insights";
import { formatDateShort } from "@/lib/date";

/**
 * «Før kampen»: det arkivet vet om oppgjøret før det er spilt.
 *
 * En kamp på terminlista hadde bare dato, bane og «Kampen er ikke spilt». Den som
 * slår den opp uka før, vil vite hvordan det pleier å gå mot dette laget, og det
 * lå på motstandersiden hele tiden.
 *
 * Teksten lages her og ikke i komponenten, så reglene kan prøves uten å tegne noe.
 */

/** Under dette sier største seier og rekker det samme som kamplista rett under. */
const MIN_MEETINGS = 4;

const STREAK: Record<OpponentStreak["kind"], (n: number) => string> = {
  unbeaten: (n) => `AaFK er uten tap i de ${n} siste møtene`,
  winless: (n) => `AaFK er uten seier i de ${n} siste møtene`,
  wins: (n) => `AaFK har vunnet de ${n} siste møtene`,
  losses: (n) => `AaFK har tapt de ${n} siste møtene`,
};

/** «13 seire, 1 uavgjort og 21 tap». */
export function tallyWords(tally: Pick<Tally, "wins" | "draws" | "losses">): string {
  return `${tally.wins} ${tally.wins === 1 ? "seier" : "seire"}, ${tally.draws} uavgjort og ${tally.losses} tap`;
}

export interface PreMatchRow {
  label: string;
  lines: Line[];
}

export interface PreMatchInput {
  opponent: string;
  isHome: boolean;
  neutralVenue: boolean;
  insights: OpponentInsights;
  milestones: PendingMilestone[];
}

/** «Kristoffer Nessø har 98 kamper i serie og cup, to unna 100.» */
export function pendingLine(m: PendingMilestone): Line {
  const reg = m.exact ? "" : "registrerte ";
  const unit = m.kind === "matches" ? "kamper" : "mål";
  return [
    m.player.id ? { text: m.player.name, href: `/personer/${m.player.id}` } : { text: m.player.name },
    { text: ` har ${m.count} ${reg}${unit} i serie og cup, ${m.target - m.count} unna ${m.target}.` },
  ];
}

export function preMatchRows({ opponent, isHome, neutralVenue, insights, milestones }: PreMatchInput): PreMatchRow[] {
  const rows: PreMatchRow[] = [];
  const { home, away, neutral } = insights;
  const all: Tally = {
    played: insights.counted,
    wins: home.wins + away.wins + neutral.wins,
    draws: home.draws + away.draws + neutral.draws,
    losses: home.losses + away.losses + neutral.losses,
    goalsFor: home.goalsFor + away.goalsFor + neutral.goalsFor,
    goalsAgainst: home.goalsAgainst + away.goalsAgainst + neutral.goalsAgainst,
  };

  if (all.played > 0) {
    rows.push({ label: "Innbyrdes", lines: [[{ text: tallyWords(all) }, { text: ` · mål ${all.goalsFor}–${all.goalsAgainst}`, muted: true }]] });
    // På nøytral bane sier verken hjemme- eller bortestatistikken noe om kampen.
    const side = isHome ? home : away;
    if (!neutralVenue && side.played > 0 && side.played < all.played) {
      rows.push({ label: isHome ? "Hjemme" : "Borte", lines: [[{ text: tallyWords(side) }, { text: ` · mål ${side.goalsFor}–${side.goalsAgainst}`, muted: true }]] });
    }
  }
  if (all.played >= MIN_MEETINGS) {
    const run = insights.currentRun;
    if (run) {
      rows.push({ label: "Rekka nå", lines: [[{ text: STREAK[run.kind](run.length) }, { text: ", siden " }, { text: formatDateShort(run.from.date), href: run.from.url }]] });
    }
    const best = insights.biggestWin;
    if (best) {
      rows.push({
        label: "Største seier",
        lines: [[{ text: `${best.aafkScore}–${best.opponentScore}`, href: best.url }, { text: `, ${formatDateShort(best.date)}`, muted: true }]],
      });
    }
    const top = insights.topScorers[0];
    if (top) {
      // Flere kan dele toppen. Da nevnes alle, ikke bare den første i alfabetet.
      const shared = insights.topScorers.filter((s) => s.goals === top.goals);
      rows.push({
        label: "Flest mål",
        lines: [[
          ...shared.flatMap((s, i) => [
            ...(i === 0 ? [] : [{ text: i === shared.length - 1 ? " og " : ", " }]),
            s.url ? { text: s.name, href: s.url } : { text: s.name },
          ]),
          { text: `, ${top.goals}${shared.length > 1 ? " hver" : ""} mot ${opponent}`, muted: true },
        ]],
      });
    }
  }
  if (milestones.length > 0) rows.push({ label: "Milepæler i sikte", lines: milestones.map(pendingLine) });
  return rows;
}

/** Hva tallene bygger på, eller at lagene aldri har møttes. */
export function preMatchScope(opponent: string, counted: number, shootouts = false): string {
  if (counted === 0) return `Arkivet har ingen tidligere kamp mellom AaFK og ${opponent} i serie eller cup.`;
  return `Regnet av ${counted === 1 ? "ett tidligere møte" : `${counted} tidligere møter`} i serie, cup, europacup og kvalifisering. Treningskamper er ikke med.${shootouts ? " Kamper avgjort på straffer står som uavgjort." : ""}`;
}
