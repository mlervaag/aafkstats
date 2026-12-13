import type { InsightPlayer, LineupChange, MatchInsights, Milestone, TableAfter } from "@aafkstats/query/services/match-insights";

/**
 * Setningene i «Rundt kampen» om milepæler, tabellen og startelleveren.
 *
 * Tallene regnes i `computeMatchInsights`; her blir de til tekst. Teksten er
 * delt i biter med og uten lenke, så komponenten bare setter dem sammen og
 * reglene kan testes uten å tegne noe.
 */
export type Part = { text: string; href?: string; muted?: boolean };
export type Line = Part[];

export interface InsightRows {
  milestones: Line[];
  table: Line | null;
  lineup: Line[] | null;
}

/** Tabellsetningen venter til tredje seriekamp: «0 poeng etter 1 kamp» sier ingenting. */
export const TABLE_FROM_ROUND = 3;

function personPart(player: InsightPlayer): Part {
  return player.id ? { text: player.name, href: `/personer/${player.id}` } : { text: player.name };
}

/** «A», «A og B», «A, B og C», som lenker. */
export function namesParts(players: InsightPlayer[]): Part[] {
  const parts: Part[] = [];
  players.forEach((player, i) => {
    if (i > 0) parts.push({ text: i === players.length - 1 ? " og " : ", " });
    parts.push(personPart(player));
  });
  return parts;
}

function milestoneText(m: Milestone, plural: boolean): string {
  const reg = m.exact ? "" : "registrerte ";
  switch (m.kind) {
    case "debut": return " spilte sin første kamp for AaFK.";
    case "first_goal": return plural ? " scoret sine første mål for AaFK." : " scoret sitt første mål for AaFK.";
    case "matches": return ` spilte sin ${m.count}. ${reg}kamp i serie og cup.`;
    case "goals": return ` scoret sitt ${m.count}. ${reg}mål i serie og cup.`;
    case "last": return " spilte sin siste kamp for AaFK.";
  }
}

/**
 * Én setning per milepæl, med spilleren først. Debuter og første mål i samme
 * kamp står i én setning: «A og B spilte sin første kamp for AaFK.»
 */
export function milestoneLines(milestones: Milestone[]): Line[] {
  const groups = new Map<string, Milestone[]>();
  milestones.forEach((m, i) => {
    const key = m.kind === "debut" || m.kind === "first_goal" ? m.kind : `${i}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  });
  return [...groups.values()].map((group) => {
    const first = group[0]!;
    const line: Line = [...namesParts(group.map((m) => m.player)), { text: milestoneText(first, group.length > 1) }];
    if (first.kind === "last") {
      line.push({ text: ` Det ble ${first.count} ${first.exact ? "" : "registrerte "}kamper i serie og cup.`, muted: true });
    }
    return line;
  });
}

export function tableLine(table: TableAfter | null, season: number): Line | null {
  if (!table || table.played < TABLE_FROM_ROUND) return null;
  const points = `${table.points} poeng etter ${table.played} seriekamper`;
  const line: Line = [{ text: table.position ? `${table.position}. plass med ${points}` : points }];
  if (season < 1987) line.push({ text: " · to poeng for seier", muted: true });
  return line;
}

/** «Inn» og «Ut» på hver sin linje: fem navn hver blir uleselige i én rekke på telefon. */
export function lineupLines(change: LineupChange | null): Line[] | null {
  if (!change) return null;
  const previous: Part = { text: "forrige seriekamp", href: `/kamp/${change.previousId}` };
  if (change.in.length === 0 && change.out.length === 0) {
    if (change.sameRun >= 3) return [[{ text: `Uendret for ${change.sameRun}. seriekamp på rad` }]];
    return [[{ text: "Uendret fra " }, previous]];
  }
  return [
    [{ text: "Inn: " }, ...namesParts(change.in)],
    [{ text: "Ut: " }, ...namesParts(change.out)],
    [{ text: "Sammenlignet med ", muted: true }, { ...previous, muted: true }],
  ];
}

export function insightRows(insights: MatchInsights | undefined, season: number): InsightRows {
  return {
    milestones: insights ? milestoneLines(insights.milestones) : [],
    table: tableLine(insights?.table ?? null, season),
    lineup: lineupLines(insights?.lineup ?? null),
  };
}

export function hasInsights(rows: InsightRows): boolean {
  return rows.milestones.length > 0 || rows.table !== null || rows.lineup !== null;
}

/** Lenkefri tekst, til tester og metadata. */
export function lineText(line: Line): string {
  return line.map((part) => part.text).join("");
}
