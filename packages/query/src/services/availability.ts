import { all, open, type Db } from "@aafkstats/db";
import { collectPlayers, playerPageId, wasOnPitch } from "./player-index.js";

/**
 * Hvem som var med, kamp for kamp gjennom en sesong.
 *
 * ## Hva den viser, og hva den ikke sier
 *
 * Lagoppstillingene sier hvem som startet og hvem som satt på benken. Den som
 * ikke står der, var ikke i troppen. Det er et faktum arkivet har for nesten
 * alle kamper fra 1982, og det er grunnlaget for å si noe om skader og annet
 * fravær: hullet i troppen er der, og en kilde må forklare det.
 *
 * Hullet alene forklarer ingenting. En spiller kan være skadet, syk,
 * suspendert, vraket eller ikke hentet ennå. Derfor heter tilstanden
 * `out` («ikke i troppen») og ikke «fravær»: den sier det oppstillingen sier,
 * og ikke mer. Det eneste unntaket er en kildeført overgang. Står det i
 * personfila at spilleren ble solgt 28. august, er han ikke borte fra troppen
 * etter det, han er i en annen klubb (`away`).
 *
 * ## Tilstandene
 *
 * - `start`: i startoppstillingen.
 * - `sub`: kom inn fra benken, eller var på banen etter en hendelse.
 * - `bench`: satt på benken, og kampen har AaFK-bytter uten ham. Ikke brukt.
 * - `squad`: satt på benken, men kampen har ingen registrerte AaFK-bytter, så
 *   kilden skiller ikke mellom brukt og ubrukt (særlig 1999–2008).
 * - `out`: ikke i troppen.
 * - `away`: ikke i klubben ifølge en kildeført overgang eller et lån.
 */
export type AvailabilityState = "start" | "sub" | "bench" | "squad" | "out" | "away";

export interface AvailabilityMatch {
  matchId: string;
  date: string;
  url: string;
  opponent: string;
  isHome: boolean;
  competitionType: string | null;
  aafkScore: number | null;
  opponentScore: number | null;
}

/** Årsaken en kilde oppgir for et fravær. Samme liste som `absenceReason` i skjemaet. */
export type AbsenceReason = "injury" | "illness" | "suspension" | "international" | "other";

export interface AvailabilityPlayer {
  /** Adressen under /personer/, eller null når spilleren ikke har egen side. */
  pageId: string | null;
  personId: string | null;
  personKey: string;
  name: string;
  /** Én tilstand per kamp i `SeasonAvailability.matches`, i samme rekkefølge. */
  cells: AvailabilityState[];
  /**
   * Årsaken til at spilleren ikke var i troppen, der en kilde sier den. Én per
   * kamp, som `cells`; null der kilden ikke sier noe eller spilleren var med.
   */
  reasons: (AbsenceReason | null)[];
  /** Kampene (indekser i `matches`) der en kilde sier at spilleren ble skadet. */
  injuredIn: number[];
  /** Tellende kamper hvert kildeført fravær forklarer, etter fraværets ID. */
  missedByAbsence: Record<string, number>;
  /** Overganger og lån midt i sesongen. */
  moves: AvailabilityMove[];
  starts: number;
  played: number;
  inSquad: number;
}

export interface SeasonAvailability {
  season: number;
  /** Tellende kamper med kjent AaFK-oppstilling, eldste først. */
  matches: AvailabilityMatch[];
  /** Tellende kamper spilt, med og uten oppstilling. */
  countingMatches: number;
  players: AvailabilityPlayer[];
  /** Spillere som var på banen minst én gang i kampene over. */
  playersUsed: number;
  /** Ulike spillere i startelleveren. */
  distinctStarters: number;
  /**
   * Hvor mange av sesongens elleve mest brukte spillere som i snitt sto utenfor
   * startelleveren, regnet bare i kamper der de var i klubben. Se `rotationOf`.
   */
  rotation: number;
  /** Kamper spillere var utenfor troppen, per årsak en kilde oppgir. */
  missedBy: Record<AbsenceReason, number>;
  /** Skader i kamp som en kilde knytter til en av kampene. */
  injuriesInMatch: number;
}

/**
 * Samme konkurransetyper som teller i rekordene og på spillersidene.
 * Treningskamper er utelatt: der er en tropp et uttak, ikke en tilgjengelighet.
 */
const COUNTING_TYPES = new Set(["league", "national_cup", "european", "playoff"]);

/**
 * Når en sesong har nok oppstillinger til at stripa forteller noe.
 *
 * Samme terskel som spillerindeksen bruker for «laget kjent»: 60 %. Under det
 * ville hullene i stripa for det meste vært hull i kildene.
 */
export function availabilityKnown(entry: Pick<SeasonAvailability, "matches" | "countingMatches">): boolean {
  return entry.matches.length >= 8 && entry.matches.length >= entry.countingMatches * 0.6;
}

