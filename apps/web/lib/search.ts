import { statSync } from "node:fs";
import { all, archivePath, open, type Db } from "@aafkstats/db";
import { daySlug } from "./day-path.js";
import { loadStories } from "./stories.js";

/**
 * Direktesøket: ett søk og én liste, uten språkmodell.
 *
 * Alt som har en egen side ligger i det samme registeret: sesonger, motstandere,
 * personer, hjemmebaner, historier, kamper, observasjoner og kilder. Hvert treff
 * får en trapp etter hvor godt navnet passer, og lista sorteres etter den. Søker
 * noen på «Molde», er det siden om Molde de leter etter, og ikke den nyeste av
 * over hundre kamper.
 *
 * Registeret bygges én gang per arkivfil og holdes i minnet. Det er noen tusen
 * rader, og da er sammenligning i JavaScript både raskere og mer tolerant enn
 * LIKE-spørringer: «aaroy» finner Aarøy, og «ytterlnd» finner Ytterland.
 */

export type SearchKind =
  | "season" | "opponent" | "person" | "venue" | "story" | "day" | "page"
  | "match" | "observation" | "source";

/**
 * Kampfeltene trefflista viser.
 *
 * Status og avgjørelsesmåte er med fordi lista ellers taper nettopp det arkivet er
 * nøye på: en kamp som ikke er spilt så lik ut som en kamp uten kjent resultat, og
 * «3–3» i cupen sto uten at det var straffene som avgjorde.
 */
export interface SearchMatch {
  matchId: string;
  date: string;
  kickoff: string | null;
  competition: string;
  status: string;
  isHome: boolean;
  opponent: string;
  aafkScore: number | null;
  opponentScore: number | null;
  result: "S" | "U" | "T" | null;
  afterExtraTime: boolean;
  decidedOnPenalties: boolean;
  wonOnPenalties: boolean | null;
}

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  description: string;
  /** År eller periode, når treffet har det. */
  period: string | null;
  /** Dato for en observasjon. Kan være bare et år eller en måned. */
  date: string | null;
  url: string;
  match: SearchMatch | null;
}

export interface SearchResults {
  results: SearchHit[];
  /** Antall treff før lista ble kuttet. */
  total: number;
  /** Sant når ingenting traff ordrett og lista er det som likner mest. */
  approximate: boolean;
}

export interface ParsedSearch {
  years: number[];
  terms: string[];
  /** Måned og eventuelt dag. Året ligger i `years`. */
  day: { month: number; day: number | null } | null;
}

/** Tak på hvor mange ledd ett søk får bli. Endepunktet er åpent, og et ekte søk er noen få ord. */
const MAX_TERMS = 6;
const MAX_YEARS = 6;
const MAX_RESULTS = 60;
/** En motstander kan ha over hundre kamper. Siden om motstanderen har alle. */
const MAX_MATCHES = 40;

const MONTHS = [
  "januar", "februar", "mars", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "desember",
];

/** Bindeord og artsord som ikke skiller ett treff fra et annet. */
const FILLER = new Set([
  "sesong", "sesongen", "kamp", "kampen", "kamper", "kampene", "mot", "vs", "vs.", "v", "i", "på", "og", "fra", "til", "den", "året", "år",
  "-", "–", "—",
]);

/** Ord som peker på AaFK selv: «aafk – molde». */
const SELF_REFERENCES = new Set(["aafk", "aalesund", "aalesunds", "ålesund", "ålesunds", "aalesunds-fk"]);

const isYear = (year: number) => year >= 1914 && year <= 2100;

/**
 * Leser år og dato ut av søket. Resten er ord som skal treffe et navn eller en tekst.
 *
 * Datoen kan skrives som «8. november 2009», «november 2009», «8.11.2009» eller
 * «2009-11-08». Sesonger over to år har sluttåret som nummer i arkivet, så
 * «1948/49» er 1949-sesongen.
 */
