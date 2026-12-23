import { PLAYED_SQL, all, open, type Db } from "@aafkstats/db";
import { cache } from "react";
import { formatDate } from "@/lib/date";

/**
 * Klubbens historie, satt sammen av arkivets egne opplysninger.
 *
 * ## Hvorfor siden ikke har en fritekst om historien
 *
 * Arkivet hadde ingen side som fortalte hvordan klubben kom dit den er. Det
 * enkleste ville vært å skrive en lang tekst. Men en fritekst kan ikke
 * kontrolleres mot resten av arkivet, og den blir stående når dataene rettes.
 * Her kommer hvert tall, hver dato og hvert resultat fra databasen: sesongene,
 * kampene, banene og de kildeførte observasjonene. Det redaksjonelle er bare
 * *utvalget* (hvilke hendelser som er milepæler, og hvor kapitlene deles), og
 * det står samlet i `ERAS` og `MILESTONES` nedenfor.
 *
 * En milepæl som peker på noe arkivet ikke har (en kamp som er slått sammen,
 * en observasjon som er fjernet) faller bort i stillhet i stedet for å vise et
 * tomt punkt. Testdatasettet har bare et utvalg, og siden skal tåle det.
 */

/** Et år på hundreårslinja. */
export interface HistoryYear {
  year: number;
  /** Seriens nivå, eller null før arkivet har en serieplassering. */
  tier: number | null;
  league: string | null;
  position: number | null;
  teams: number | null;
  promoted: boolean;
  relegated: boolean;
  inProgress: boolean;
  /** Seriekamper spilt så langt, for sesongen som pågår. */
  played: number | null;
  /** Antall spilte kamper arkivet har fra året, alle konkurranser. */
  matches: number;
  /** Hvor langt AaFK kom i NM det året, fra kvartfinalen og ut. */
  cup: "won" | "final" | "semi_final" | "quarter_final" | null;
  /**
   * Finnes det en sesongside for året? 1914 og krigsårene 1941–1944 har verken
   * kamper, tabell eller kilderesultater, og en lenke dit gir 404.
   */
  hasPage: boolean;
}

export interface HomeGround {
  id: string;
  name: string;
  from: number;
  to: number | null;
}

/** En cupfinale eller semifinale, med resultatet slik arkivet har det. */
export interface CupRun {
  matchId: string;
  date: string;
  /** «2009» eller «2025/26», samme regel som sesongsidene. */
  edition: string;
  stage: "final" | "semi_final";
  opponent: string;
  score: string;
  won: boolean;
  venue: string | null;
  attendance: number | null;
  url: string;
}

/** En gang AaFK vant serien eller avdelingen sin. */
export interface LeagueWin {
  year: number;
  tier: number;
  league: string;
  promoted: boolean;
}

export interface Milestone {
  key: string;
  /** ISO-dato, år-måned eller bare år. Styrer rekkefølgen. */
  date: string;
  /** Datoen slik den vises. */
  when: string;
  title: string;
  detail: string | null;
  href: string;
}

export interface Era {
  id: string;
  from: number;
  to: number;
  title: string;
  milestones: Milestone[];
  /** Seriesesonger arkivet har plassering for, per nivå. */
  tierSeasons: Record<number, number>;
  promotions: number[];
  relegations: number[];
  matches: number;
}

export interface Kretsmester {
  year: number;
  href: string;
}

export interface ClubHistory {
  founded: string | null;
  firstYear: number;
  lastYear: number;
  years: HistoryYear[];
  grounds: HomeGround[];
  eras: Era[];
  cupRuns: CupRun[];
  leagueWins: LeagueWin[];
  kretsmester: Kretsmester[];
  european: { seasons: number[]; matches: number; wins: number; draws: number; losses: number };
  bestTopTier: { position: number; years: number[] } | null;
  totals: { matches: number; topTierSeasons: number; seasonsWithTier: number };
}

/**
 * Kapitlene. Grensene følger skiftene i dataene, ikke runde tiår: krigen og
 * Norgesserien, nedrykket i 1963, det første opprykket til Tippeligaen i 2002
 * og nedrykket etter 2017.
 */
