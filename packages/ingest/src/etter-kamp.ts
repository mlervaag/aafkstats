import type { Match } from "@aafkstats/schema";
import type { Archive } from "@aafkstats/schema/load";
import type { ReconcilePlan } from "./reconcile.js";

/**
 * Hva som skal oppdateres etter at AaFK har spilt, som en ren funksjon.
 *
 * Skilt fra kommandoen fordi utvelgelsen er det som kan bli feil, og det er den
 * som må kunne prøves uten å røre nettet eller arkivet på disk.
 */

const OSLO = "Europe/Oslo";

/** Kamper arkivet tror står på terminlista — eller vet er utsatt — men som datoen har gått fra. */
export interface Due {
  matchId: string;
  date: string;
  season: number;
  competitionId: string;
  competitionName: string;
  opponent: string;
  /**
   * Kildens egen ID for kampen, når arkivet har den.
   *
   * Den er det eneste som holder når kampen flyttes: datoen i arkivet er da
   * ikke lenger kildens dato, og et oppslag på dato finner ingenting.
   */
  externalId?: string;
}

/**
 * Har kampen fortsatt ikke fått et utfall?
 *
 * En utsatt kamp er like åpen som en terminfestet. Kilden melder den som utsatt
 * den dagen den skulle vært spilt, og arkivet fører det. Regnes den da som
 * ferdig behandlet, er det ingen som spør etter den igjen: den faller ut av
 * etterslepet, og er den sesongens siste, slutter tabellen også å oppdatere
 * seg. Kampen blir spilt en vanlig tirsdag tre uker senere, og arkivet får
 * aldri vite det.
 */
function isOpen(match: Pick<Match, "status">): boolean {
  return match.status === "scheduled" || match.status === "postponed";
}