export function parseSearchQuery(query: string): ParsedSearch {
  const years: number[] = [];
  const terms: string[] = [];
  let day: ParsedSearch["day"] = null;
  const setDay = (month: number, date: number | null) => {
    if (month >= 1 && month <= 12 && (date === null || (date >= 1 && date <= 31))) {
      day = { month, day: date };
      return true;
    }
    return false;
  };

  const tokens = query.trim().toLocaleLowerCase("nb").split(/[\s,?!«»"]+/).filter(Boolean);
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;

    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(token);
    if (iso && isYear(Number(iso[1])) && setDay(Number(iso[2]), Number(iso[3]))) {
      years.push(Number(iso[1]));
      continue;
    }
    const numeric = /^(\d{1,2})[./](\d{1,2})[./]?(\d{4})?$/.exec(token);
    if (numeric && setDay(Number(numeric[2]), Number(numeric[1]))) {
      if (numeric[3] && isYear(Number(numeric[3]))) years.push(Number(numeric[3]));
      continue;
    }
    const month = MONTHS.indexOf(token);
    if (month >= 0) {
      const before = /^(\d{1,2})\.?$/.exec(terms.at(-1) ?? "");
      if (setDay(month + 1, before ? Number(before[1]) : null) && before) terms.pop();
      continue;
    }
    const split = /^(\d{4})[-/–](\d{2}|\d{4})(?:-?sesongen)?$/.exec(token);
    if (split && isYear(Number(split[1]))) {
      years.push(Number(split[1]) + 1);
      continue;
    }
    const year = /^(\d{4})(?:-?sesongen)?$/.exec(token);
    if (year && isYear(Number(year[1]))) {
      years.push(Number(year[1]));
      continue;
    }
    terms.push(token);
  }
  return { years: [...new Set(years)].slice(0, MAX_YEARS), terms: meaningful(terms).slice(0, MAX_TERMS), day };
}

/** Fjerner fyllord, men bare når noe annet står igjen å søke på. */
function meaningful(terms: string[]): string[] {
  const kept = terms.filter((term) => !FILLER.has(term));
  return kept.length > 0 ? kept : terms.filter((term) => !/^[-–—]$/.test(term));
}

/**
 * Leddene som skal treffe motstanderen.
 *
 * Hver kamp er AaFK mot noen, og ingen motstander heter «Aalesund». Søkte man
 * «aalesund molde», måtte begge ordene treffe motstanderen, og svaret ble null
 * kamper. Selvreferansene fjernes derfor, men bare når noe annet står igjen, så
 * et søk på «aalesund» alene fortsatt finner Aalesund 2. «FK» rett etter
 * klubbnavnet hører til det samme.
 */
export function opponentTerms(parsed: ParsedSearch): string[] {
  const kept: string[] = [];
  let previousWasSelf = false;
  for (const term of parsed.terms) {
    const isSelf: boolean = SELF_REFERENCES.has(term) || (previousWasSelf && term === "fk");
    if (!isSelf) kept.push(term);
    previousWasSelf = isSelf;
  }
  return kept.length > 0 || parsed.years.length > 0 || parsed.day !== null ? kept : parsed.terms;
}

/**
 * Samme form for «Aarøy», «Årøy», «aaroy» og «Aaroey».
 *
 * Mange skriver uten æ, ø og å, og klubber og spillere er stavet på flere måter i
 * kildene. Begge sider av sammenligningen går gjennom denne, så det gjør ikke noe
 * at resultatet ikke er et ord.
 */
export function fold(value: string): string {
  return value
    .toLocaleLowerCase("nb")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/a[ae]/g, "a")
    .replace(/oe/g, "o");
}

const words = (folded: string) => folded.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

interface Entry {
  hit: SearchHit;
  names: { full: string; words: string[] }[];
  /** Alt annet treffet kan kjennes igjen på: verv, turnering, omtale. */
  text: string;
  /**
   * Teksten som gjelder i årene det søkes på. «Formann 1961» skal gi den som var
   * formann da, og ikke en som var spiller i 1961 og formann i 1980.
   */
  textIn?: (years: readonly number[]) => string;
  years: ReadonlySet<number>;
  /** «ÅÅÅÅ-MM-DD» for kamper og observasjoner med dato. */
  date: string | null;
  /** Hva som skiller to like gode treff: kamper spilt, eller datoen. Høyest først. */
  weight: number;
  /** Beskrivelsen når søket peker på ett av flere verv. */
  describe?: (terms: string[], years: number[]) => Pick<SearchHit, "description" | "period">;
}

