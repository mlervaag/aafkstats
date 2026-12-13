import type { AgainstAafk } from "@aafkstats/query/services/against-aafk";
import { joinNorwegian } from "./match-asks";

/**
 * Setningen øverst i «Mot AaFK» på spillersiden.
 *
 * «Vebjørn Hoff har spilt 8 kamper mot AaFK: 3 for Odd (2020–2022), 1 for
 * Rosenborg (2022) og 4 for Lillestrøm (2023–2025).» Perfektum, fordi den er
 * sann både for en som har lagt opp og en som fortsatt spiller.
 */
export function againstSentence(name: string, data: AgainstAafk): string {
  const n = data.matches.length;
  const years = (from: number, to: number) => (from === to ? `${from}` : `${from}–${to}`);
  const clubs = data.clubs.map((c) => `${c.matches} for ${c.clubName} (${years(c.from, c.to)})`);
  const goals = data.goals > 0 ? ` og scoret ${data.goals} mål` : "";
  if (data.clubs.length === 1) {
    const c = data.clubs[0]!;
    return `${name} har spilt ${n} ${n === 1 ? "kamp" : "kamper"} mot AaFK for ${c.clubName} (${years(c.from, c.to)})${goals}.`;
  }
  return `${name} har spilt ${n} kamper mot AaFK${goals}: ${joinNorwegian(clubs)}.`;
}
