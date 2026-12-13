import type { PlayerIndexEntry, PlayerRank } from "@aafkstats/query/services/player-index";
import { LINEUPS_FROM_SEASON } from "./player-career";

/**
 * Innledningen øverst på en spillerside.
 *
 * Siden startet rett på tallrekka. Den som kom fra et søk, måtte selv lese seg
 * fram til hvem spilleren var og om tallene var mye eller lite. To setninger
 * sier det: hva spilleren gjorde, og hvor det plasserer ham eller henne blant
 * alle i arkivet.
 *
 * Rangeringen er over tellende kamper (serie, NM, europacup, kvalifisering),
 * som på /rekorder og /spillere. Den nevnes bare når plassen sier noe
 * (topp 50), og «delt» når flere har samme tall.
 */
export interface IntroInput {
  name: string;
  entry: Pick<PlayerIndexEntry, "played" | "goals" | "firstSeason" | "lastSeason">;
  playedRank: PlayerRank | null;
  goalsRank: PlayerRank | null;
  /** Sesongen som pågår eller sist ble spilt. Da står setningen i presens. */
  currentSeason: number;
  position?: string | null;
}

const POSITION_WORDS: Record<string, string> = {
  keeper: "Keeperen",
  forsvar: "Forsvarsspilleren",
  midtbane: "Midtbanespilleren",
  angrep: "Angriperen",
};

/** Rangeringer over denne plassen nevnes ikke. */
export const RANK_LIMIT = 50;

/** «3.-plass for kamper», «delt 7.-plass for mål», «flest mål av alle». */
export function placeText(rank: PlayerRank, what: "kamper" | "mål"): string {
  if (rank.rank === 1 && rank.shared === 1) return `flest ${what} av alle`;
  return `${rank.shared > 1 ? "delt " : ""}${rank.rank}.-plass for ${what}`;
}

function kamper(n: number): string {
  return `${n} ${n === 1 ? "kamp" : "kamper"}`;
}

export function playerIntro({ name, entry, playedRank, goalsRank, currentSeason, position }: IntroInput): string[] {
  const { played, goals, firstSeason: first, lastSeason: last } = entry;
  if (played === 0 || first === null || last === null) return [];

  const who = position && POSITION_WORDS[position] ? `${POSITION_WORDS[position]} ${name}` : name;
  const active = last >= currentSeason;
  const goalPart = goals > 0 ? ` og scoret ${goals} mål` : "";
  let opening: string;
  if (active) {
    opening = first === last
      ? `${who} har spilt ${kamper(played)} for AaFK i ${first}${goalPart}.`
      : `${who} har spilt ${kamper(played)} for AaFK siden ${first}${goalPart}.`;
  } else {
    opening = first === last
      ? `${who} spilte ${kamper(played)} for AaFK i ${first}${goalPart}.`
      : `${who} spilte ${kamper(played)} for AaFK fra ${first} til ${last}${goalPart}.`;
  }

  const sentences = [opening];
  const showPlayed = playedRank !== null && playedRank.rank <= RANK_LIMIT;
  const showGoals = goalsRank !== null && goalsRank.rank <= RANK_LIMIT;
  let ranks: string | null = null;
  if (showPlayed && showGoals && playedRank.rank === goalsRank.rank && playedRank.shared === 1 && goalsRank.shared === 1) {
    // «2.-plass for kamper og 2.-plass for mål» sier det samme to ganger.
    ranks = playedRank.rank === 1 ? "flest kamper og flest mål av alle" : `${playedRank.rank}.-plass både for kamper og mål`;
  } else if (showPlayed || showGoals) {
    ranks = [showPlayed ? placeText(playedRank, "kamper") : null, showGoals ? placeText(goalsRank, "mål") : null]
      .filter(Boolean)
      .join(" og ");
  }
  if (ranks) sentences.push(`I serie, cup og europacup er det ${ranks} i arkivet.`);
  if (first < LINEUPS_FROM_SEASON) {
    sentences.push(`Før ${LINEUPS_FROM_SEASON} mangler de fleste lagoppstillingene, så det riktige kamptallet er trolig høyere.`);
  }
  return sentences;
}