/** Hvor godt et treff passer. Lavest først. */
const EXACT = 0, WORDS = 1, STARTS = 2, INSIDE = 3, TEXT = 4, DEEP = 5;

/** Rekkefølgen mellom like gode treff. */
const KIND_ORDER: Record<SearchKind, number> = {
  season: 0, day: 1, page: 2, opponent: 3, person: 4, venue: 5, story: 6, match: 7, observation: 8, source: 9,
};

export function searchArchive(query: string, limit = MAX_RESULTS): SearchResults {
  const parsed = parseSearchQuery(query);
  const empty: SearchResults = { results: [], total: 0, approximate: false };
  if (parsed.years.length === 0 && parsed.terms.length === 0 && parsed.day === null) return empty;

  const entries = index();
  const ranked: { entry: Entry; rank: number }[] = [];
  const ownTerms = parsed.terms.map(fold);
  const againstTerms = opponentTerms(parsed).map(fold);
  for (const entry of entries) {
    const terms = entry.hit.kind === "match" || entry.hit.kind === "opponent" ? againstTerms : ownTerms;
    const rank = rankEntry(entry, terms, parsed);
    if (rank !== null) ranked.push({ entry, rank });
  }
  if (parsed.day?.day && parsed.terms.length === 0) {
    // Med årstall er det kampen den dagen som er svaret, og «gjennom årene» et tillegg.
    ranked.push({ entry: dayEntry(parsed.day.month, parsed.day.day), rank: parsed.years.length > 0 ? DEEP : EXACT });
  }

  // Med år eller dato i tillegg til et navn er det kampen folk vil ha, og ikke
  // siden om motstanderen.
  const wantsMatch = parsed.terms.length > 0 && (parsed.years.length > 0 || parsed.day !== null);
  const order = (kind: SearchKind) => (wantsMatch && kind === "match" ? -1 : KIND_ORDER[kind]);
  if (ranked.length > 0) {
    ranked.sort((a, b) =>
      a.rank - b.rank ||
      order(a.entry.hit.kind) - order(b.entry.hit.kind) ||
      b.entry.weight - a.entry.weight ||
      a.entry.hit.title.localeCompare(b.entry.hit.title, "nb"));
    return finish(ranked.map(({ entry }) => entry), parsed, limit, false);
  }
  return finish(similar(entries, parsed), parsed, limit, true);
}

function finish(found: Entry[], parsed: ParsedSearch, limit: number, approximate: boolean): SearchResults {
  let matches = 0;
  const shown = found.filter((entry) => entry.hit.kind !== "match" || (matches += 1) <= MAX_MATCHES)
    .slice(0, Math.min(Math.max(limit, 1), MAX_RESULTS));
  return {
    results: shown.map((entry) => entry.describe
      ? { ...entry.hit, ...entry.describe(parsed.terms.map(fold), parsed.years) }
      : entry.hit),
    total: found.length,
    approximate: approximate && found.length > 0,
  };
}

