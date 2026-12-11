import type { GoalPartners, Teammates } from "@aafkstats/query/services/partners";

/** Hvor mange makkere som vises i hver liste. Resten er lange haler av én kamp. */
export const PARTNER_LIMIT = 8;
/** Under så mange kamper med kjent oppstilling sier makkerlista mer om hullene i arkivet enn om spilleren. */
export const MIN_LINEUP_MATCHES = 10;

/**
 * Plukker ut det som er verdt å vise. Ett felles mål eller én felles kamp er
 * tilfeldigheter, ikke et makkerpar, så de faller bort.
 */
export function partnerLists(teammates: Teammates, goalPartners: GoalPartners) {
  return {
    mates: teammates.matchesWithLineup >= MIN_LINEUP_MATCHES
      ? teammates.teammates.filter((mate) => mate.matches >= 2).slice(0, PARTNER_LIMIT)
      : [],
    partners: goalPartners.partners
      .filter((partner) => partner.assistsTo + partner.assistsFrom >= 2)
      .slice(0, PARTNER_LIMIT),
  };
}