export const ERAS: { id: string; from: number; to: number; title: string }[] = [
  { id: "norvebana", from: 1914, to: 1945, title: "Byklubben på Nørvebana" },
  { id: "aksla", from: 1946, to: 1962, title: "Aksla, Kråmyra og jakten på 1. divisjon" },
  { id: "heisen", from: 1963, to: 2001, title: "Mellom andre og tredje nivå" },
  { id: "toppen", from: 2002, to: 2017, title: "Til toppen, og to cupgull" },
  { id: "pendelen", from: 2018, to: 9999, title: "Mellom to divisjoner" },
];

/**
 * Milepælene, som henvisninger inn i arkivet. Tittelen er redaksjonell; dato,
 * resultat, bane og tilskuertall hentes fra posten det pekes på.
 */
type MilestoneRef =
  | { kind: "match"; id: string; title: string }
  | { kind: "observation"; id: string; title?: string }
  | { kind: "venue"; venue: string; event: string; title?: string }
  | { kind: "season"; year: number; title: string; detail?: string }
  | { kind: "founded"; title: string };

export const MILESTONES: MilestoneRef[] = [
  { kind: "founded", title: "Aalesunds Fotballklub stiftes" },
  { kind: "venue", venue: "norvebana", event: "apningskamp-1915", title: "Nørvebana åpnes" },
  { kind: "match", id: "1915-06-06-aalesunds-fk-rollon", title: "Den eldste AaFK-kampen arkivet har" },
  { kind: "observation", id: "aafk-kretsmester-1917", title: "Første kretsmesterskap" },
  { kind: "match", id: "1924-09-07-gjovik-lyn-aalesunds-fk", title: "Første kvartfinale i NM" },
  { kind: "venue", venue: "aksla-stadion", event: "byggestart-1935", title: "Arbeidet med Aksla Stadion starter" },
  { kind: "match", id: "1940-09-22-skeid-aalesunds-fk", title: "Kvartfinale mot Skeid på Bislett" },

  { kind: "observation", id: "1946-dameavdelingen-stiftelse", title: "Dameavdelingen stiftes" },
  {
    kind: "season", year: 1948, title: "Norgesserien 1947–48, det øverste nivået",
    detail: "{position}. plass av {teams} i sin avdeling. Serien ble lagt om etter sesongen, og AaFK fortsatte på nivå 2.",
  },
  { kind: "venue", venue: "aksla-stadion", event: "offisiell-apning-1948", title: "Aksla Stadion åpnes" },
  { kind: "observation", id: "1950-kramyra-forste-spadestikk", title: "Første spadestikk på Kråmyra" },
  { kind: "observation", id: "1955-kramyra-forste-bruk", title: "Kråmyra tas i bruk som treningsbane" },
  { kind: "observation", id: "1961-georg-haller-dod", title: "Stifteren Georg Haller dør" },
  { kind: "match", id: "1962-11-04-aalesunds-fk-gjovik-lyn", title: "12 000 på Aksla i kvalifiseringen til 1. divisjon" },

  { kind: "season", year: 1963, title: "Nedrykk fra nivå 2" },
  { kind: "venue", venue: "kramyra-stadion", event: "hjemmebaneapning-1977", title: "Kråmyra blir hjemmebane" },
  { kind: "match", id: "1999-10-10-tromsdalen-aalesunds-fk", title: "Vant avdelingen, men tapte kvalifiseringen" },
  { kind: "match", id: "2000-10-07-skjetten-aalesunds-fk", title: "Opprykk etter kvalifisering mot Skjetten" },

  { kind: "match", id: "2002-09-21-valerenga-aalesunds-fk", title: "Første semifinale i NM" },
  { kind: "observation", id: "sfk-2002-aafk-forste-tippeligaopprykk", title: "Første opprykk til Tippeligaen" },
  { kind: "venue", venue: "kramyra-stadion", event: "siste-kamp-2004", title: "Siste kamp på Kråmyra" },
  { kind: "venue", venue: "color-line-stadion", event: "apningskamp-2005", title: "Color Line Stadion åpnes" },
  { kind: "match", id: "2009-11-08-aalesunds-fk-molde-fk", title: "Norgesmester etter straffer mot Molde" },
  { kind: "match", id: "2010-07-29-aalesunds-fk-motherwell", title: "Første europacupkamp" },
  { kind: "match", id: "2011-11-06-sk-brann-aalesunds-fk", title: "Norgesmester igjen, mot Brann" },
  { kind: "match", id: "2011-08-18-aalesunds-fk-az-alkmaar", title: "Seier over AZ i playoff til Europa League" },
  { kind: "season", year: 2017, title: "Nedrykk etter elleve sesonger på øverste nivå" },

  { kind: "season", year: 2019, title: "Vant 1. divisjon" },
  { kind: "match", id: "2025-12-07-bryne-aalesunds-fk", title: "Tilbake i Eliteserien via kvalifiseringen mot Bryne" },
  { kind: "match", id: "2026-04-22-sk-brann-aalesunds-fk", title: "Semifinale i NM 2025/26" },
];