/** Trappa treffet står på, eller null når det ikke passer. */
function rankEntry(entry: Entry, terms: string[], parsed: ParsedSearch): number | null {
  if (parsed.day !== null) {
    if (entry.date === null) return null;
    const { month, day } = parsed.day;
    const expected = `-${String(month).padStart(2, "0")}${day === null ? "" : `-${String(day).padStart(2, "0")}`}`;
    if (!entry.date.slice(4).startsWith(expected)) return null;
    // Med dato er året kalenderåret. Sesongen kan ha et annet nummer.
    if (parsed.years.length > 0 && !parsed.years.includes(Number(entry.date.slice(0, 4)))) return null;
  } else if (parsed.years.length > 0 && !parsed.years.some((year) => entry.years.has(year))) {
    return null;
  }

  if (terms.length === 0) {
    if (entry.hit.kind === "season") return parsed.day === null ? EXACT : null;
    // Et årstall alene skal gi sesongen og det som skjedde da, ikke hver spiller og
    // motstander som var innom. De finnes på sesongsiden.
    if (parsed.day === null && (entry.hit.kind === "opponent" || entry.hit.kind === "person")) return null;
    return TEXT;
  }

  let best: number | null = null;
  const joined = terms.join(" ");
  for (const name of entry.names) {
    const rank =
      name.full === joined ? EXACT
        : terms.every((term) => name.words.includes(term)) ? WORDS
          : terms.every((term) => name.words.some((word) => word.startsWith(term))) ? STARTS
            : terms.every((term) => name.full.includes(term)) ? INSIDE
              : null;
    if (rank !== null && (best === null || rank < best)) best = rank;
  }
  if (best !== null) return best;
  const text = entry.textIn && parsed.years.length > 0 ? entry.textIn(parsed.years) : entry.text;
  const everything = ` ${entry.names.map((name) => name.full).join(" ")} ${text}`;
  if (!terms.every((term) => everything.includes(term))) return null;
  // «Trener» er hovedtreneren før det er keepertreneren.
  return terms.every((term) => everything.includes(` ${term}`)) ? TEXT : DEEP;
}

/** Arter der navnet er det folk søker på, og der en skrivefeil derfor er verdt å tolke. */
const NAMED: ReadonlySet<SearchKind> = new Set(["opponent", "person", "venue"]);

/**
 * Navnene som likner mest, når ingenting traff ordrett.
 *
 * Bare korte søk: en hel setning uten treff er et spørsmål, og da er det riktige
 * svaret at direktesøket ikke har noe.
 */
function similar(entries: readonly Entry[], parsed: ParsedSearch): Entry[] {
  const terms = opponentTerms(parsed).map(fold);
  if (terms.length === 0 || terms.length > 3 || parsed.day !== null) return [];
  const found: { entry: Entry; distance: number }[] = [];
  for (const entry of entries) {
    if (!NAMED.has(entry.hit.kind)) continue;
    if (parsed.years.length > 0 && !parsed.years.some((year) => entry.years.has(year))) continue;
    let best = Infinity;
    for (const name of entry.names) {
      let sum = 0;
      for (const term of terms) {
        const allowed = term.length >= 7 ? 2 : term.length >= 4 ? 1 : 0;
        const nearest = Math.min(...name.words.map((word) => wordDistance(term, word, allowed)));
        sum = nearest <= allowed ? sum + nearest : Infinity;
      }
      best = Math.min(best, sum);
    }
    if (best < Infinity) found.push({ entry, distance: best });
  }
  return found
    .sort((a, b) => a.distance - b.distance || b.entry.weight - a.entry.weight)
    .slice(0, 8)
    .map(({ entry }) => entry);
}

/** Avstanden til hele ordet, eller til starten av det når leseren ikke er ferdig å skrive. */
function wordDistance(term: string, word: string, allowed: number): number {
  if (word.length < term.length - allowed) return Infinity;
  const whole = Math.abs(word.length - term.length) <= allowed ? editDistance(term, word) : Infinity;
  const start = word.length > term.length ? editDistance(term, word.slice(0, term.length)) : Infinity;
  return Math.min(whole, start);
}

/** Antall bokstaver som er byttet, mangler, er for mye eller har byttet plass med naboen. */
function editDistance(a: string, b: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, column) => column);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      let value = Math.min(previous[column]! + 1, current[column - 1]! + 1, previous[column - 1]! + cost);
      if (row > 1 && column > 1 && a[row - 1] === b[column - 2] && a[row - 2] === b[column - 1]) {
        value = Math.min(value, beforePrevious[column - 2]! + 1);
      }
      current.push(value);
    }
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length]!;
}

let cached: { key: string; entries: Entry[] } | null = null;

