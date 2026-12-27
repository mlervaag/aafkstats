import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";

/**
 * Historiene fra arkivet: sammensatte fortellinger der kampdata,
 * spillerhistorikk og kildene peker på noe mer enn hver opplysning for seg.
 *
 * Teksten skrives for hånd i `content/historier/`, én fil per historie. Alt
 * som kan regnes ut (resultater, målforskjell, kamptall, tilskuere) hentes fra
 * arkivet når siden bygges, og hver påstand med tall i løpende tekst har en
 * kontroll i `checks` som testen kjører mot hele arkivet. Endres dataene så en
 * påstand ikke lenger holder, feiler testen i stedet for at siden står med feil.
 *
 * Reglene for hvordan en historie skrives står i `content/historier/README.md`.
 */

/** En kilde med side, slik observasjonene og kampene viser dem. */
const sourceRef = z.object({ sourceId: z.string().min(1), page: z.string().optional() }).strict();

const citations = {
  /** Historiske observasjoner (data/observations) teksten bygger på. Kildene deres vises under avsnittet. */
  observations: z.array(z.string().min(1)).optional(),
  /** Kilder som ikke går gjennom en observasjon. */
  sources: z.array(sourceRef).optional(),
};

const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), text: z.string().min(1) }).strict(),
  /** Fakta. Lenker skrives som [tekst](/kamp/…). */
  z.object({ type: z.literal("text"), text: z.string().min(1), ...citations }).strict(),
  /**
   * En tolkning. Står som spørsmål og vises adskilt fra faktaavsnittene, så
   * leseren alltid ser hva som er belagt og hva som er en lesning av det.
   */
  z.object({ type: z.literal("question"), text: z.string().trim().endsWith("?"), body: z.string().optional(), ...citations }).strict(),
  /** Kamper i rekkefølge, med samlet resultat regnet ut av arkivet. */
  z.object({
    type: z.literal("matches"),
    caption: z.string().min(1),
    matchIds: z.array(z.string().min(1)).min(1),
    attendance: z.boolean().optional(),
    /** Spillere som får hver sin målkolonne, med sum nederst. */
    scorers: z.array(z.string().min(1)).max(3).optional(),
  }).strict(),
  /** To eller flere rekker kamper side om side: kamper, S–U–T, mål. */
  z.object({
    type: z.literal("compare"),
    caption: z.string().min(1),
    rows: z.array(z.object({ label: z.string().min(1), matchIds: z.array(z.string().min(1)).min(1) }).strict()).min(2),
  }).strict(),
  /** En spiller med tallene fra spillersiden. */
  z.object({ type: z.literal("player"), personId: z.string().min(1), note: z.string().optional() }).strict(),
  /**
   * Tilskuere: snitt per sesong (seriekampene hjemme) eller per hjemmekamp i
   * én sesong. `highlight` er sesongene eller kampene teksten handler om.
   */
  z.object({
    type: z.literal("attendance"),
    caption: z.string().min(1),
    seasons: z.object({ from: z.number().int(), to: z.number().int() }).strict().optional(),
    season: z.number().int().optional(),
    highlight: z.array(z.union([z.string(), z.number()])).optional(),
  }).strict(),
  /**
   * Et tall fra kampforløpet per sesong (se `loadSeasonFlow`), som søyler.
   * Bare sesongene der arkivet har minuttet for hvert seriemål, er med.
   */
  z.object({
    type: z.literal("flow"),
    caption: z.string().min(1),
    metric: z.enum(["leadsNotWon", "concededLate"]),
    from: z.number().int(),
    to: z.number().int(),
    highlight: z.array(z.number().int()).optional(),
  }).strict(),
  /** Mål for og mot per kvarter i seriekampene en sesong. */
  z.object({ type: z.literal("goalMinutes"), caption: z.string().min(1), season: z.number().int() }).strict(),
  /** xG mot mål i sesongene der hver seriekamp har xG. */
  z.object({ type: z.literal("xg"), caption: z.string().min(1), highlight: z.array(z.number().int()).optional() }).strict(),
]);

/**
 * Kontroller av påstandene i teksten.
 *
 * `claim` er påstanden slik den står på siden, så den som leser en feilet test
 * vet hvilken setning som må endres.
 */