/** Kretsmesterskapene for A-laget, som NFFs årbøker fører dem (Klasse A fra 1920). */
export const KRETSMESTER: { year: number; observation: string }[] = [
  { year: 1917, observation: "aafk-kretsmester-1917" },
  { year: 1920, observation: "aafk-kretsmester-1920" },
  { year: 1921, observation: "aafk-kretsmester-1921" },
  { year: 1922, observation: "aafk-kretsmester-1922" },
  { year: 1923, observation: "aafk-kretsmester-1923" },
  { year: 1924, observation: "aafk-kretsmester-1924" },
  { year: 1925, observation: "nff-arbok-1925-klubbhistorikk" },
  { year: 1927, observation: "nff-arbok-1927-klubbhistorikk" },
  { year: 1928, observation: "nff-arbok-1928-klubbhistorikk" },
  { year: 1929, observation: "nff-arbok-1929-klubbhistorikk" },
  { year: 1931, observation: "nff-arbok-1931-klubbhistorikk" },
  { year: 1932, observation: "nff-arbok-1932-klubbhistorikk" },
  { year: 1934, observation: "nff-arbok-1934-klubbhistorikk" },
  { year: 1935, observation: "nff-arbok-1935-klubbhistorikk" },
];

/** År der øverste nivå var delt i regionale avdelinger. */
const REGIONAL_TOP_TIER = new Set([1948]);

const HOME_GROUNDS = ["norvebana", "aksla-stadion", "kramyra-stadion", "color-line-stadion"];

const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

/** Dato slik kilden har den: hel dato, måned og år, eller bare året. */
export function displayDate(date: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return formatDate(date);
  const month = /^(\d{4})-(\d{2})$/.exec(date);
  if (month) return `${MONTHS[Number(month[2]) - 1]} ${month[1]}`;
  return date.slice(0, 4);
}

/** «2–2 e.o., 5–4 på straffer» sett fra AaFK. */
export function scoreLine(m: {
  aafk_score: number; opponent_score: number; after_extra_time: number | null;
  decided_on_penalties: number | null; won_on_penalties: number | null;
  pen_aafk?: number | null; pen_opp?: number | null;
}): string {
  let line = `${m.aafk_score}–${m.opponent_score}`;
  if (m.after_extra_time) line += " e.o.";
  if (m.decided_on_penalties) {
    line += m.pen_aafk != null && m.pen_opp != null
      ? `, ${m.pen_aafk}–${m.pen_opp} på straffer`
      : m.won_on_penalties ? ", vant på straffer" : ", tapte på straffer";
  }
  return line;
}

/** Cuputgaven, samme regel som sesongsidene: høstcupen fra 2025 får to årstall. */
export function cupEdition(season: number, date: string): string {
  return season >= 2025 && date >= `${season}-07-01`
    ? `${season}/${String((season + 1) % 100).padStart(2, "0")}`
    : String(season);
}

/** Hvilket kapittel et år hører til. */
export function eraOf(year: number): string | null {
  return ERAS.find((era) => year >= era.from && year <= era.to)?.id ?? null;
}

interface SeasonRow {
  season: number; competition: string; competition_tier: number | null; final_position: number | null;
  teams_in_league: number | null; promoted: number; relegated: number; coverage: string;
}

/**
 * Én serieplassering per år. 1948 har to serier: Norgesserien 1947–48, som
 * sluttet om våren og er sesongens fasit, og høstsesongen i 1. divisjon, som
 * bare har fire kamper. Den med sluttplassering vinner.
 */
function leagueByYear(rows: SeasonRow[]): Map<number, SeasonRow> {
  const out = new Map<number, SeasonRow>();
  for (const row of rows) {
    if (row.competition_tier === null || row.final_position === null) continue;
    const current = out.get(row.season);
    if (!current || row.competition_tier < current.competition_tier!) out.set(row.season, row);
  }
  return out;
}

