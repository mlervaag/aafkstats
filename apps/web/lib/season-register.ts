import { PLAYED_SQL, all, open } from "@aafkstats/db";
import { loadSeasonYears, type SeasonSummary, type SeasonYear } from "./archive";

/**
 * Registeret på /sesonger: én linje per år, nyeste først.
 *
 * Oversikten var 108 like kort, der en komplett eliteseriesesong og tre
 * løsrevne kamper fra 1946 tok like mye plass og så like viktige ut. Det en
 * leser vil vite om et år, er hvor AaFK spilte, hvor de endte, og om noe
 * skilte seg ut: opprykk, nedrykk, en cupfinale. Det er det linja svarer på.
 */

export interface RegisterLeague {
  competition: string;
  tier: number | null;
  position: number | null;
  teams: number | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Serien er hel i arkivet, eller pågår. Ellers er tallene bare kampene arkivet har. */
  counted: boolean;
  inProgress: boolean;
  /** Kamper på terminlista når ingen er spilt ennå, ellers 0. */
  upcoming: number;
  promoted: boolean;
  relegated: boolean;
}

export type NoteTone = "up" | "down" | "gold" | null;

export interface RegisterNote {
  text: string;
  tone: NoteTone;
}

export interface RegisterYear {
  year: number;
  url: string;
  league: RegisterLeague | null;
  /** For år uten serie: hva arkivet har, med ord. */
  summary: string | null;
  notes: RegisterNote[];
  /** Hull arkivet vet om, med ord. Null når året er så komplett som det kan bli. */
  caveat: string | null;
}

export interface RegisterGap {
  from: number;
  to: number;
}

export interface RegisterDecade {
  decade: number;
  /** År og hull i tiåret, nyeste først. */
  rows: ({ kind: "year"; entry: RegisterYear } | { kind: "gap"; gap: RegisterGap })[];
  summary: string;
}

export interface SeasonRegister {
  decades: RegisterDecade[];
  maxTier: number;
  years: number;
  first: number;
  last: number;
}

interface CupRow {
  season: number;
  date: string;
  competition_type: string;
  competition: string;
  stage: string | null;
  round: string | null;
  result: string | null;
  decided_on_penalties: number;
  won_on_penalties: number | null;
}

/**
 * Fra 2025 spilles NM fra august til våren etter, og kampene føres på året cupen
 * startet. 2025 har derfor to utgaver: vårcupen og cupen som startet i august.
 * Samme regel som sesongsiden (AUTUMN_CUP_FROM i season-overview.ts).
 */
const AUTUMN_CUP_FROM = 2025;

export function cupEdition(season: number, date: string): string | null {
  return season >= AUTUMN_CUP_FROM && date >= `${season}-07-01`
    ? `${season}/${String((season + 1) % 100).padStart(2, "0")}`
    : null;
}

const STAGE_NAME: Record<string, string> = {
  quarter_final: "kvartfinale",
  semi_final: "semifinale",
  final: "finale",
};

/**
 * Hvor langt AaFK kom i én NM-utgave, ut fra den siste kampen.
 *
 * Bare den siste kampen sier noe: en seier i 3. runde og et tap i 4. betyr at
 * laget røk ut i 4. Er den siste kampen vunnet uten at det var finalen, er
 * laget videre (cupen pågår), og linja sier det i stedet for å late som laget
 * røk ut der.
 */
export function cupNote(matches: CupRow[], edition: string | null): RegisterNote | null {
  const played = matches.filter((m) => m.result !== null);
  const last = played.at(-1);
  if (!last) return null;
  const won = last.result === "S" || (last.decided_on_penalties === 1 && last.won_on_penalties === 1);
  const prefix = edition ? `NM ${edition}` : "NM";
  if (last.stage === "final") {
    return won
      ? { text: edition ? `Norgesmester (${edition})` : "Norgesmester", tone: "gold" }
      : { text: `${prefix}: tapt finale`, tone: null };
  }
  const stage = last.stage && STAGE_NAME[last.stage]
    ? STAGE_NAME[last.stage]!
    : last.round && /^\d+$/.test(last.round) ? `${last.round}. runde` : null;
  // Uten runde sier «NM» bare at laget var med, og det sier kamplista bedre.
  if (!stage) return null;
  if (won) return { text: `${prefix}: videre etter ${stage}`, tone: null };
  return { text: `${prefix}: ${stage}`, tone: null };
}

