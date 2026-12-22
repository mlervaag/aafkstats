/** Hendelsene som gir mål. Et selvmål står på laget som fikk målet. */
const GOALS = new Set(["goal", "penalty_goal", "own_goal"]);

export interface ScoringEvent {
  type: string;
  team: "home" | "away";
  minute?: number;
}

/**
 * Stillingen etter hvert mål, i samme rekkefølge som hendelsene. Null for alt annet.
 *
 * Bare når hvert mål i kampen er registrert med minutt. Mangler ett, ville
 * stillingen vært feil fra det målet av, og uten minutt vet vi ikke rekkefølgen.
 */
export function runningScores(events: readonly ScoringEvent[], homeGoals: number | null, awayGoals: number | null): (string | null)[] {
  const goals = events.filter((event) => GOALS.has(event.type));
  const known = goals.every((event) => event.minute !== undefined)
    && goals.filter((event) => event.team === "home").length === homeGoals
    && goals.filter((event) => event.team === "away").length === awayGoals;
  let home = 0;
  let away = 0;
  return events.map((event) => {
    if (!known || !GOALS.has(event.type)) return null;
    if (event.team === "home") home += 1;
    else away += 1;
    return `${home}–${away}`;
  });
}

export const isGoal = (event: Pick<ScoringEvent, "type">): boolean => GOALS.has(event.type);