export function todayInOslo(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: OSLO, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

/**
 * Kampene som kan være spilt uten at arkivet vet det.
 *
 * Datoen sammenlignes i Oslo, ikke i UTC. Serveren står i UTC, og en kamp spilt
 * søndag kveld norsk tid er fortsatt «i morgen» etter serverens klokke i noen
 * timer. Uten dette ville rutinen kjørt uten å finne kampen den ble kjørt for.
 *
 * Dagens kamper er med, ikke bare gårsdagens. Rutinen kjøres om kvelden etter
 * kampen, og et strengt «før i dag» ville gjort nettopp den kjøringen tom.
 * At kampen kanskje ikke er ferdig ennå er ikke datoens jobb å avgjøre — det
 * spør vi kilden om, og den svarer sikrere enn en klokkeslettsammenligning mot
 * et avspark som kan være utsatt.
 */
export function matchesDue(archive: Archive, today: string, providerId = "fotmob"): Due[] {
  const AAFK = "aalesunds-fk";
  return archive.matches
    .filter((match) => isOpen(match) && match.date <= today)
    .map((match) => {
      const opponentId = match.home.clubId === AAFK ? match.away.clubId : match.home.clubId;
      const club = archive.clubs.find((entry) => entry.id === opponentId);
      const competition = archive.competitions.find((entry) => entry.id === match.competition.id);
      const externalId = match.aliases[providerId];
      return {
        matchId: match.id,
        date: match.date,
        season: match.competition.season,
        competitionId: match.competition.id,
        competitionName: competition?.name ?? match.competition.id,
        opponent: club?.name ?? opponentId,
        externalId: externalId === undefined ? undefined : String(externalId),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Så mye en kildekamp må ha for å kunne knyttes til en kamp arkivet venter på. */
export interface SourceKey {
  externalId: string;
  date: string;
}

/**
 * Kildekampen som svarer til en kamp arkivet venter på.
 *
 * ## Feilen dette retter
 *
 * Her sto en sammenligning på dato alene. Viking–AaFK sto på terminlista til
 * 29. august 2026 og ble spilt den 30., og rutinen kjørt kvelden etter kampen
 * meldte «kilden har ikke sluttresultat ennå» — kilden hadde 2–1, men på en
 * annen dato enn den arkivet spurte om. En flyttet kamp er nettopp den kampen
 * rutinen finnes for, og var den ene den ikke kunne finne.
 *
 * Kildens ID er svaret: den følger kampen når datoen flyttes, og arkivet har
 * den allerede i `aliases` fra terminlista. Datoen er fortsatt et fall tilbake
 * for kamper arkivet ikke har noen ID på ennå.
 */
export function sourceForDue<T extends SourceKey>(due: Due, sources: T[]): T | undefined {
  if (due.externalId !== undefined) {
    const byId = sources.find((source) => source.externalId === due.externalId);
    if (byId) return byId;
  }
  return sources.find((source) => source.date === due.date);
}


/** Så mye rutinen må vite om en kildekamp for å avgjøre om den er ferdigspilt. */
export interface SourceResult extends SourceKey {
  status: string;
  homeScore?: number;
}

/** Hvordan kampene arkivet venter på, svarer mot kilden. */
export interface RoundSplit<T> {
  /** Ferdigspilte kamper, med kildekampen som skal skrives inn. */
  played: { due: Due; source: T }[];
  /** Kamper kilden ikke har et sluttresultat for ennå. */
  notYet: Due[];
}

/**
 * Deler kampene arkivet venter på i ferdigspilte og ikke ferdigspilte, og gir
 * kildekampene som skal skrives.
 *
 * ## Feilen dette retter
 *
 * Kilden gir hele sesongen i ett svar, og hele sesongen ble sendt videre til
 * skrivingen. Hver kjøring skrev derfor om hver kamp AaFK hadde spilt i sesongen,
 * ikke bare den nye. For de gamle kampene hentet ikke rutinen kampdetaljer, så
 * observasjonene deres ble skrevet om med bare oversiktsdata. 2026-12-13 fikk
 * én ny kamp en PR med 61 filer: ny hentedato på 29 gamle kamper, observasjoner
 * som mistet tilskuertall, dommer og bane, og to kamper som mistet tilskuertall
 * som var ført inn for hånd.
 *
 * En kamp arkivet allerede har resultatet for, er ikke rutinens sak. Bare kampene
 * den ventet på, og som kilden har ferdigspilt, skal skrives.
 */
export function splitRound<T extends SourceResult>(due: Due[], sources: T[]): RoundSplit<T> {
  const played: RoundSplit<T>["played"] = [];
  const notYet: Due[] = [];
  const taken = new Set<T>();
  for (const match of due) {
    const source = sourceForDue(match, sources);
    if (source && !taken.has(source) && source.status === "played" && source.homeScore !== undefined) {
      taken.add(source);
      played.push({ due: match, source });
    } else {
      notYet.push(match);
    }
  }
  return { played, notYet };
}


/** En seriesesong som ikke er ferdigspilt, og som derfor har en tabell som endrer seg. */
export interface OngoingLeague {
  competitionId: string;
  competitionName: string;
  season: number;
  leagueId: string;
}

/**
 * Seriesesongene tabellen fortsatt kan endre seg i.
 *
 * Tabellen har ingenting med AaFKs kamper å gjøre. Den flytter seg hver gang to
 * andre lag spiller, og søndagen dette ble skrevet falt AaFK fra 14. til 15.
 * plass en time etter at vår egen kamp var ferdig og hentet. En rutine som bare
 * ser på våre kamper ville aldri oppdaget det.
 *
 * «Ikke ferdigspilt» leses av terminlista: har sesongen minst én kamp igjen som
 * ikke er spilt, kan tabellen fortsatt bevege seg. Da slutter den også av seg
 * selv når siste runde er unnagjort — uten en dato noen må vedlikeholde.
 */
export function ongoingLeagues(archive: Archive): OngoingLeague[] {
  const seasons = new Map<string, OngoingLeague>();
  for (const match of archive.matches) {
    if (!isOpen(match)) continue;
    const competition = archive.competitions.find((entry) => entry.id === match.competition.id);
    if (competition?.type !== "league") continue;
    const leagueId = competition.aliases?.fotmob;
    if (leagueId === undefined) continue;
    const key = `${competition.id}|${match.competition.season}`;
    seasons.set(key, {
      competitionId: competition.id,
      competitionName: competition.name,
      season: match.competition.season,
      leagueId: String(leagueId),
    });
  }
  return [...seasons.values()].sort((a, b) => a.season - b.season || a.competitionId.localeCompare(b.competitionId));
}


/**
 * Kampene en skriveplan gjelder.
 *
 * Rutinen spør planen, ikke disken, om hvilke kamper runden gjaldt. Da svarer
 * kontrollen av kamptroppen likt i tørrkjøring og med `--write`: en tørrkjøring
 * skal kunne vise at det kommer en ny spiller uten overgang, ikke bare si det
 * i etterkant av at filene er skrevet.
 */
export function plannedMatches(plans: ReconcilePlan[]): Match[] {
  return plans
    .flatMap((plan) => plan.files)
    .filter((file) => file.relativePath.includes("/matches/"))
    .map((file) => file.value as Match);
}