interface MatchRow {
  match_id: string;
  date: string;
  season: number;
  url: string;
  opponent: string;
  is_home: number;
  competition_type: string | null;
  aafk_score: number | null;
  opponent_score: number | null;
}

interface TransferRow { person_id: string; direction: "in" | "out"; date: string; kind?: string; club?: string | null }

/** En kildeført overgang eller et lån midt i sesongen, plassert i stripa. */
export interface AvailabilityMove {
  /** Kampen (indeks i `matches`) som er den første etter overgangen. */
  index: number;
  direction: "in" | "out";
  kind: string;
  club: string | null;
  date: string;
}

/**
 * Overganger med full dato som faller mellom sesongens første og siste kamp.
 * En overgang inn gjelder fra kampen samme dag, en overgang ut fra kampen
 * etter, samme regel som `atClub`. Overganger før første kamp eller etter
 * siste står ikke: der er hele sesongen på samme side av dem.
 */
export function movesInSeason(transfers: TransferRow[], dates: string[]): AvailabilityMove[] {
  const moves: AvailabilityMove[] = [];
  for (const row of transfers) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
    const index = dates.findIndex((date) => (row.direction === "in" ? date >= row.date : date > row.date));
    if (index <= 0) continue;
    moves.push({ index, direction: row.direction, kind: row.kind ?? "transfer", club: row.club ?? null, date: row.date });
  }
  return moves.sort((a, b) => a.index - b.index || a.date.localeCompare(b.date));
}

export interface AbsenceRow {
  person_id: string;
  absence_id: string;
  reason: AbsenceReason;
  from_date: string;
  until_date: string | null;
  onset_match_id: string | null;
}

/**
 * Hvilke kamper et kildeført fravær forklarer.
 *
 * Kilden sier sjelden nøyaktig når et fravær begynte og sluttet. Klubben melder
 * en operasjon uka etter, eller nevner i et kampreferat at spilleren «var ute
 * med skade». Regelen knytter derfor perioden til hullet i troppen den faller i:
 *
 * - Med `until` forklarer perioden bare kampene fra og med `from` til og med
 *   `until` der spilleren ikke var i troppen. Det er det en karantene ser ut som.
 * - Uten `until` forklarer den hullet fra `from` og fram til spilleren er
 *   tilbake i troppen.
 *   Ikke inn i et nytt år: der må en ny kilde si at fraværet fortsatt gjelder.
 * - Uten `onset` forklarer den også hullet bakover fra `from`, så langt det
 *   henger sammen. «Operert forrige uke» forklarer kampene han alt hadde mistet.
 *   Med `onset` vet vi når det begynte, og da går den ikke lenger tilbake.
 *
 * Kamper spilleren var i troppen, røres aldri: der går oppstillingen foran.
 */
export function coveredMatches(
  absence: Pick<AbsenceRow, "from_date" | "until_date" | "onset_match_id">,
  dates: string[],
  cells: AvailabilityState[],
): number[] {
  const from = absence.from_date.length === 4 ? `${absence.from_date}-01-01` : absence.from_date;
  const until = absence.until_date === null ? null : absence.until_date.length === 4 ? `${absence.until_date}-12-31` : absence.until_date;
  const start = dates.findIndex((date) => date >= from);
  if (start === -1) return [];
  const covered: number[] = [];
  if (until !== null) {
    for (let index = start; index < dates.length && dates[index]! <= until; index++) {
      if (cells[index] === "out") covered.push(index);
    }
    return covered;
  }
  // Et fravær uten slutt forklarer ikke en ny sesong: en skade i april 2025
  // sier ingenting om hvorfor spilleren manglet i mars året etter. Gjelder det
  // fortsatt, må en kilde fra den sesongen si det.
  if (dates[start]!.slice(0, 4) !== from.slice(0, 4)) return [];
  // Kampen skaden skjedde i, telles ikke som borte: der var han med.
  let index = start;
  if (absence.onset_match_id !== null && cells[index] !== "out") index++;
  for (; index < dates.length && cells[index] === "out"; index++) covered.push(index);
  if (absence.onset_match_id === null) {
    for (let back = start - 1; back >= 0 && cells[back] === "out"; back--) covered.unshift(back);
  }
  return covered;
}

/**
 * Var spilleren i klubben på datoen, etter det overgangene sier?
 *
 * Bare overganger med full dato brukes. «2026» alene sier ikke om kampen i
 * mars var før eller etter, og da er det tryggere å la hullet stå som «ikke i
 * troppen» enn å gjette.
 *
 * En overgang inn samme dag som kampen regnes som i klubben, en overgang ut
 * samme dag som fortsatt i klubben: spilleren kan ha spilt kampen før papirene
 * gikk gjennom, og det er oppstillingen som avgjør der.
 */
