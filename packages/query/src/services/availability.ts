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

export interface AvailabilityPlayer {
  /** Adressen under /personer/, eller null når spilleren ikke har egen side. */
  pageId: string | null;
  personId: string | null;
  personKey: string;
  name: string;
  /** Én tilstand per kamp i `SeasonAvailability.matches`, i samme rekkefølge. */
  cells: AvailabilityState[];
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

interface TransferRow { person_id: string; direction: "in" | "out"; date: string }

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
  for (const row of all<TransferRow>(db, "SELECT person_id, direction, date FROM core_transfers")) {
    transfers.set(row.person_id, [...(transfers.get(row.person_id) ?? []), row]);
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
      roster.push({
        pageId: playerPageId(player, taken),
        personId: player.personId,
        personKey: player.personKey,
        name: player.personId ? names.get(player.personId) ?? player.personKey : derivedNames.get(player.personKey) ?? player.personKey,
        cells,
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
    });
  }
  return result;
}

export interface StarterComparison {
  /** Ulike startspillere denne sesongen. */
  value: number;
  /** Sesonger med kjent lag som brukte like mange eller flere, utenom denne. */
  atLeast: number[];
  /** Sesonger med kjent lag som sammenlignes, denne medregnet. */
  of: number;
  /** Første sesong med kjent lag. */
  firstSeason: number;
  /** Den siste sesongen før denne med like mange eller flere, eller null. */
  since: number | null;
}

/**
 * Hvordan sesongens tall på ulike startspillere står seg mot de andre.
 *
 * Tallet avhenger av hvor mange kamper som ble spilt, og serien har hatt 18 til
 * 34 kamper. Sammenligningen er likevel nyttig: det er dette leserne spør om
 * i et år der «alle var skadet», og antallet kamper står ved siden av.
 */
export function compareStarters(all: Map<number, SeasonAvailability>, season: number): StarterComparison | null {
  const known = [...all.values()].filter(availabilityKnown).sort((a, b) => a.season - b.season);
  const current = known.find((entry) => entry.season === season);
  if (!current || known.length < 5) return null;
  const others = known.filter((entry) => entry.season !== season && entry.distinctStarters >= current.distinctStarters);
  const before = others.filter((entry) => entry.season < season);
  return {
    value: current.distinctStarters,
    atLeast: others.map((entry) => entry.season),
    of: known.length,
    firstSeason: known[0]!.season,
    since: before.at(-1)?.season ?? null,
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
