import type { Archive, LoadIssue } from "./load.js";

/**
 * Opprykk og nedrykk må stemme med divisjonen året etter.
 *
 * `promoted` og `relegated` på sesongfila ble ført for hånd, og i 12 sesonger
 * manglet de selv om AaFK spilte på et annet nivå året etter. Sesongsida, «Spør
 * arkivet» og datasettet viste da at ingenting skjedde i 2003, 2017 og 2025.
 * Nivået året etter er derimot kjent fra kampene selv, så her kontrolleres det
 * ene mot det andre.
 *
 * Nivået for et år er nivået til serien sesongfila peker på. Peker den på noe
 * annet enn en serie (eldre filer peker på cupen), brukes den høyeste serien AaFK
 * spilte seriekamper i det året.
 */
export function checkDivisionMoves(archive: Pick<Archive, "seasons" | "matches" | "competitions">): LoadIssue[] {
  const issues: LoadIssue[] = [];
  const leagueTier = new Map<string, number>();
  for (const c of archive.competitions) {
    if (c.type === "league" && typeof c.tier === "number") leagueTier.set(c.id, c.tier);
  }

  const playedTier = new Map<number, number>();
  for (const m of archive.matches) {
    if (m.status !== "played" || m.competition.stage !== "regular_season") continue;
    const tier = leagueTier.get(m.competition.id);
    if (tier === undefined) continue;
    const year = m.competition.season;
    playedTier.set(year, Math.min(playedTier.get(year) ?? tier, tier));
  }

  const byYear = new Map(archive.seasons.map((s) => [s.year, s]));
  const tierOf = (year: number): number | undefined => {
    const declared = byYear.get(year);
    const declaredTier = declared ? leagueTier.get(declared.competitionId) : undefined;
    return declaredTier ?? playedTier.get(year);
  };

  for (const s of archive.seasons) {
    const tier = tierOf(s.year);
    const next = tierOf(s.year + 1);
    if (tier === undefined || next === undefined) continue;
    const promoted = next < tier;
    const relegated = next > tier;
    if (promoted !== s.promoted) {
      issues.push({
        file: s.file,
        path: "promoted",
        message: promoted
          ? `AaFK spilte på nivå ${next} i ${s.year + 1} og nivå ${tier} i ${s.year}, men sesongen er ikke merket med opprykk`
          : `sesongen er merket med opprykk, men AaFK spilte ikke høyere i ${s.year + 1}`,
      });
    }
    if (relegated !== s.relegated) {
      issues.push({
        file: s.file,
        path: "relegated",
        message: relegated
          ? `AaFK spilte på nivå ${next} i ${s.year + 1} og nivå ${tier} i ${s.year}, men sesongen er ikke merket med nedrykk`
          : `sesongen er merket med nedrykk, men AaFK spilte ikke lavere i ${s.year + 1}`,
      });
    }
  }
  return issues;
}