export const checkSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("match"), claim: z.string(), match: z.string(),
    score: z.string().optional(), attendance: z.number().int().nullable().optional(),
  }).strict(),
  z.object({
    kind: z.literal("matches"), claim: z.string(), matchIds: z.array(z.string()).min(1),
    record: z.string().regex(/^\d+-\d+-\d+$/).optional(), goals: z.string().regex(/^\d+-\d+$/).optional(),
  }).strict(),
  z.object({
    kind: z.literal("event"), claim: z.string(), match: z.string(), personId: z.string(), minute: z.number().int(),
    /** Standard er mål (også straffemål). */
    event: z.enum(["goal", "red_card", "yellow_card", "substitution"]).default("goal"),
  }).strict(),
  z.object({
    kind: z.literal("scorer"), claim: z.string(), personId: z.string(), matchIds: z.array(z.string()).min(1), goals: z.number().int(),
  }).strict(),
  z.object({
    kind: z.literal("appearance"), claim: z.string(), personId: z.string(), match: z.string(),
    role: z.enum(["start", "sub", "bench", "absent"]),
  }).strict(),
  z.object({
    kind: z.literal("player"), claim: z.string(), personId: z.string(),
    played: z.number().int().optional(), goals: z.number().int().optional(),
    first: z.number().int().optional(), last: z.number().int().optional(), seasons: z.number().int().optional(),
  }).strict(),
  z.object({
    kind: z.literal("standing"), claim: z.string(), season: z.number().int(), club: z.string(),
    position: z.number().int().optional(), points: z.number().int().optional(),
  }).strict(),
  /** AaFKs plass i serietabellen etter en runde, før sesongen er ferdig. */
  z.object({
    kind: z.literal("roundPosition"), claim: z.string(), season: z.number().int(), round: z.number().int(), position: z.number().int(),
  }).strict(),
  z.object({
    kind: z.literal("seasonAttendance"), claim: z.string(), season: z.number().int(), average: z.number().int(),
  }).strict(),
  z.object({
    kind: z.literal("averageAttendance"), claim: z.string(), matchIds: z.array(z.string()).min(1),
    min: z.number().optional(), max: z.number().optional(),
  }).strict(),
  /** Seriemål for én spiller i én sesong, slik hendelsene i arkivet teller dem. */
  z.object({
    kind: z.literal("seasonGoals"), claim: z.string(), personId: z.string(), season: z.number().int(), goals: z.number().int(),
  }).strict(),
  /** Seriesesongene på et nivå i et tidsrom, som liste. */
  z.object({
    kind: z.literal("tierSeasons"), claim: z.string(), tier: z.number().int(), from: z.number().int(), to: z.number().int(),
    seasons: z.array(z.number().int()),
  }).strict(),
  /** Kampens plass blant hjemmekampene med flest tilskuere før en sesong. */
  z.object({
    kind: z.literal("homeAttendanceRank"), claim: z.string(), match: z.string(), before: z.number().int(), rank: z.number().int(),
    /** Første sesong som telles med; standard er hele arkivet. */
    from: z.number().int().optional(),
  }).strict(),
  /** Antall seriekamper i en sesong der alle spillerne i `personIds` scoret. */
  z.object({
    kind: z.literal("scoredTogether"), claim: z.string(), personIds: z.array(z.string()).min(2), season: z.number().int(), matches: z.number().int(),
  }).strict(),
  /** Ingen annen spiller har flere seriemål i én sesong fra `from` (utenom `except`) enn `max`. */
  z.object({
    kind: z.literal("bestSeasonGoals"), claim: z.string(), from: z.number().int(), to: z.number().int().optional(),
    except: z.number().int(), max: z.number().int(),
  }).strict(),
  /** Lagets mål i serien en sesong. `rank` 1 betyr flest i arkivet. */
  z.object({
    kind: z.literal("seasonLeagueGoals"), claim: z.string(), season: z.number().int(), goalsFor: z.number().int(),
    goalsAgainst: z.number().int().optional(), rank: z.number().int().optional(),
    /** Ranger bare sesongene på dette nivået. */
    tier: z.number().int().optional(),
  }).strict(),
  /**
   * Seriemål per seriekamp for én spiller i én sesong, og plassen blant alle spillersesonger på et nivå
   * med minst `minGoals` seriemål. En kamp telles når spilleren startet, ble byttet inn eller har en
   * hendelse i kampen.
   */
  z.object({
    kind: z.literal("leagueScoringRate"), claim: z.string(), personId: z.string(), season: z.number().int(),
    tier: z.number().int(), minGoals: z.number().int(), goals: z.number().int(), played: z.number().int(),
    penalties: z.number().int().optional(), rank: z.number().int(),
  }).strict(),
  /**
   * Et tall fra kampforløpet (se `loadSeasonFlow`), og eventuelt plassen blant
   * de komplette sesongene i et tidsrom. Plass 1 krever at ingen annen sesong har like mye.
   */
  z.object({
    kind: z.literal("seasonFlow"), claim: z.string(), season: z.number().int(),
    metric: z.enum(["leadsNotWon", "pointsDroppedFromLead", "concededLate", "pointsLostLate", "pointsGainedLate"]),
    value: z.number().int(), rank: z.number().int().optional(), from: z.number().int().optional(), to: z.number().int().optional(),
    /** Antall komplette sesonger i tidsrommet, slik teksten oppgir det. */
    seasons: z.number().int().optional(),
  }).strict(),
  /** Mål for og mot i ett kvarter (1–6) av seriekampene en sesong. */
  z.object({
    kind: z.literal("goalPeriod"), claim: z.string(), season: z.number().int(), period: z.number().int().min(1).max(6),
    scored: z.number().int().optional(), conceded: z.number().int().optional(),
  }).strict(),
  /** Plassen i serietabellen på mål for eller mot (flest = 1). */
  z.object({
    kind: z.literal("tableRank"), claim: z.string(), season: z.number().int(), club: z.string(),
    field: z.enum(["goalsFor", "goalsAgainst"]), value: z.number().int(), rank: z.number().int(),
  }).strict(),
  /** Plassen blant AaFKs sesonger på mål for eller mot (flest = 1), eventuelt bare nedrykkssesongene. */
  z.object({
    kind: z.literal("seasonRank"), claim: z.string(), season: z.number().int(), field: z.enum(["goalsFor", "goalsAgainst"]),
    rank: z.number().int(), relegated: z.boolean().optional(), tier: z.number().int().optional(),
  }).strict(),
  /** xG, skudd og ballbesittelse for en sesong, og plassen på xG mot blant sesongene med xG (flest = 1). */
  z.object({
    kind: z.literal("seasonXg"), claim: z.string(), season: z.number().int(), xgFor: z.number(), xgAgainst: z.number(),
    shotsFor: z.number().int().optional(), shotsAgainst: z.number().int().optional(), possession: z.number().int().optional(),
    xgAgainstRank: z.number().int().optional(), seasons: z.number().int().optional(),
  }).strict(),
  /**
   * Anslåtte spilleminutter i seriekampene en sesong (se `loadLeagueMinutes`), med minutter per mål
   * avrundet til hele minutter, og eventuelt den siste seriekampen spilleren var med i.
   */
  z.object({
    kind: z.literal("leagueMinutes"), claim: z.string(), personId: z.string(), season: z.number().int(), tier: z.number().int(),
    minutes: z.number().int(), perGoal: z.number().int().optional(), perNonPenaltyGoal: z.number().int().optional(),
    lastMatch: z.string().optional(),
  }).strict(),
  z.object({
    kind: z.literal("noLossAfter"), claim: z.string(), season: z.number().int(), after: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).strict(),
]);