function loadMilestones(db: Db, founded: string | null): Milestone[] {
  const out: Milestone[] = [];
  for (const ref of MILESTONES) {
    if (ref.kind === "founded") {
      if (!founded) continue;
      out.push({ key: "stiftet", date: founded, when: displayDate(founded), title: ref.title, detail: "Georg Haller er stifter og første formann.", href: "/personer/georg-haller" });
    } else if (ref.kind === "match") {
      const m = all<{
        date: string; opponent: string; is_home: number; aafk_score: number | null; opponent_score: number | null;
        after_extra_time: number | null; decided_on_penalties: number | null; won_on_penalties: number | null;
        venue: string | null; attendance: number | null; competition: string; url: string;
      }>(db, `SELECT date, opponent, is_home, aafk_score, opponent_score, after_extra_time, decided_on_penalties,
                     won_on_penalties, venue, attendance, competition, url FROM matches WHERE match_id = ?`, ref.id)[0];
      if (!m || m.aafk_score === null || m.opponent_score === null) continue;
      const pens = penalties(db, ref.id);
      const score = scoreLine({ ...m, aafk_score: m.aafk_score, opponent_score: m.opponent_score, ...pens });
      const parts = [`${m.is_home ? "AaFK–" : ""}${m.opponent}${m.is_home ? "" : "–AaFK"} ${m.is_home ? score : flip(score)}`];
      if (m.venue) parts.push(m.venue);
      if (m.attendance) parts.push(`${m.attendance.toLocaleString("nb-NO")} tilskuere`);
      out.push({
        key: `kamp-${ref.id}`, date: m.date, when: displayDate(m.date), title: ref.title,
        detail: sentence(parts.join(", ")),
        href: m.url,
      });
    } else if (ref.kind === "observation") {
      const o = all<{ date: string | null; title: string; url: string }>(
        db, "SELECT date, title, url FROM historical_observations WHERE id = ?", ref.id)[0];
      if (!o || !o.date) continue;
      out.push({ key: `obs-${ref.id}`, date: o.date, when: displayDate(o.date), title: ref.title ?? o.title, detail: ref.title ? sentence(o.title) : null, href: o.url });
    } else if (ref.kind === "venue") {
      const v = all<{ name: string; events: string | null }>(db, "SELECT name, events FROM venues WHERE id = ?", ref.venue)[0];
      const event = v ? (JSON.parse(v.events ?? "[]") as { id: string; date: string; title: string; attendance?: number; approximateAttendance?: boolean }[]).find((e) => e.id === ref.event) : undefined;
      if (!v || !event) continue;
      const crowd = event.attendance
        ? ` ${event.approximateAttendance ? "Om lag" : ""} ${event.attendance.toLocaleString("nb-NO")} tilskuere.`.replace("  ", " ")
        : "";
      out.push({ key: `bane-${ref.event}`, date: event.date, when: displayDate(event.date), title: ref.title ?? event.title, detail: `${sentence(event.title)}${crowd}`, href: `/hjemmebaner#${ref.venue}` });
    } else {
      const s = all<SeasonRow & { url: string }>(db,
        `SELECT season, competition, competition_tier, final_position, teams_in_league, coalesce(promoted, 0) AS promoted,
                coalesce(relegated, 0) AS relegated, coverage, url
           FROM seasons WHERE season = ? AND competition_type = 'league' AND final_position IS NOT NULL
          ORDER BY competition_tier LIMIT 1`, ref.year)[0];
      if (!s) continue;
      const teams = s.teams_in_league ? ` av ${s.teams_in_league}` : "";
      const detail = ref.detail
        ? ref.detail.replace("{position}", String(s.final_position)).replace("{teams}", String(s.teams_in_league ?? "?"))
        : `${s.final_position}. plass${teams} i ${s.competition}.`;
      out.push({ key: `sesong-${ref.year}`, date: String(ref.year), when: String(ref.year), title: ref.title, detail, href: s.url });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Avslutter med punktum, uten å doble et punktum som allerede står der («e.o.»). */
export function sentence(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}

/** «2–3» sett fra AaFK blir «3–2» når hjemmelaget står først. Bare selve stillingen snus. */
function flip(score: string): string {
  return score.replace(/^(\d+)–(\d+)/, (_, a: string, b: string) => `${b}–${a}`);
}

function penalties(db: Db, matchId: string): { pen_aafk: number | null; pen_opp: number | null } {
  const row = all<{ is_home: number; home: number | null; away: number | null }>(db,
    "SELECT is_home, home_pens AS home, away_pens AS away FROM core_matches WHERE id = ?", matchId)[0];
  if (!row || row.home == null || row.away == null) return { pen_aafk: null, pen_opp: null };
  return row.is_home ? { pen_aafk: row.home, pen_opp: row.away } : { pen_aafk: row.away, pen_opp: row.home };
}

export function computeClubHistory(db: Db, lastYear = new Date().getFullYear()): ClubHistory {
  const club = all<{ founded_date: string | null }>(db, "SELECT founded_date FROM core_clubs WHERE id = 'aalesunds-fk'")[0];
  const founded = club?.founded_date ?? null;
  const firstYear = founded ? Number(founded.slice(0, 4)) : 1914;

  const seasonRows = all<SeasonRow>(db,
    `SELECT season, competition, competition_tier, final_position, teams_in_league,
            coalesce(promoted, 0) AS promoted, coalesce(relegated, 0) AS relegated, coverage
       FROM seasons WHERE competition_type = 'league' AND coverage <> 'not_started' ORDER BY season`);
  const leagues = leagueByYear(seasonRows);
  const matchCounts = new Map(all<{ season: number; n: number }>(db,
    `SELECT season, count(*) AS n FROM matches WHERE ${PLAYED_SQL} GROUP BY season`).map((r) => [r.season, r.n]));
  const played = new Map(all<{ season: number; played: number }>(db,
    "SELECT season, played FROM seasons WHERE competition_type = 'league' AND coverage = 'in_progress'").map((r) => [r.season, r.played]));
  const cupBest = new Map<number, HistoryYear["cup"]>();
  const RANK = { won: 4, final: 3, semi_final: 2, quarter_final: 1 } as const;
  for (const r of all<{ season: number; stage: string; won: number }>(db,
    `SELECT season, stage, (result = 'S' OR won_on_penalties = 1) AS won FROM matches
      WHERE competition_id = 'nm' AND stage IN ('final', 'semi_final', 'quarter_final') AND ${PLAYED_SQL}`)) {
    const stage = r.stage === "final" ? (r.won ? "won" : "final") : (r.stage as "semi_final" | "quarter_final");
    const current = cupBest.get(r.season);
    if (!current || RANK[stage] > RANK[current]) cupBest.set(r.season, stage);
  }
  const end = Math.max(lastYear, ...leagues.keys(), ...matchCounts.keys());
  // Samme utvalg som loadSeasonYears() bygger sesongsidene fra, uten sesongen
  // som bare har terminliste: den er ikke historie før det er spilt en kamp.
  const pages = new Set(all<{ season: number }>(db,
    `SELECT season FROM seasons WHERE coverage <> 'not_started'
      UNION
     SELECT season FROM source_results
      WHERE match_id IS NULL
        AND (result_group_id IS NULL OR result_group_id NOT IN (
          SELECT result_group_id FROM source_results WHERE match_id IS NOT NULL AND result_group_id IS NOT NULL))`,
  ).map((r) => r.season));

  const years: HistoryYear[] = [];
  for (let year = firstYear; year <= end; year += 1) {
    const l = leagues.get(year);
    years.push({
      year,
      tier: l?.competition_tier ?? null,
      league: l?.competition ?? null,
      position: l?.final_position ?? null,
      teams: l?.teams_in_league ?? null,
      promoted: l?.promoted === 1,
      relegated: l?.relegated === 1,
      inProgress: l?.coverage === "in_progress",
      played: played.get(year) ?? null,
      cup: cupBest.get(year) ?? null,
      matches: matchCounts.get(year) ?? 0,
      hasPage: pages.has(year),
    });
  }

  const venueRows = all<{ id: string; name: string; home_periods: string | null }>(db,
    `SELECT id, name, home_periods FROM venues WHERE id IN (${HOME_GROUNDS.map(() => "?").join(", ")})`, ...HOME_GROUNDS);
  const grounds: HomeGround[] = venueRows.flatMap((v) =>
    (JSON.parse(v.home_periods ?? "[]") as { clubId: string; from: number; to: number | null }[])
      .filter((p) => p.clubId === "aalesunds-fk")
      .map((p) => ({ id: v.id, name: v.name, from: p.from, to: p.to })))
    .sort((a, b) => a.from - b.from);

  const cupRows = all<{
    match_id: string; date: string; season: number; stage: "final" | "semi_final"; opponent: string; is_home: number;
    aafk_score: number; opponent_score: number; after_extra_time: number | null; decided_on_penalties: number | null;
    won_on_penalties: number | null; result: string; venue: string | null; attendance: number | null; url: string;
  }>(db, `SELECT match_id, date, season, stage, opponent, is_home, aafk_score, opponent_score, after_extra_time,
                 decided_on_penalties, won_on_penalties, result, venue, attendance, url
            FROM matches WHERE competition_id = 'nm' AND stage IN ('final', 'semi_final') AND ${PLAYED_SQL}
              AND aafk_score IS NOT NULL ORDER BY date`);
  const cupRuns: CupRun[] = cupRows.map((m) => ({
    matchId: m.match_id,
    date: m.date,
    edition: cupEdition(m.season, m.date),
    stage: m.stage,
    opponent: m.opponent,
    score: scoreLine({ ...m, ...penalties(db, m.match_id) }),
    won: m.result === "S" || m.won_on_penalties === 1,
    venue: m.venue,
    attendance: m.attendance,
    url: m.url,
  }));

  const leagueWins: LeagueWin[] = [...leagues.values()]
    .filter((l) => l.final_position === 1 && l.coverage !== "in_progress")
    .map((l) => ({ year: l.season, tier: l.competition_tier!, league: l.competition, promoted: l.promoted === 1 }));

  const observationIds = new Set(all<{ id: string }>(db, "SELECT id FROM historical_observations").map((r) => r.id));
  const observationUrl = new Map(all<{ id: string; url: string }>(db, "SELECT id, url FROM historical_observations").map((r) => [r.id, r.url]));
  const kretsmester = KRETSMESTER.filter((k) => observationIds.has(k.observation))
    .map((k) => ({ year: k.year, href: observationUrl.get(k.observation)! }));

  const eu = all<{ season: number; result: string }>(db,
    `SELECT season, result FROM matches WHERE competition_type = 'european' AND ${PLAYED_SQL} AND result IS NOT NULL`);
  const european = {
    seasons: [...new Set(eu.map((r) => r.season))].sort(),
    matches: eu.length,
    wins: eu.filter((r) => r.result === "S").length,
    draws: eu.filter((r) => r.result === "U").length,
    losses: eu.filter((r) => r.result === "T").length,
  };

  // Norgesserien 1947–48 var delt i avdelinger på seks–åtte lag. En 2. plass der
  // er ikke sammenlignbar med en plassering i én landsdekkende serie.
  const top = years.filter((y) => y.tier === 1 && y.position !== null && !y.inProgress && !REGIONAL_TOP_TIER.has(y.year));
  const best = top.length ? Math.min(...top.map((y) => y.position!)) : null;

  const milestones = loadMilestones(db, founded);
  const eras: Era[] = ERAS.map((e) => {
    const to = Math.min(e.to, end);
    const span = years.filter((y) => y.year >= e.from && y.year <= to);
    const tierSeasons: Record<number, number> = {};
    for (const y of span) if (y.tier !== null) tierSeasons[y.tier] = (tierSeasons[y.tier] ?? 0) + 1;
    return {
      ...e,
      to,
      milestones: milestones.filter((m) => eraOf(Number(m.date.slice(0, 4))) === e.id),
      tierSeasons,
      promotions: span.filter((y) => y.promoted).map((y) => y.year),
      relegations: span.filter((y) => y.relegated).map((y) => y.year),
      matches: span.reduce((sum, y) => sum + y.matches, 0),
    };
  });

  return {
    founded,
    firstYear,
    lastYear: end,
    years,
    grounds,
    eras,
    cupRuns,
    leagueWins,
    kretsmester,
    european,
    bestTopTier: best === null ? null : { position: best, years: top.filter((y) => y.position === best).map((y) => y.year) },
    totals: {
      matches: years.reduce((sum, y) => sum + y.matches, 0),
      topTierSeasons: years.filter((y) => y.tier === 1).length,
      seasonsWithTier: years.filter((y) => y.tier !== null).length,
    },
  };
}

export const getClubHistory = cache((): ClubHistory => {
  const db = open();
  try { return computeClubHistory(db); } finally { db.close(); }
});