export function atClub(transfers: TransferRow[], date: string): boolean {
  const dated = transfers.filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.date)).sort((a, b) => a.date.localeCompare(b.date));
  let last: TransferRow | null = null;
  for (const row of dated) {
    if (row.direction === "in" ? row.date <= date : row.date < date) last = row;
  }
  if (last) return last.direction === "in";
  // Ingen overgang før kampen. Er den første etterpå en overgang inn, var
  // spilleren ikke kommet ennå. Ellers vet vi ikke, og regner ham som i klubben.
  const next = dated.find((row) => row.date > date || (row.direction === "out" && row.date === date));
  return next?.direction !== "in";
}

export function computeAvailability(db: Db): Map<number, SeasonAvailability> {
  const { players, names, derivedNames } = collectPlayers(db);
  const taken = new Set(names.keys());

  const matchRows = all<MatchRow>(
    db,
    `SELECT m.match_id, m.date, m.season, m.url, m.opponent, m.is_home, m.competition_type,
            m.aafk_score, m.opponent_score
       FROM matches m
       JOIN core_played p ON p.id = m.match_id
      ORDER BY m.date, m.match_id`,
  ).filter((row) => COUNTING_TYPES.has(row.competition_type ?? ""));

  const withLineup = new Set(all<{ match_id: string }>(db, "SELECT DISTINCT match_id FROM core_appearances").map((row) => row.match_id));
  const withSubs = new Set(all<{ match_id: string }>(
    db,
    "SELECT DISTINCT match_id FROM match_events WHERE team = 'aafk' AND event_type = 'substitution'",
  ).map((row) => row.match_id));
  const transfers = new Map<string, TransferRow[]>();
  for (const row of all<TransferRow>(db, "SELECT person_id, direction, date, kind, club FROM core_transfers")) {
    transfers.set(row.person_id, [...(transfers.get(row.person_id) ?? []), row]);
  }

  const absences = new Map<string, AbsenceRow[]>();
  for (const row of all<AbsenceRow>(db, "SELECT person_id, absence_id, reason, from_date, until_date, onset_match_id FROM core_absences")) {
    absences.set(row.person_id, [...(absences.get(row.person_id) ?? []), row]);
  }

  const seasons = new Map<number, { matches: MatchRow[]; counting: number }>();
  for (const row of matchRows) {
    const entry = seasons.get(row.season) ?? { matches: [], counting: 0 };
    entry.counting++;
    if (withLineup.has(row.match_id)) entry.matches.push(row);
    seasons.set(row.season, entry);
  }

  const result = new Map<number, SeasonAvailability>();
  for (const [season, { matches, counting }] of seasons) {
    const ids = new Set(matches.map((row) => row.match_id));
    const roster: AvailabilityPlayer[] = [];
    for (const player of players.values()) {
      const mine = [...player.matches.values()].filter((match) => ids.has(match.match_id));
      // Bare de som sto i oppstillingen minst én gang. En som bare finnes i en
      // hendelse i en kamp med kjent oppstilling, er et hull i kilden og ikke
      // en spiller i troppen.
      if (!mine.some((match) => match.appearance !== null)) continue;
      const byMatch = new Map(mine.map((match) => [match.match_id, match]));
      const moves = player.personId ? transfers.get(player.personId) ?? [] : [];
      const cells = matches.map((row): AvailabilityState => {
        const match = byMatch.get(row.match_id);
        if (match && wasOnPitch(match)) return match.appearance === "start" ? "start" : "sub";
        if (match?.appearance === "bench") return withSubs.has(row.match_id) ? "bench" : "squad";
        return atClub(moves, row.date) ? "out" : "away";
      });
      const reasons: (AbsenceReason | null)[] = cells.map(() => null);
      const injuredIn: number[] = [];
      const missedByAbsence: Record<string, number> = {};
      const dates = matches.map((row) => row.date);
      for (const absence of player.personId ? absences.get(player.personId) ?? [] : []) {
        const covered = coveredMatches(absence, dates, cells);
        for (const index of covered) reasons[index] ??= absence.reason;
        if (covered.length > 0) missedByAbsence[absence.absence_id] = covered.length;
        const onset = absence.onset_match_id === null ? -1 : matches.findIndex((row) => row.match_id === absence.onset_match_id);
        if (onset !== -1 && absence.reason === "injury" && !injuredIn.includes(onset)) injuredIn.push(onset);
      }
      roster.push({
        pageId: playerPageId(player, taken),
        personId: player.personId,
        personKey: player.personKey,
        name: player.personId ? names.get(player.personId) ?? player.personKey : derivedNames.get(player.personKey) ?? player.personKey,
        cells,
        reasons,
        injuredIn,
        missedByAbsence,
        moves: movesInSeason(moves, matches.map((row) => row.date)),
        starts: cells.filter((cell) => cell === "start").length,
        played: cells.filter((cell) => cell === "start" || cell === "sub").length,
        inSquad: cells.filter((cell) => cell !== "out" && cell !== "away").length,
      });
    }
    roster.sort((a, b) => b.played - a.played || b.inSquad - a.inSquad || a.name.localeCompare(b.name, "nb"));
    result.set(season, {
      season,
      matches: matches.map((row) => ({
        matchId: row.match_id,
        date: row.date,
        url: row.url,
        opponent: row.opponent,
        isHome: row.is_home === 1,
        competitionType: row.competition_type,
        aafkScore: row.aafk_score,
        opponentScore: row.opponent_score,
      })),
      countingMatches: counting,
      players: roster,
      playersUsed: roster.filter((player) => player.played > 0).length,
      distinctStarters: roster.filter((player) => player.starts > 0).length,
      rotation: rotationOf(roster, matches.map((row) => ({ competitionType: row.competition_type }))),
      missedBy: countReasons(roster),
      injuriesInMatch: roster.reduce((total, player) => total + player.injuredIn.length, 0),
    });
  }
  return result;
}