/** Registeret for arkivfila som ligger der nå. Et nytt bygg gir en ny nøkkel. */
function index(): Entry[] {
  const path = archivePath();
  const { mtimeMs, size } = statSync(path);
  const key = `${path}:${mtimeMs}:${size}`;
  if (cached?.key !== key) {
    const db = open(path);
    try {
      cached = {
        key,
        entries: [
          ...pageEntries(), ...seasonEntries(db), ...opponentEntries(db), ...personEntries(db),
          ...venueEntries(db), ...storyEntries(), ...matchEntries(db), ...observationEntries(db), ...sourceEntries(db),
        ],
      };
    } finally {
      db.close();
    }
  }
  return cached.entries;
}

function entry(
  hit: Omit<SearchHit, "match" | "period" | "date"> & Partial<Pick<SearchHit, "match" | "period" | "date">>,
  options: { names?: (string | null)[]; text?: (string | null)[]; years?: Iterable<number>; weight?: number; describe?: Entry["describe"]; textIn?: Entry["textIn"] } = {},
): Entry {
  const names = [...new Set((options.names ?? [hit.title]).filter((name): name is string => Boolean(name)).map(fold))];
  return {
    hit: { match: null, period: null, date: null, ...hit },
    names: names.map((full) => ({ full, words: words(full) })),
    text: fold((options.text ?? []).filter(Boolean).join(" ")),
    years: new Set(options.years ?? []),
    date: hit.date ?? hit.match?.date ?? null,
    weight: options.weight ?? 0,
    ...(options.describe ? { describe: options.describe } : {}),
    ...(options.textIn ? { textIn: options.textIn } : {}),
  };
}

function yearRange(from: number | null, to: number | null): number[] {
  if (from === null) return [];
  const last = Math.max(to ?? from, from);
  return Array.from({ length: last - from + 1 }, (_, offset) => from + offset);
}

const periodText = (from: number | null, to: number | null) =>
  from === null ? null : to !== null && to !== from ? `${from}–${to}` : String(from);

/** Sidene folk leter etter ved navn. Menyen har dem også, men søket er raskere på mobil. */
function pageEntries(): Entry[] {
  const pages: [string, string, string, string[]][] = [
    ["rekorder", "Rekorder", "Største seire, lengste rekker og flest mål", ["rekord", "toppscorer", "toppscorere", "flest mål", "største seier"]],
    ["sesonger", "Sesonger", "Alle sesongene, med plassering og nivå", ["alle sesonger", "tabeller", "tabell"]],
    ["spillere", "Spillere", "Alle med kamp for klubben", ["spillerstall", "kampstatistikk"]],
    ["trenere", "Trenere", "Hovedtrenerne og resultatene deres", ["hovedtrener", "hovedtrenere", "trener"]],
    ["motstandere", "Motstandere", "Alle lagene AaFK har møtt", ["motstander", "lag"]],
    ["hjemmebaner", "Hjemmebaner", "Banene klubben har spilt på", ["stadion", "bane", "baner"]],
    ["historier", "Historier", "Lengre fortellinger fra arkivet", ["historie", "artikler"]],
    ["pa-denne-dagen", "På denne dagen", "Kampene som er spilt på datoen i dag", ["i dag", "denne dagen"]],
    ["klubben", "Klubben", "Stiftelsen, draktene og hederstegnene", ["klubbhistorie", "stiftet", "drakt", "aafk", "aalesunds fk"]],
    ["organisasjon", "Organisasjon", "Styrer, formenn og utvalg", ["styret", "formann", "formenn", "styreleder", "verv"]],
    ["kilder", "Kilder", "Medlemsblad, aviser og bøker arkivet bygger på", ["kilde", "medlemsblad"]],
  ];
  return pages.map(([id, title, description, also]) =>
    entry({ kind: "page", id, title, description, url: `/${id}` }, { names: [title, ...also] }));
}