function leagueOf(primary: SeasonSummary | null, extra: Map<string, ExtraRow>): RegisterLeague | null {
  if (!primary || primary.competitionType !== "league") return null;
  const row = extra.get(`${primary.season}:${primary.competitionId}`);
  const inProgress = primary.coverage === "in_progress";
  return {
    competition: primary.competition,
    tier: primary.competitionTier,
    position: primary.finalPosition,
    teams: row?.teams_in_league ?? null,
    played: primary.played,
    wins: primary.wins,
    draws: primary.draws,
    losses: primary.losses,
    goalsFor: primary.goalsFor,
    goalsAgainst: primary.goalsAgainst,
    counted: primary.coverage === "complete" || inProgress,
    inProgress,
    upcoming: primary.coverage === "not_started" ? primary.scheduled : 0,
    promoted: row?.promoted === 1,
    relegated: row?.relegated === 1,
  };
}

interface ExtraRow {
  season: number;
  competition_id: string;
  teams_in_league: number | null;
  promoted: number;
  relegated: number;
}

const matches = (n: number) => `${n} ${n === 1 ? "kamp" : "kamper"}`;

/** «4 kamper i NM, 6 treningskamper» for år uten serie. */
function summaryOf(entry: SeasonYear): string | null {
  const all = [entry.primary, ...entry.others].filter((s): s is SeasonSummary => s !== null && s.played > 0);
  const parts = all.map((s) =>
    s.competitionId === "treningskamp"
      ? `${s.played} ${s.played === 1 ? "treningskamp" : "treningskamper"}`
      : `${matches(s.played)} i ${s.competition}`,
  );
  if (entry.documentedResults > 0) {
    parts.push(`${entry.documentedResults} ${entry.documentedResults === 1 ? "resultat" : "resultater"} uten dato`);
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

function caveatOf(entry: SeasonYear, league: RegisterLeague | null): string | null {
  if (league && league.upcoming > 0) return `Ikke startet, ${matches(league.upcoming)} på terminlista`;
  if (league && !league.counted) return `${league.played} ${league.played === 1 ? "seriekamp" : "seriekamper"} i arkivet`;
  const c = entry.coverage;
  if (c?.status === "partial" && c.blocker === "cup_unfinished") return "Cupen står åpen i arkivet";
  if (c?.status === "partial" && c.blocker === "european_unfinished") return "Europacupen står åpen i arkivet";
  return null;
}

export function loadSeasonRegister(): SeasonRegister {
  const years = loadSeasonYears();
  const db = open();
  let extra: ExtraRow[];
  let cups: CupRow[];
  try {
    extra = all<ExtraRow>(
      db,
      `SELECT season, competition_id, teams_in_league,
              coalesce(promoted, 0) AS promoted, coalesce(relegated, 0) AS relegated
         FROM seasons WHERE competition_type = 'league'`,
    );
    cups = all<CupRow>(
      db,
      `SELECT season, date, competition_type, competition, stage, round, result,
              coalesce(decided_on_penalties, 0) AS decided_on_penalties, won_on_penalties
         FROM matches
        WHERE ${PLAYED_SQL} AND competition_type IN ('national_cup', 'european')
        ORDER BY date`,
    );
  } finally {
    db.close();
  }
  const extraByKey = new Map(extra.map((r) => [`${r.season}:${r.competition_id}`, r]));

  // NM per utgave, europacup per år.
  const nm = new Map<string, { season: number; edition: string | null; rows: CupRow[] }>();
  const european = new Map<number, CupRow[]>();
  for (const row of cups) {
    if (row.competition_type === "european") {
      european.set(row.season, [...(european.get(row.season) ?? []), row]);
      continue;
    }
    const edition = cupEdition(row.season, row.date);
    const key = `${row.season}:${edition ?? ""}`;
    const group = nm.get(key) ?? { season: row.season, edition, rows: [] };
    group.rows.push(row);
    nm.set(key, group);
  }

  const entries: RegisterYear[] = years.map((entry) => {
    const league = leagueOf(entry.primary, extraByKey);
    const notes: RegisterNote[] = [];
    if (league?.promoted) notes.push({ text: "Opprykk", tone: "up" });
    if (league?.relegated) notes.push({ text: league.inProgress ? "Nedrykk avgjort" : "Nedrykk", tone: "down" });
    if (league?.position === 1 && league.counted && !league.inProgress) notes.unshift({ text: "Vant serien", tone: "up" });
    for (const group of nm.values()) {
      if (group.season !== entry.year) continue;
      const note = cupNote(group.rows, group.edition);
      if (note) notes.push(note);
    }
    const euro = european.get(entry.year);
    if (euro) notes.push({ text: `Europacup: ${matches(euro.length)}`, tone: null });
    return {
      year: entry.year,
      url: entry.primary?.url ?? `/sesong/${entry.year}`,
      league,
      summary: league ? null : summaryOf(entry),
      notes,
      caveat: caveatOf(entry, league),
    };
  });

  const maxTier = Math.max(1, ...entries.map((e) => (e.league?.position && e.league.teams ? e.league.tier ?? 0 : 0)));
  return {
    decades: groupByDecade(entries),
    maxTier,
    years: entries.length,
    first: entries.at(-1)?.year ?? 0,
    last: entries[0]?.year ?? 0,
  };
}

/** Tiårene, nyeste først, med hull der arkivet ikke har noe fra et år. */
export function groupByDecade(entries: RegisterYear[]): RegisterDecade[] {
  const groups = new Map<number, RegisterYear[]>();
  for (const entry of entries) {
    const decade = Math.floor(entry.year / 10) * 10;
    groups.set(decade, [...(groups.get(decade) ?? []), entry]);
  }
  const first = entries.at(-1)?.year ?? 0;
  const last = entries[0]?.year ?? 0;
  return [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([decade, list]) => {
      const sorted = [...list].sort((a, b) => b.year - a.year);
      const rows: RegisterDecade["rows"] = [];
      const top = Math.min(decade + 9, last);
      const bottom = Math.max(decade, first);
      let expected = top;
      for (const entry of sorted) {
        if (entry.year < expected) rows.push({ kind: "gap", gap: { from: entry.year + 1, to: expected } });
        rows.push({ kind: "year", entry });
        expected = entry.year - 1;
      }
      if (expected >= bottom) rows.push({ kind: "gap", gap: { from: bottom, to: expected } });
      return { decade, rows, summary: decadeSummary(sorted) };
    });
}

/** «10 seriesesonger · 2 opprykk · 1 nedrykk · norgesmester» */
export function decadeSummary(entries: RegisterYear[]): string {
  const leagues = entries.filter((e) => e.league?.counted).length;
  const up = entries.filter((e) => e.league?.promoted).length;
  const down = entries.filter((e) => e.league?.relegated).length;
  const gold = entries.filter((e) => e.notes.some((n) => n.tone === "gold")).length;
  const parts: string[] = [];
  parts.push(leagues === 0 ? "ingen hel seriesesong" : `${leagues} ${leagues === 1 ? "seriesesong" : "seriesesonger"}`);
  if (up > 0) parts.push(`${up} opprykk`);
  if (down > 0) parts.push(`${down} nedrykk`);
  if (gold > 0) parts.push(gold === 1 ? "cupgull" : `${gold} cupgull`);
  return parts.join(" · ");
}