/**
 * Hvor mye startelleveren skiftet, målt på en måte som kan sammenlignes over tid.
 *
 * De elleve spillerne med flest seriestarter er sesongens «lag». For hver
 * seriekamp telles hvor mange av dem som ikke startet, og snittet over
 * sesongen er tallet. Kamper der spilleren ikke var i klubben ennå eller ikke
 * lenger, telles ikke: et sommerkjøp manglet ikke i mars.
 *
 * Hvorfor ikke «ulike startspillere»: det tallet vokser med hver overgang, og
 * sier mer om overgangsvinduet enn om hvem som var tilgjengelig. Og hvorfor
 * ikke «utenfor troppen»: benkene har vokst fra to til ni plasser siden 1982,
 * så den samme spilleren var oftere utenfor troppen før. Startelleveren har
 * alltid vært elleve. Tallet måler likevel rotasjon, ikke bare fravær: en
 * spiller som ble benket, teller like mye som en som var skadet.
 */
export function rotationOf(
  players: Pick<AvailabilityPlayer, "cells">[],
  matches: Pick<AvailabilityMatch, "competitionType">[],
): number {
  // Bare seriekamper: i cupen roterer de fleste lag med vilje, og antallet
  // cupkamper varierer med hvor langt laget kom.
  const league = matches.flatMap((match, index) => (match.competitionType === "league" ? [index] : []));
  if (league.length === 0) return 0;
  const starts = (player: Pick<AvailabilityPlayer, "cells">) => league.filter((index) => player.cells[index] === "start").length;
  const core = [...players].sort((a, b) => starts(b) - starts(a)).slice(0, 11);
  let missing = 0;
  for (const index of league) {
    for (const player of core) {
      const cell = player.cells[index];
      if (cell !== "start" && cell !== "away") missing++;
    }
  }
  return missing / league.length;
}

function countReasons(players: AvailabilityPlayer[]): Record<AbsenceReason, number> {
  const counts: Record<AbsenceReason, number> = { injury: 0, illness: 0, suspension: 0, international: 0, other: 0 };
  for (const player of players) for (const reason of player.reasons) if (reason) counts[reason]++;
  return counts;
}

export interface RotationComparison {
  value: number;
  /** Sesonger med kjent lag og høyere tall, høyest først. */
  higher: { season: number; value: number }[];
  of: number;
  firstSeason: number;
}

/** Sesongens rotasjon mot de andre sesongene med kjent lag. Avrundet til én desimal før sammenligning. */
export function compareRotation(all: Map<number, SeasonAvailability>, season: number): RotationComparison | null {
  const known = [...all.values()].filter(availabilityKnown).sort((a, b) => a.season - b.season);
  const current = known.find((entry) => entry.season === season);
  if (!current || known.length < 5) return null;
  const round = (value: number) => Math.round(value * 10) / 10;
  const value = round(current.rotation);
  return {
    value,
    higher: known
      .filter((entry) => entry.season !== season && round(entry.rotation) > value)
      .map((entry) => ({ season: entry.season, value: round(entry.rotation) }))
      .sort((a, b) => b.value - a.value),
    of: known.length,
    firstSeason: known[0]!.season,
  };
}

let cached: Map<number, SeasonAvailability> | null = null;

/** Alle sesongene fra den publiserte arkivfila, regnet én gang per bygg. */
export function getAvailability(): Map<number, SeasonAvailability> {
  if (cached) return cached;
  const db = open();
  try {
    cached = computeAvailability(db);
    return cached;
  } finally {
    db.close();
  }
}