function seasonEntries(db: Db): Entry[] {
  return all<{ season: number; competition: string | null; final_position: number | null; head_coach: string | null; url: string }>(
    // Visningen har én rad per konkurranse. Serien er den sesongsiden handler om.
    db, `SELECT season, competition, final_position, head_coach, url FROM (
           SELECT *, row_number() OVER (PARTITION BY season ORDER BY competition_type = 'league' DESC, played DESC) AS place FROM seasons
         ) WHERE place = 1`,
  ).map((row) => entry({
    kind: "season", id: String(row.season), title: `Sesongen ${row.season}`, url: row.url,
    description: [row.season >= 1949 && row.season <= 1962 ? `${row.season - 1}/${String(row.season).slice(2)}` : null, row.competition, row.final_position === null ? null : `${row.final_position}. plass`].filter(Boolean).join(" · ") || "Sesong",
  }, {
    names: [String(row.season), `${row.season}-sesongen`],
    text: ["tabell tabellen serie serien", row.competition, row.head_coach],
    years: [row.season], weight: row.season,
  }));
}

function opponentEntries(db: Db): Entry[] {
  const met = new Map<string, Set<number>>();
  for (const row of all<{ id: string; year: number }>(db,
    "SELECT DISTINCT opponent_club_id AS id, CAST(substr(date, 1, 4) AS INTEGER) AS year FROM matches UNION SELECT DISTINCT opponent_club_id, season FROM matches")) {
    met.set(row.id, (met.get(row.id) ?? new Set()).add(row.year));
  }
  return all<{
    id: string; opponent: string; city: string | null; played: number; first_meeting: string | null; last_meeting: string | null;
    url: string; name: string; short_name: string | null; name_variants: string; names: string;
  }>(db, `
    SELECT o.opponent_club_id AS id, o.opponent, o.city, o.played, o.first_meeting, o.last_meeting, o.url,
           c.name, c.short_name, c.name_variants, c.names
      FROM opponents o JOIN core_clubs c ON c.id = o.opponent_club_id`,
  ).map((row) => {
    const from = row.first_meeting ? Number(row.first_meeting.slice(0, 4)) : null;
    const to = row.last_meeting ? Number(row.last_meeting.slice(0, 4)) : null;
    return entry({
      kind: "opponent", id: row.id, title: row.opponent, url: row.url, period: periodText(from, to),
      description: [row.city, `${row.played} ${row.played === 1 ? "kamp" : "kamper"}`].filter(Boolean).join(" · "),
    }, {
      names: clubNames(row), text: [row.id.replaceAll("-", " "), row.city], years: met.get(row.id) ?? [], weight: row.played,
    });
  });
}

interface ClubNameColumns { name: string; short_name: string | null; name_variants: string; names: string }

/** Navnet, kortnavnet, skrivemåtene fra kildene og tidligere navn. «Molde FK» skal også hete «Molde». */
function clubNames(row: ClubNameColumns): string[] {
  const names = [
    row.name, row.short_name,
    ...(JSON.parse(row.name_variants) as string[]),
    ...(JSON.parse(row.names) as { name: string }[]).map((period) => period.name),
  ].filter((name): name is string => Boolean(name));
  return names.flatMap((name) => [name, name.replace(/^(?:FK|IL|SK|BK|IF|TIL) | (?:FK|IL|SK|BK|IF|TIL|Fotball|Ballklubb)$/g, "")]);
}

interface RoleRow {
  person_id: string; category: string | null; title: string | null; body: string | null; from_date: string | null; to_date: string | null;
}

/**
 * Personene med det de er kjent for.
 *
 * `people`-visningen regner ut kampaktiviteten med flere underoppslag per person og
 * tok over fire sekunder her. `player_matches` er ferdig utregnet og gir det samme.
 */