const storySchema = z.object({
  /** Adressen: /historier/<slug>. */
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  /** Tidsrommet historien gjelder, som det står over overskriften. */
  period: z.string().min(1),
  /** Datoen historien sorteres etter. */
  date: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/),
  lede: z.string().min(1).max(400),
  /**
   * Nøkkeltallet på delingsbildet: tallet og hva det teller. Tallet må stå i
   * ingressen eller et avsnitt, så det er dekket av kontrollene der.
   */
  card: z.object({ value: z.string().min(1).max(8), label: z.string().min(1).max(60) }).strict(),
  blocks: z.array(blockSchema).min(1),
  checks: z.array(checkSchema).default([]),
  /** Det arkivet ikke vet, eller der kildene og dataene spriker. */
  limits: z.array(z.string().min(1)).default([]),
}).strict();

export type Story = z.infer<typeof storySchema>;
export type StoryBlock = z.infer<typeof blockSchema>;
export type StoryCheck = z.infer<typeof checkSchema>;

/** `content/historier/`, enten bygget kjører fra apps/web eller fra roten. */
function storiesDir(): string {
  const candidates = [resolve(process.cwd(), "content/historier"), resolve(process.cwd(), "apps/web/content/historier")];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0]!;
}

export function loadStories(dir = storiesDir()): Story[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => {
      const parsed = storySchema.safeParse(parseArchiveYaml(readFileSync(join(dir, file), "utf8")));
      if (!parsed.success) throw new Error(`${file}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      if (`${parsed.data.slug}.yaml` !== file) throw new Error(`${file}: filnavnet skal være slug + .yaml.`);
      for (const block of parsed.data.blocks) {
        if (block.type === "attendance" && Boolean(block.seasons) === (block.season !== undefined)) {
          throw new Error(`${file}: tilskuerblokken «${block.caption}» skal ha enten seasons eller season.`);
        }
      }
      return parsed.data;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Dager mellom to datoer i året, uten hensyn til årstallet. */
function daysApart(a: string, b: string): number {
  const day = (iso: string) => Date.parse(`2000-${iso.slice(5, 10)}T00:00:00Z`) / 86_400_000;
  const apart = Math.abs(day(a) - day(b));
  return Math.min(apart, 366 - apart);
}

/**
 * Historiene som løftes fram på forsida.
 *
 * De som handlet om denne uka i et tidligere år, står først. Resten bytter plass
 * hver uke, så den som kommer tilbake ser noe nytt uten at noen må velge.
 */
export function featuredStories(stories: Story[], isoDate: string, count: number): Story[] {
  const week = Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / (7 * 86_400_000));
  const near = stories.filter((story) => daysApart(story.date, isoDate) <= 7);
  const rest = stories.filter((story) => !near.includes(story));
  const start = rest.length > 0 ? (week * count) % rest.length : 0;
  return [...near, ...rest.slice(start), ...rest.slice(0, start)].slice(0, count);
}

export function getStory(slug: string): Story | undefined {
  return loadStories().find((story) => story.slug === slug);
}

/** En bit løpende tekst: vanlig tekst eller en lenke inn i arkivet. */
export type InlinePart = { text: string; href?: string };

/** «[1–6 mot Skarbøvik](/kamp/…)» blir lenker, resten står som tekst. */
export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const pattern = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[1]!, href: match[2]! });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Alle arkivlenker i en historie, for testen. */
export function storyLinks(story: Story): string[] {
  const texts = [story.lede, ...story.limits, ...story.blocks.flatMap((block) =>
    "text" in block ? [block.text, ...("body" in block && block.body ? [block.body] : [])] : [])];
  return texts.flatMap((text) => parseInline(text).flatMap((part) => (part.href ? [part.href] : [])));
}

/** Alle ID-er en historie peker på, gruppert, for testen. */
export function storyReferences(story: Story) {
  const matches = new Set<string>();
  const people = new Set<string>();
  const observations = new Set<string>();
  const sources = new Set<string>();
  for (const block of story.blocks) {
    if (block.type === "matches") { block.matchIds.forEach((id) => matches.add(id)); block.scorers?.forEach((id) => people.add(id)); }
    if (block.type === "compare") block.rows.forEach((row) => row.matchIds.forEach((id) => matches.add(id)));
    if (block.type === "player") people.add(block.personId);
    if (block.type === "attendance") block.highlight?.forEach((h) => { if (typeof h === "string") matches.add(h); });
    if ("observations" in block) block.observations?.forEach((id) => observations.add(id));
    if ("sources" in block) block.sources?.forEach((ref) => sources.add(ref.sourceId));
  }
  for (const check of story.checks) {
    if ("match" in check) matches.add(check.match);
    if ("matchIds" in check) check.matchIds.forEach((id) => matches.add(id));
    if ("personId" in check) people.add(check.personId);
    if ("personIds" in check) check.personIds.forEach((id) => people.add(id));
  }
  return { matches: [...matches], people: [...people], observations: [...observations], sources: [...sources] };
}

// ---------------------------------------------------------------------------
// Data fra arkivet

export interface StoryMatch {
  id: string;
  date: string;
  season: number;
  competition: string;
  stage: string | null;
  round: number | null;
  isHome: boolean;
  opponent: string;
  aafkScore: number | null;
  opponentScore: number | null;
  result: string | null;
  decidedOnPenalties: boolean;
  wonOnPenalties: boolean | null;
  attendance: number | null;
}

interface MatchRow {
  match_id: string; date: string; season: number; competition: string; stage: string | null; round: number | null;
  is_home: number; opponent: string; aafk_score: number | null; opponent_score: number | null; result: string | null;
  decided_on_penalties: number; won_on_penalties: number | null; attendance: number | null;
}

export function loadStoryMatches(db: DatabaseSync, ids: string[]): StoryMatch[] {
  if (ids.length === 0) return [];
  const rows = db.prepare(
    `SELECT match_id, date, season, competition, stage, round, is_home, opponent, aafk_score, opponent_score, result,
            decided_on_penalties, won_on_penalties, attendance
       FROM matches WHERE match_id IN (${ids.map(() => "?").join(",")})`,
  ).all(...ids) as unknown as MatchRow[];
  const byId = new Map(rows.map((row) => [row.match_id, row]));
  // Rekkefølgen i fila er rekkefølgen på siden; kamper som mangler, faller ut her og fanges av testen.
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [{
      id, date: row.date, season: row.season, competition: row.competition, stage: row.stage, round: row.round,
      isHome: row.is_home === 1, opponent: row.opponent, aafkScore: row.aafk_score, opponentScore: row.opponent_score,
      result: row.result, decidedOnPenalties: row.decided_on_penalties === 1,
      wonOnPenalties: row.won_on_penalties === null ? null : row.won_on_penalties === 1, attendance: row.attendance,
    }] : [];
  });
}

/** Mål per kamp for hver spiller (kamp → person → antall). */
export function loadScorerGoals(db: DatabaseSync, matchIds: string[], personIds: string[]): Map<string, Map<string, number>> {
  const result = new Map<string, Map<string, number>>();
  if (matchIds.length === 0 || personIds.length === 0) return result;
  const rows = db.prepare(
    `SELECT match_id, person_id, count(*) AS n FROM match_events
      WHERE team = 'aafk' AND event_type IN ('goal','penalty_goal')
        AND match_id IN (${matchIds.map(() => "?").join(",")}) AND person_id IN (${personIds.map(() => "?").join(",")})
      GROUP BY match_id, person_id`,
  ).all(...matchIds, ...personIds) as { match_id: string; person_id: string; n: number }[];
  for (const row of rows) {
    if (!result.has(row.match_id)) result.set(row.match_id, new Map());
    result.get(row.match_id)!.set(row.person_id, row.n);
  }
  return result;
}

export interface MatchTotals { played: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number }

export function matchTotals(matches: StoryMatch[]): MatchTotals {
  const totals: MatchTotals = { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const match of matches) {
    if (match.aafkScore === null || match.opponentScore === null) continue;
    totals.played += 1;
    if (match.result === "S") totals.wins += 1;
    else if (match.result === "U") totals.draws += 1;
    else if (match.result === "T") totals.losses += 1;
    totals.goalsFor += match.aafkScore;
    totals.goalsAgainst += match.opponentScore;
  }
  return totals;
}

export interface SeasonAttendance { season: number; average: number | null; tier: number | null; competition: string | null }

/** Snittet på seriekampene hjemme, slik sesongsidene viser det. */
export function loadSeasonAttendance(db: DatabaseSync, from: number, to: number): SeasonAttendance[] {
  const rows = db.prepare(
    `SELECT season, avg_home_attendance AS average, competition_tier AS tier, competition
       FROM seasons WHERE competition_type = 'league' AND season BETWEEN ? AND ? ORDER BY season`,
  ).all(from, to) as unknown as SeasonAttendance[];
  return rows.map((row) => ({ ...row, average: row.average === null ? null : Math.round(row.average) }));
}

export function loadHomeMatches(db: DatabaseSync, season: number): StoryMatch[] {
  const ids = (db.prepare("SELECT match_id FROM matches WHERE season = ? AND is_home = 1 AND neutral_venue = 0 ORDER BY date")
    .all(season) as { match_id: string }[]).map((row) => row.match_id);
  return loadStoryMatches(db, ids);
}

/** Seks kvarter: 1–15, 16–30, 31–45 (med tillegg), 46–60, 61–75, 76–90 (med tillegg). */
export const PERIOD_LABELS = ["1–15", "16–30", "31–45", "46–60", "61–75", "76–90"];

/**
 * Kampforløpet i seriekampene en sesong, regnet av målminuttene.
 *
 * `complete` er sann bare når målene i hver seriekamp summerer seg til
 * resultatet. Tall fra sesonger der det ikke stemmer, sammenlignes ikke.
 */
export interface SeasonFlow {
  season: number;
  complete: boolean;
  matches: number;
  /** Kamper AaFK ledet på et tidspunkt uten å vinne. */
  leadsNotWon: number;
  leadsNotWonMatchIds: string[];
  /** Poengene som gikk tapt i de kampene: 2 for uavgjort, 3 for tap. */
  pointsDroppedFromLead: number;
  /** Baklengsmål fra og med `lateMinute`. */
  concededLate: number;
  /** Poeng mindre enn stillingen før `lateMinute` ga, summert over kampene der sene mål kostet. */
  pointsLostLate: number;
  /** Poeng mer enn stillingen før `lateMinute` ga, summert over kampene der sene mål ga noe. */
  pointsGainedLate: number;
  scoredByPeriod: number[];
  concededByPeriod: number[];
}

const points = (a: number, o: number) => (a > o ? 3 : a === o ? 1 : 0);

export function loadSeasonFlow(db: DatabaseSync, season: number, lateMinute = 80): SeasonFlow {
  const matches = db.prepare(
    `SELECT match_id, aafk_score, opponent_score, result FROM matches
      WHERE season = ? AND competition_type = 'league' AND status = 'played' ORDER BY date`,
  ).all(season) as { match_id: string; aafk_score: number; opponent_score: number; result: string }[];
  const events = db.prepare(
    `SELECT minute, team FROM match_events
      WHERE match_id = ? AND event_type IN ('goal','penalty_goal','own_goal')
      ORDER BY minute, coalesce(stoppage, 0), event_index`,
  );
  const flow: SeasonFlow = {
    season, complete: matches.length > 0, matches: matches.length, leadsNotWon: 0, leadsNotWonMatchIds: [],
    pointsDroppedFromLead: 0, concededLate: 0, pointsLostLate: 0, pointsGainedLate: 0,
    scoredByPeriod: [0, 0, 0, 0, 0, 0], concededByPeriod: [0, 0, 0, 0, 0, 0],
  };
  for (const match of matches) {
    // Et selvmål står på laget som fikk målet.
    const goals = events.all(match.match_id) as { minute: number | null; team: string }[];
    let a = 0, o = 0, aBefore = 0, oBefore = 0, led = false;
    for (const goal of goals) {
      if (goal.minute === null) { flow.complete = false; continue; }
      const ours = goal.team === "aafk";
      if (ours) a += 1; else o += 1;
      if (a > o) led = true;
      const period = Math.min(5, Math.max(0, Math.floor((goal.minute - 1) / 15)));
      if (ours) flow.scoredByPeriod[period] += 1; else flow.concededByPeriod[period] += 1;
      if (goal.minute < lateMinute) { if (ours) aBefore += 1; else oBefore += 1; }
      else if (!ours) flow.concededLate += 1;
    }
    if (a !== match.aafk_score || o !== match.opponent_score) { flow.complete = false; continue; }
    if (led && match.result !== "S") {
      flow.leadsNotWon += 1;
      flow.leadsNotWonMatchIds.push(match.match_id);
      flow.pointsDroppedFromLead += match.result === "U" ? 2 : 3;
    }
    const change = points(a, o) - points(aBefore, oBefore);
    if (change < 0) flow.pointsLostLate -= change; else flow.pointsGainedLate += change;
  }
  return flow;
}

/** Sesongene i et tidsrom med seriekamper, også de som ikke er komplette. */
export function loadSeasonFlows(db: DatabaseSync, from: number, to: number, lateMinute = 80): SeasonFlow[] {
  const seasons = db.prepare(
    "SELECT DISTINCT season FROM matches WHERE competition_type = 'league' AND status = 'played' AND season BETWEEN ? AND ? ORDER BY season",
  ).all(from, to) as { season: number }[];
  return seasons.map((row) => loadSeasonFlow(db, row.season, lateMinute));
}

export interface SeasonXg { season: number; xgFor: number; xgAgainst: number; goalsFor: number; goalsAgainst: number; shotsFor: number | null; shotsAgainst: number | null; possession: number | null }

/** xG for sesongene der hver seriekamp har tallet. Summene rundes til én desimal. */
export function loadSeasonXg(db: DatabaseSync): SeasonXg[] {
  const rows = db.prepare(
    `SELECT season, count(*) AS n, count(aafk_xg) AS nx, count(aafk_shots) AS ns, count(aafk_possession) AS np,
            sum(aafk_xg) AS xf, sum(opponent_xg) AS xa, sum(aafk_score) AS gf, sum(opponent_score) AS ga,
            sum(aafk_shots) AS sf, sum(opponent_shots) AS sa, avg(aafk_possession) AS pos
       FROM matches WHERE competition_type = 'league' AND status = 'played' GROUP BY season HAVING n = nx ORDER BY season`,
  ).all() as { season: number; n: number; ns: number; np: number; xf: number; xa: number; gf: number; ga: number; sf: number; sa: number; pos: number }[];
  const one = (n: number) => Math.round(n * 10) / 10;
  return rows.map((r) => ({
    season: r.season, xgFor: one(r.xf), xgAgainst: one(r.xa), goalsFor: r.gf, goalsAgainst: r.ga,
    shotsFor: r.ns === r.n ? r.sf : null, shotsAgainst: r.ns === r.n ? r.sa : null, possession: r.np === r.n ? Math.round(r.pos) : null,
  }));
}

/**
 * Anslår spilleminuttene i seriekampene en sesong. Arkivet fører ikke minutter, så de regnes av
 * startoppstillingen, bytter og røde kort, med 90 minutter per kamp og uten tilleggstid. En innbytter
 * som kom inn i det 90. minutt, får ett minutt.
 */
function loadLeagueMinutes(db: DatabaseSync, personId: string, season: number, tier: number) {
  const apps = db.prepare(
    `SELECT a.match_id, a.role FROM core_appearances a JOIN matches m USING (match_id)
      WHERE a.person_id = ? AND a.season = ? AND m.competition_type = 'league' AND m.competition_tier = ? AND m.status = 'played'
      ORDER BY m.date`,
  ).all(personId, season, tier) as { match_id: string; role: string }[];
  const events = db.prepare(
    `SELECT minute, event_type, person_id, player_off_person_id FROM match_events
      WHERE match_id = ? AND team = 'aafk' AND (person_id = ? OR player_off_person_id = ?)`,
  );
  let minutes = 0, played = 0, goals = 0, penalties = 0;
  let lastMatch: string | null = null;
  for (const a of apps) {
    const ev = events.all(a.match_id, personId, personId) as { minute: number | null; event_type: string; person_id: string | null; player_off_person_id: string | null }[];
    const on = ev.find((e) => e.event_type === "substitution" && e.person_id === personId);
    const off = ev.find((e) => e.event_type === "substitution" && e.player_off_person_id === personId);
    const red = ev.find((e) => (e.event_type === "red_card" || e.event_type === "second_yellow_card") && e.person_id === personId);
    const start = a.role === "start" ? 0 : on?.minute ?? null;
    if (start === null) continue;
    const end = Math.min(off?.minute ?? 90, red?.minute ?? 90);
    minutes += Math.max(end - start, 1);
    played++;
    lastMatch = a.match_id;
    for (const e of ev) {
      if (e.person_id !== personId) continue;
      if (e.event_type === "goal") goals++;
      if (e.event_type === "penalty_goal") { goals++; penalties++; }
    }
  }
  return { played, minutes, goals, penalties, lastMatch };
}

// ---------------------------------------------------------------------------
// Kontrollene

/** Spillertallene fra spillersiden, gitt utenfra så testen og siden regner likt. */
export type PlayerTotalsFor = (personId: string) => { played: number; goals: number; first: number | null; last: number | null; seasons: number };

const dash = (s: string) => s.replace(/[–-]/g, "-");

/**
 * Kjører kontrollene og returnerer påstandene som ikke holder, med hva arkivet sier.
 * Kampomtalene (`lib/match-accounts.ts`) bruker de samme, så bare navnet og kontrollene trengs.
 */
export function runChecks(db: DatabaseSync, story: Pick<Story, "slug" | "checks">, playerTotals: PlayerTotalsFor): string[] {
  const failures: string[] = [];
  const fail = (check: StoryCheck, actual: string) => failures.push(`${story.slug}: «${check.claim}» – arkivet sier ${actual}`);
  for (const check of story.checks) {
    switch (check.kind) {
      case "match": {
        const [m] = loadStoryMatches(db, [check.match]);
        if (!m) { fail(check, "at kampen ikke finnes"); break; }
        if (check.score !== undefined && dash(check.score) !== `${m.aafkScore}-${m.opponentScore}`) fail(check, `${m.aafkScore}–${m.opponentScore}`);
        if (check.attendance !== undefined && check.attendance !== m.attendance) fail(check, `${m.attendance ?? "ingen"} tilskuere`);
        break;
      }
      case "matches": {
        const matches = loadStoryMatches(db, check.matchIds);
        const t = matchTotals(matches);
        if (matches.length !== check.matchIds.length) fail(check, `${matches.length} av ${check.matchIds.length} kamper`);
        if (check.record && check.record !== `${t.wins}-${t.draws}-${t.losses}`) fail(check, `${t.wins}-${t.draws}-${t.losses}`);
        if (check.goals && check.goals !== `${t.goalsFor}-${t.goalsAgainst}`) fail(check, `${t.goalsFor}-${t.goalsAgainst}`);
        break;
      }
      case "event": {
        const types = check.event === "goal" ? ["goal", "penalty_goal"] : [check.event];
        const row = db.prepare(
          `SELECT 1 FROM match_events WHERE match_id = ? AND person_id = ? AND minute = ? AND team = 'aafk'
             AND event_type IN (${types.map(() => "?").join(",")})`,
        ).get(check.match, check.personId, check.minute, ...types);
        if (!row) fail(check, "at hendelsen ikke står slik");
        break;
      }
      case "scorer": {
        const row = db.prepare(
          `SELECT count(*) AS n FROM match_events WHERE person_id = ? AND team = 'aafk' AND event_type IN ('goal','penalty_goal')
             AND match_id IN (${check.matchIds.map(() => "?").join(",")})`,
        ).get(check.personId, ...check.matchIds) as { n: number };
        if (row.n !== check.goals) fail(check, `${row.n} mål`);
        break;
      }
      case "appearance": {
        const row = db.prepare("SELECT role FROM core_appearances WHERE match_id = ? AND person_id = ?")
          .get(check.match, check.personId) as { role: string } | undefined;
        const role = row?.role ?? "absent";
        if (role !== check.role) fail(check, `rollen ${role}`);
        break;
      }
      case "player": {
        const t = playerTotals(check.personId);
        if (check.played !== undefined && t.played !== check.played) fail(check, `${t.played} kamper`);
        if (check.goals !== undefined && t.goals !== check.goals) fail(check, `${t.goals} mål`);
        if (check.first !== undefined && t.first !== check.first) fail(check, `første sesong ${t.first}`);
        if (check.last !== undefined && t.last !== check.last) fail(check, `siste sesong ${t.last}`);
        if (check.seasons !== undefined && t.seasons !== check.seasons) fail(check, `${t.seasons} sesonger`);
        break;
      }
      case "standing": {
        const row = db.prepare("SELECT position, points FROM standings WHERE season = ? AND club_id = ?")
          .get(check.season, check.club) as { position: number; points: number } | undefined;
        if (!row) { fail(check, "ingen tabellplass"); break; }
        if (check.position !== undefined && row.position !== check.position) fail(check, `${row.position}. plass`);
        if (check.points !== undefined && row.points !== check.points) fail(check, `${row.points} poeng`);
        break;
      }
      case "roundPosition": {
        const row = db.prepare("SELECT position FROM standings_progression WHERE season = ? AND round = ?")
          .get(check.season, check.round) as { position: number } | undefined;
        if (row?.position !== check.position) fail(check, row ? `${row.position}. plass` : "ingen plass etter den runden");
        break;
      }
      case "seasonAttendance": {
        const [row] = loadSeasonAttendance(db, check.season, check.season);
        if (row?.average !== check.average) fail(check, `snitt ${row?.average ?? "ukjent"}`);
        break;
      }
      case "averageAttendance": {
        const matches = loadStoryMatches(db, check.matchIds).filter((m) => m.attendance !== null);
        if (matches.length !== check.matchIds.length) { fail(check, "at noen av kampene mangler tilskuertall"); break; }
        const average = matches.reduce((sum, m) => sum + m.attendance!, 0) / matches.length;
        if ((check.min !== undefined && average < check.min) || (check.max !== undefined && average > check.max)) fail(check, `snitt ${Math.round(average)}`);
        break;
      }
      case "seasonGoals": {
        const row = db.prepare(
          `SELECT count(*) AS n FROM match_events e JOIN matches m USING (match_id)
            WHERE e.person_id = ? AND m.season = ? AND m.competition_type = 'league' AND e.team = 'aafk'
              AND e.event_type IN ('goal','penalty_goal')`,
        ).get(check.personId, check.season) as { n: number };
        if (row.n !== check.goals) fail(check, `${row.n} seriemål`);
        break;
      }
      case "tierSeasons": {
        const rows = db.prepare(
          "SELECT season FROM seasons WHERE competition_type = 'league' AND competition_tier = ? AND season BETWEEN ? AND ? ORDER BY season",
        ).all(check.tier, check.from, check.to) as { season: number }[];
        const actual = rows.map((r) => r.season);
        if (actual.join(",") !== check.seasons.join(",")) fail(check, `sesongene ${actual.join(", ") || "ingen"}`);
        break;
      }
      case "homeAttendanceRank": {
        const rows = db.prepare(
          `SELECT match_id FROM matches WHERE is_home = 1 AND season >= ? AND season < ? AND attendance IS NOT NULL
            ORDER BY attendance DESC LIMIT ?`,
        ).all(check.from ?? 0, check.before, check.rank + 5) as { match_id: string }[];
        const index = rows.findIndex((r) => r.match_id === check.match);
        if (index + 1 !== check.rank) fail(check, index < 0 ? "at kampen ikke er blant de største" : `plass ${index + 1}`);
        break;
      }
      case "scoredTogether": {
        const row = db.prepare(
          `SELECT count(*) AS n FROM (
             SELECT e.match_id FROM match_events e JOIN matches m USING (match_id)
              WHERE m.season = ? AND m.competition_type = 'league' AND e.team = 'aafk'
                AND e.event_type IN ('goal','penalty_goal') AND e.person_id IN (${check.personIds.map(() => "?").join(",")})
              GROUP BY e.match_id HAVING count(DISTINCT e.person_id) = ?)`,
        ).get(check.season, ...check.personIds, check.personIds.length) as { n: number };
        if (row.n !== check.matches) fail(check, `${row.n} kamper`);
        break;
      }
      case "bestSeasonGoals": {
        const row = db.prepare(
          `SELECT m.season, e.person_id, count(*) AS n FROM match_events e JOIN matches m USING (match_id)
            WHERE m.season >= ? AND m.season <= ? AND m.season <> ? AND m.competition_type = 'league' AND e.team = 'aafk'
              AND e.event_type IN ('goal','penalty_goal') AND e.person_id IS NOT NULL
            GROUP BY m.season, e.person_id ORDER BY n DESC LIMIT 1`,
        ).get(check.from, check.to ?? 9999, check.except) as { season: number; person_id: string; n: number } | undefined;
        if (row && row.n > check.max) fail(check, `${row.person_id} med ${row.n} i ${row.season}`);
        break;
      }
      case "seasonLeagueGoals": {
        const rows = db.prepare(
          `SELECT season, sum(aafk_score) AS gf, sum(opponent_score) AS ga FROM matches
            WHERE competition_type = 'league' AND (? IS NULL OR competition_tier = ?) GROUP BY season ORDER BY gf DESC`,
        ).all(check.tier ?? null, check.tier ?? null) as { season: number; gf: number; ga: number }[];
        const index = rows.findIndex((r) => r.season === check.season);
        const row = rows[index];
        if (!row) { fail(check, "ingen seriekamper"); break; }
        if (row.gf !== check.goalsFor) fail(check, `${row.gf} mål for`);
        if (check.goalsAgainst !== undefined && row.ga !== check.goalsAgainst) fail(check, `${row.ga} mål imot`);
        if (check.rank !== undefined && index + 1 !== check.rank) fail(check, `plass ${index + 1} blant sesongene`);
        break;
      }
      case "leagueScoringRate": {
        const rows = db.prepare(
          `WITH lm AS (SELECT match_id, season FROM matches
                        WHERE competition_type = 'league' AND competition_tier = ? AND status = 'played'),
                g AS (SELECT e.person_id, lm.season, count(*) AS goals, sum(e.event_type = 'penalty_goal') AS pens
                        FROM match_events e JOIN lm USING (match_id)
                       WHERE e.team = 'aafk' AND e.event_type IN ('goal','penalty_goal') AND e.person_id IS NOT NULL
                       GROUP BY e.person_id, lm.season HAVING count(*) >= ?)
           SELECT g.person_id, g.season, g.goals, g.pens,
                  (SELECT count(*) FROM core_appearances a JOIN lm USING (match_id)
                    WHERE a.person_id = g.person_id AND lm.season = g.season
                      AND (a.role = 'start' OR EXISTS (SELECT 1 FROM match_events x WHERE x.match_id = a.match_id
                           AND x.person_id = a.person_id))) AS played
             FROM g`,
        ).all(check.tier, check.minGoals) as { person_id: string; season: number; goals: number; pens: number; played: number }[];
        rows.sort((a, b) => b.goals / Math.max(b.played, 1) - a.goals / Math.max(a.played, 1));
        const index = rows.findIndex((r) => r.person_id === check.personId && r.season === check.season);
        const row = rows[index];
        if (!row) { fail(check, `at spilleren ikke har ${check.minGoals} seriemål den sesongen`); break; }
        if (row.goals !== check.goals) fail(check, `${row.goals} seriemål`);
        if (row.played !== check.played) fail(check, `${row.played} seriekamper`);
        if (check.penalties !== undefined && row.pens !== check.penalties) fail(check, `${row.pens} straffemål`);
        if (index + 1 !== check.rank) fail(check, `plass ${index + 1} (${rows.slice(0, 3).map((r) => `${r.person_id} ${r.season}`).join(", ")})`);
        break;
      }
      case "seasonFlow": {
        const flow = loadSeasonFlow(db, check.season);
        if (!flow.complete) { fail(check, "at målminuttene ikke er komplette"); break; }
        if (flow[check.metric] !== check.value) fail(check, `${flow[check.metric]}`);
        if (check.rank !== undefined || check.seasons !== undefined) {
          const flows = loadSeasonFlows(db, check.from ?? 0, check.to ?? 9999).filter((f) => f.complete);
          if (check.seasons !== undefined && flows.length !== check.seasons) fail(check, `${flows.length} komplette sesonger`);
          if (check.rank !== undefined) {
            const greater = flows.filter((f) => f[check.metric] > flow[check.metric]).length;
            const tied = flows.filter((f) => f.season !== check.season && f[check.metric] === flow[check.metric]);
            if (greater + 1 !== check.rank) fail(check, `plass ${greater + 1}`);
            else if (check.rank === 1 && tied.length > 0) fail(check, `delt førsteplass med ${tied.map((f) => f.season).join(", ")}`);
          }
        }
        break;
      }
      case "goalPeriod": {
        const flow = loadSeasonFlow(db, check.season);
        const i = check.period - 1;
        if (check.scored !== undefined && flow.scoredByPeriod[i] !== check.scored) fail(check, `${flow.scoredByPeriod[i]} scoret`);
        if (check.conceded !== undefined && flow.concededByPeriod[i] !== check.conceded) fail(check, `${flow.concededByPeriod[i]} sluppet inn`);
        break;
      }
      case "tableRank": {
        const column = check.field === "goalsFor" ? "goals_for" : "goals_against";
        const rows = db.prepare(`SELECT club_id, ${column} AS v FROM standings WHERE season = ?`).all(check.season) as { club_id: string; v: number }[];
        const row = rows.find((r) => r.club_id === check.club);
        if (!row) { fail(check, "ingen tabellrad"); break; }
        if (row.v !== check.value) fail(check, `${row.v}`);
        const rank = rows.filter((r) => r.v > row.v).length + 1;
        if (rank !== check.rank) fail(check, `plass ${rank}`);
        else if (rank === 1 && rows.some((r) => r.club_id !== check.club && r.v === row.v)) fail(check, "delt førsteplass");
        break;
      }
      case "seasonRank": {
        const column = check.field === "goalsFor" ? "goals_for" : "goals_against";
        const rows = db.prepare(
          `SELECT season, ${column} AS v FROM seasons WHERE competition_type = 'league'
             AND (? IS NULL OR relegated = ?) AND (? IS NULL OR competition_tier = ?)`,
        ).all(check.relegated === undefined ? null : Number(check.relegated), check.relegated === undefined ? null : Number(check.relegated),
          check.tier ?? null, check.tier ?? null) as { season: number; v: number | null }[];
        const row = rows.find((r) => r.season === check.season);
        if (!row || row.v === null) { fail(check, "ingen sesongrad"); break; }
        const rank = rows.filter((r) => (r.v ?? -1) > row.v!).length + 1;
        if (rank !== check.rank) fail(check, `plass ${rank}`);
        break;
      }
      case "seasonXg": {
        // Teksten er skrevet da sesongen var over. En ny sesong med xG gjør ikke «av fire» galt.
        const all = loadSeasonXg(db).filter((r) => r.season <= check.season);
        const row = all.find((r) => r.season === check.season);
        if (!row) { fail(check, "at sesongen mangler xG"); break; }
        if (row.xgFor !== check.xgFor) fail(check, `xG for ${row.xgFor}`);
        if (row.xgAgainst !== check.xgAgainst) fail(check, `xG mot ${row.xgAgainst}`);
        if (check.shotsFor !== undefined && row.shotsFor !== check.shotsFor) fail(check, `${row.shotsFor} skudd`);
        if (check.shotsAgainst !== undefined && row.shotsAgainst !== check.shotsAgainst) fail(check, `${row.shotsAgainst} skudd mot`);
        if (check.possession !== undefined && row.possession !== check.possession) fail(check, `${row.possession} % ballbesittelse`);
        if (check.seasons !== undefined && all.length !== check.seasons) fail(check, `${all.length} sesonger med xG`);
        if (check.xgAgainstRank !== undefined) {
          const rank = all.filter((r) => r.xgAgainst > row.xgAgainst).length + 1;
          if (rank !== check.xgAgainstRank) fail(check, `plass ${rank} på xG mot`);
        }
        break;
      }
      case "leagueMinutes": {
        const m = loadLeagueMinutes(db, check.personId, check.season, check.tier);
        if (m.minutes !== check.minutes) fail(check, `${m.minutes} minutter`);
        if (check.perGoal !== undefined && Math.round(m.minutes / m.goals) !== check.perGoal) fail(check, `${Math.round(m.minutes / m.goals)} minutter per mål`);
        const npg = m.goals - m.penalties;
        if (check.perNonPenaltyGoal !== undefined && Math.round(m.minutes / npg) !== check.perNonPenaltyGoal) fail(check, `${Math.round(m.minutes / npg)} minutter per mål uten straffer`);
        if (check.lastMatch !== undefined && m.lastMatch !== check.lastMatch) fail(check, `siste seriekamp ${m.lastMatch}`);
        break;
      }
      case "noLossAfter": {
        const row = db.prepare("SELECT match_id FROM matches WHERE season = ? AND date > ? AND result = 'T' AND decided_on_penalties = 0 LIMIT 1")
          .get(check.season, check.after) as { match_id: string } | undefined;
        if (row) fail(check, `tap i ${row.match_id}`);
        break;
      }
    }
  }
  return failures;
}