function personEntries(db: Db): Entry[] {
  const roles = new Map<string, RoleRow[]>();
  for (const role of all<RoleRow>(db, `
    SELECT person_id, category, title, body, from_date, to_date FROM core_person_roles
    UNION ALL
    SELECT person_id, 'coach', 'Hovedtrener', 'A-laget', printf('%04d', from_season),
           CASE WHEN to_season IS NULL THEN NULL ELSE printf('%04d', to_season) END
      FROM core_declared_coach_spells
    ORDER BY 1, 5`)) {
    roles.set(role.person_id, [...(roles.get(role.person_id) ?? []), role]);
  }
  const played = new Map(all<{ person_id: string; matches: number; first: number; last: number }>(db, `
    SELECT person_id, count(*) AS matches, min(season) AS first, max(season) AS last
      FROM player_matches WHERE played = 1 AND person_id IS NOT NULL GROUP BY person_id`).map((row) => [row.person_id, row]));

  return all<{ id: string; name: string; nationality: string | null; position: string | null }>(
    db, "SELECT id, name, nationality, position FROM core_people",
  ).map((person) => {
    const own = roles.get(person.id) ?? [];
    const matches = played.get(person.id);
    const spans = own.map((role) => ({
      role, text: fold([role.title, role.body, role.category].filter(Boolean).join(" ")),
      from: role.from_date ? Number(role.from_date.slice(0, 4)) : null,
      to: role.to_date ? Number(role.to_date.slice(0, 4)) : null,
    }));
    const player = matches
      ? { description: person.position ? `Spiller · ${person.position}` : "Spiller", period: periodText(matches.first, matches.last) }
      : null;
    const covered = (from: number | null, to: number | null, years: readonly number[]) =>
      years.length === 0 || years.some((year) => from !== null && year >= from && year <= (to ?? from));
    const describe: Entry["describe"] = (terms, years) => {
      const covers = (span: (typeof spans)[number]) => covered(span.from, span.to, years);
      const asked = spans.filter((span) => terms.some((term) => span.text.includes(term)));
      const chosen = asked.find(covers) ?? asked[0];
      if (chosen === undefined && player) return player;
      const span = chosen ?? spans.find(covers) ?? spans.find((candidate) => candidate.role.title !== null);
      if (!span?.role.title) return { description: [person.position, person.nationality].filter(Boolean).join(" · ") || "Nevnt i kildene", period: null };
      return { description: [span.role.title, span.role.body].filter(Boolean).join(" · "), period: periodText(span.from, span.to) };
    };
    return entry({ kind: "person", id: person.id, title: person.name, description: "", url: `/personer/${person.id}` }, {
      text: [person.nationality, person.position, matches ? "spiller" : null, ...spans.map((span) => span.text)],
      years: [...(matches ? yearRange(matches.first, matches.last) : []), ...spans.flatMap((span) => yearRange(span.from, span.to))],
      weight: (matches?.matches ?? 0) + own.length,
      describe,
      textIn: (years) => [
        fold([person.nationality, person.position].filter(Boolean).join(" ")),
        matches && covered(matches.first, matches.last, years) ? "spiller" : "",
        ...spans.filter((span) => covered(span.from, span.to, years)).map((span) => span.text),
      ].join(" "),
    });
  });
}

/** Bare banene som har vært hjemmebane. De andre har ingen egen omtale å lenke til. */
function venueEntries(db: Db): Entry[] {
  return all<{ id: string; name: string; city: string | null; names: string; home_periods: string }>(
    db, "SELECT id, name, city, names, home_periods FROM venues WHERE json_array_length(home_periods) > 0",
  ).map((row) => {
    const periods = JSON.parse(row.home_periods) as { from: number; to: number | null }[];
    const from = periods[0]!.from;
    const to = periods.at(-1)!.to;
    return entry({
      kind: "venue", id: row.id, title: row.name, description: "Hjemmebane", url: `/hjemmebaner#${row.id}`,
      period: to === null ? `${from}–` : periodText(from, to),
    }, { names: [row.name, ...(JSON.parse(row.names) as { name: string }[]).map((name) => name.name)], text: [row.city, "stadion bane hjemmebane"] });
  });
}

function storyEntries(): Entry[] {
  return loadStories().map((story) => {
    const text = JSON.stringify(story.blocks);
    return entry({
      kind: "story", id: story.slug, title: story.title, description: story.lede, url: `/historier/${story.slug}`,
    }, { text: [story.lede, text.replace(/[{}"[\]\\]/g, " ")], years: [...`${story.title} ${story.lede}`.matchAll(/\b(19|20)\d\d\b/g)].map((match) => Number(match[0])) });
  });
}

/** Det folk kaller kampene, i bestemt form. */
const STAGE_WORDS: Record<string, string> = {
  final: "finalen", semi_final: "semifinalen", quarter_final: "kvartfinalen", third_place: "bronsefinalen",
  promotion_playoff: "kvalifisering opprykkskamp", relegation_playoff: "kvalifisering", qualifying: "kvalifisering",
};
const TYPE_WORDS: Record<string, string> = {
  league: "serien seriekamp", national_cup: "cupen nm norgesmesterskapet", european: "europacupen europa", friendly: "treningskamp",
};

function matchEntries(db: Db): Entry[] {
  return all<{
    match_id: string; date: string; season: number; kickoff: string | null; competition: string; competition_type: string; stage: string | null;
    status: string; is_home: number; opponent: string; aafk_score: number | null; opponent_score: number | null;
    result: "S" | "U" | "T" | null; after_extra_time: number; decided_on_penalties: number; won_on_penalties: number | null; url: string;
  } & ClubNameColumns>(db, `
    SELECT m.match_id, m.date, m.season, m.kickoff, m.competition, m.competition_type, cm.stage, m.status, m.is_home, m.opponent,
           m.aafk_score, m.opponent_score, m.result, m.after_extra_time, m.decided_on_penalties, m.won_on_penalties, m.url,
           c.name, c.short_name, c.name_variants, c.names
      FROM matches m
      JOIN core_matches cm ON cm.id = m.match_id
      JOIN core_clubs c ON c.id = m.opponent_club_id`,
  ).map((row) => {
    const stage = STAGE_WORDS[row.stage ?? ""] ?? "";
    return entry({
      kind: "match", id: row.match_id, title: row.is_home === 1 ? `AaFK – ${row.opponent}` : `${row.opponent} – AaFK`,
      description: row.competition, url: row.url,
      match: {
        matchId: row.match_id, date: row.date, kickoff: row.kickoff, competition: row.competition, status: row.status,
        isHome: row.is_home === 1, opponent: row.opponent, aafkScore: row.aafk_score, opponentScore: row.opponent_score,
        result: row.result, afterExtraTime: row.after_extra_time === 1, decidedOnPenalties: row.decided_on_penalties === 1,
        wonOnPenalties: row.won_on_penalties === null ? null : row.won_on_penalties === 1,
      },
    }, {
      // «Cupfinalen» er navnet på kampen, ikke bare en egenskap ved den.
      names: [row.opponent, ...clubNames(row), ...(row.competition_type === "national_cup" && stage ? [stage.slice(0, -1), stage, `cup${stage.slice(0, -1)}`, `cup${stage}`] : [])],
      text: [row.competition, TYPE_WORDS[row.competition_type] ?? null, stage],
      years: [row.season, Number(row.date.slice(0, 4))],
      weight: Date.parse(row.date) || 0,
    });
  });
}

function observationEntries(db: Db): Entry[] {
  return all<{ id: string; title: string; text: string; date: string | null; url: string }>(
    db, "SELECT id, title, text, date, url FROM historical_observations WHERE url IS NOT NULL",
  ).map((row) => entry({
    kind: "observation", id: row.id, title: row.title, description: row.text, date: row.date, url: row.url,
  }, { text: [row.text], years: row.date ? [Number(row.date.slice(0, 4))] : [] }));
}

function sourceEntries(db: Db): Entry[] {
  return all<{ id: string; title: string; source_type: string; publisher: string | null; year: number | null; issue: string | null }>(
    db, "SELECT id, title, source_type, publisher, year, issue FROM core_sources",
  ).map((row) => entry({
    kind: "source", id: row.id, title: row.title, url: `/kilder/${row.id}`,
    description: [row.year === null ? null : String(row.year), row.issue ? `nr. ${row.issue}` : null, row.publisher]
      .filter(Boolean).join(" · ") || "Historisk kilde",
  }, { text: [row.publisher, row.issue, row.source_type.replaceAll("_", " ")], years: row.year === null ? [] : [row.year], weight: row.year ?? 0 }));
}

function dayEntry(month: number, day: number): Entry {
  const monthDay = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return entry({
    kind: "day", id: monthDay, title: `${day}. ${MONTHS[month - 1]} gjennom årene`,
    description: "Kamper, debuter og fødselsdager på datoen", url: `/pa-denne-dagen/${daySlug(monthDay)}`,
  });
}
