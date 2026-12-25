import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { parseArchiveYaml } from "@aafkstats/schema/yaml";
import { runningScores, type ScoringEvent } from "./running-score";
import { checkSchema, parseInline, runChecks, type PlayerTotalsFor, type StoryCheck } from "./stories";

/**
 * Kampomtalene: kampen fortalt med arkivets egne ord.
 *
 * Teksten skrives for hånd i `content/kampomtaler/`, én fil per kamp, ut fra det
 * arkivet vet om kampen: mål, kort, bytter, oppstillinger, tilskuere og tabell.
 * Ingen setninger hentes fra avisene. Hver påstand har en kontroll i `checks` som
 * testen kjører mot hele arkivet, så teksten ikke blir stående med feil når
 * dataene rettes.
 *
 * Reglene for hvordan en omtale skrives står i `content/kampomtaler/README.md`.
 */

/** Lagets mål først, som i resten av arkivet: «2-1» er 2 til AaFK. */
const ownScore = z.string().regex(/^\d+-\d+$/);

/**
 * Kontrollene som gjelder kampen selv. Historienes kontroller kjenner bare AaFKs
 * spillere og sluttresultatet, mens en omtale også må kunne si hvem som scoret
 * for motstanderen, hva det sto til pause, og hvem som bommet på straffe.
 */
const ownCheckSchema = z.discriminatedUnion("kind", [
  /**
   * Noe som skjedde i kampen, eller i en annen kamp teksten nevner (`match`).
   * AaFKs spiller står med ID, motstanderens med navn.
   */
  z.object({
    kind: z.literal("moment"), claim: z.string(), match: z.string().optional(),
    /** `null` når kilden ikke oppgir minuttet. */
    minute: z.number().int().nullable(),
    event: z.enum(["goal", "penalty_goal", "own_goal", "missed_penalty", "yellow_card", "red_card", "substitution"]),
    /** Laget hendelsen står på. Et selvmål står på laget som fikk målet. */
    team: z.enum(["aafk", "opponent"]).default("aafk"),
    personId: z.string().optional(), player: z.string().optional(),
    assist: z.string().optional(), off: z.string().optional(),
    /** Stillingen etter målet. */
    score: ownScore.optional(),
  }).strict(),
  z.object({
    kind: z.literal("facts"), claim: z.string(),
    halfTime: ownScore.optional(), fullTime: ownScore.optional(), final: ownScore.optional(), shootout: ownScore.optional(),
    attendance: z.number().int().optional(), venue: z.string().optional(),
    stage: z.string().optional(), round: z.number().int().optional(),
    shotsOnTarget: ownScore.optional(), possession: ownScore.optional(),
  }).strict(),
  /** Ett spark i straffesparkkonkurransen, nummerert fra 1 slik de ble tatt. */
  z.object({
    kind: z.literal("kick"), claim: z.string(), number: z.number().int(), team: z.enum(["aafk", "opponent"]),
    player: z.string(), outcome: z.enum(["scored", "saved", "missed"]), last: z.boolean().optional(),
  }).strict(),
  /** Hvor mange av sparkene som ikke gikk i mål. */
  z.object({ kind: z.literal("kicksNotScored"), claim: z.string(), count: z.number().int() }).strict(),
  /** En rad i sluttabellen. `team` er klubb-ID-en, eller lagnavnet der raden ikke er koblet til en klubb. */
  z.object({
    kind: z.literal("table"), claim: z.string(), season: z.number().int(), team: z.string(), position: z.number().int().optional(),
    points: z.number().int().optional(), goalDifference: z.number().int().optional(),
    outcome: z.enum(["promoted", "relegated", "playoff", "none"]).optional(),
  }).strict(),
  /** Tabellen etter en runde, slik kilden har ført den. `competition` trengs når kampen selv ikke var i serien. */
  z.object({
    kind: z.literal("tableAfterRound"), claim: z.string(), competition: z.string().optional(), round: z.number().int(),
    position: z.number().int().optional(), points: z.number().int().optional(),
  }).strict(),
  /**
   * Poengene begge lagene hadde før siste serierunde: sluttabellen minus det kampen
   * ga. Gjelder bare når dette er siste runde for begge.
   */
  z.object({
    kind: z.literal("pointsBeforeLastRound"), claim: z.string(), aafk: z.number().int(), opponent: z.number().int(), team: z.string(),
  }).strict(),
  /** AaFKs seiersmargin er større enn i alle tidligere kamper av samme slag. */
  z.object({ kind: z.literal("largestWinSoFar"), claim: z.string(), margin: z.number().int() }).strict(),
  /** Ingen AaFK-kamp av samme slag har større seiersmargin, heller ikke senere. */
  z.object({ kind: z.literal("largestWinOfType"), claim: z.string(), margin: z.number().int() }).strict(),
  /** Kampen, eller `match`, er AaFKs første på dette stadiet i denne typen turnering. */
  z.object({ kind: z.literal("firstAtStage"), claim: z.string(), stage: z.string(), match: z.string().optional() }).strict(),
  /** Alle AaFKs kamper på dette stadiet, fra den første til den siste i `matchIds`. */
  z.object({ kind: z.literal("stageMatches"), claim: z.string(), stage: z.string(), matchIds: z.array(z.string()).min(1) }).strict(),
  /** Neste AaFK-kamp på dette stadiet i samme type turnering, etter denne. */
  z.object({ kind: z.literal("nextAtStage"), claim: z.string(), stage: z.string(), match: z.string() }).strict(),
  /** AaFKs seier nummer `count` på dette stadiet, i denne kampen eller i `match`. Seire på straffer teller. */
  z.object({ kind: z.literal("winsAtStage"), claim: z.string(), stage: z.string(), count: z.number().int(), match: z.string().optional() }).strict(),
  /** Kampen er AaFKs første i denne typen turnering, for eksempel i Europa. */
  z.object({ kind: z.literal("firstOfType"), claim: z.string(), type: z.string() }).strict(),
  /** Alle sesongene AaFK har spilt i denne typen turnering, til og med kampens egen. */
  z.object({ kind: z.literal("typeSeasons"), claim: z.string(), type: z.string(), seasons: z.array(z.number().int()).min(1) }).strict(),
  /** AaFK vant kampen, og hadde aldri vunnet i denne turneringen før. `winless` er antall kamper uten seier. */
  z.object({ kind: z.literal("firstWinInCompetition"), claim: z.string(), competition: z.string(), winless: z.number().int() }).strict(),
  /** Kampen er den første arkivet har på et stadion, og `match` er den siste på et annet. */
  z.object({ kind: z.literal("firstAtVenue"), claim: z.string(), venue: z.string() }).strict(),
  z.object({ kind: z.literal("lastAtVenue"), claim: z.string(), venue: z.string(), match: z.string() }).strict(),
  /** Ingen annen seriekamp på nivået har så mange AaFK-mål, verken før eller etter. */
  z.object({ kind: z.literal("mostGoalsAtTier"), claim: z.string(), tier: z.number().int(), goals: z.number().int() }).strict(),
  /** Ingen tidligere kamp hadde så mange tilskuere, og `until` er den første med flere. `venue` gjelder ett stadion. */
  z.object({ kind: z.literal("attendanceRecordUntil"), claim: z.string(), until: z.string(), venue: z.string().optional() }).strict(),
  /** Ingen annen AaFK-kamp i arkivet har endt med dette resultatet. */
  z.object({ kind: z.literal("onlyResult"), claim: z.string(), score: ownScore }).strict(),
  /** Dager fra en annen kamp til denne. Negativt når den andre kom etterpå. */
  z.object({ kind: z.literal("daysSince"), claim: z.string(), match: z.string(), days: z.number().int() }).strict(),
  /** Alle AaFK-spillerne som startet både her og i `match`, og ingen andre. */
  z.object({ kind: z.literal("startedBoth"), claim: z.string(), match: z.string(), personIds: z.array(z.string()) }).strict(),
  /** En kilde sier noe annet enn arkivet, og kampen har det som konflikt. */
  z.object({ kind: z.literal("disagreement"), claim: z.string(), field: z.string(), value: z.string() }).strict(),
  /** Kampen er den første av to mot samme lag, og `second` er returen. */
  z.object({ kind: z.literal("firstLeg"), claim: z.string(), second: z.string() }).strict(),
  /** En kamp teksten nevner, gikk til ekstraomganger. */
  z.object({ kind: z.literal("afterExtraTime"), claim: z.string(), match: z.string() }).strict(),
  /** Noe en bok eller årsrapport forteller, og som arkivet har som observasjon. */
  z.object({ kind: z.literal("observation"), claim: z.string(), id: z.string(), contains: z.array(z.string().min(1)).min(1) }).strict(),
]);

const anyCheckSchema = z.discriminatedUnion("kind", [...ownCheckSchema.options, ...checkSchema.options]);

const sourceSchema = z.union([
  /** En kilde kampen selv viser til. Adressen må stå på kampen, så lista ikke sier mer enn dataene. */
  z.object({ name: z.string().min(1), url: z.string().url() }).strict(),
  /** En bok eller årsrapport fra kilderegisteret. */
  z.object({ name: z.string().min(1), sourceId: z.string().min(1), pages: z.string().optional() }).strict(),
]);

const accountSchema = z.object({
  match: z.string().min(1),
  title: z.string().min(1).max(60),
  paragraphs: z.array(z.string().min(1)).min(1).max(5),
  /** Det arkivet mangler om kampen, når teksten ellers ville sett ut som den fortalte alt. */
  gap: z.string().optional(),
  sources: z.array(sourceSchema).min(1),
  checks: z.array(anyCheckSchema).min(1),
}).strict();

export type MatchAccount = z.infer<typeof accountSchema>;
type OwnCheck = z.infer<typeof ownCheckSchema>;

/** `content/kampomtaler/`, enten bygget kjører fra apps/web eller fra roten. */
function accountsDir(): string {
  const candidates = [resolve(process.cwd(), "content/kampomtaler"), resolve(process.cwd(), "apps/web/content/kampomtaler")];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0]!;
}

function readAccount(path: string, file: string): MatchAccount {
  const parsed = accountSchema.safeParse(parseArchiveYaml(readFileSync(path, "utf8")));
  if (!parsed.success) throw new Error(`${file}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  if (`${parsed.data.match}.yaml` !== file) throw new Error(`${file}: filnavnet skal være kampens ID + .yaml.`);
  return parsed.data;
}

/** Alle omtalene, nyeste kamp først. */
export function loadMatchAccounts(dir = accountsDir()): MatchAccount[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => readAccount(join(dir, file), file))
    .sort((a, b) => b.match.localeCompare(a.match));
}

/** Omtalen av én kamp. De fleste kampene har ingen, og da leses ingen fil. */
export function getMatchAccount(matchId: string, dir = accountsDir()): MatchAccount | undefined {
  const file = `${matchId}.yaml`;
  const path = join(dir, file);
  return existsSync(path) ? readAccount(path, file) : undefined;
}

/** Teksten slik den leses: uten lenkeadresser og med ett mellomrom mellom ordene. */
export function plainAccountText(account: MatchAccount): string {
  return [account.title, ...account.paragraphs, ...(account.gap ? [account.gap] : [])]
    .map((text) => parseInline(text).map((part) => part.text).join("").replace(/\s+/g, " ").trim())
    .join("\n");
}

/** Lenkene i teksten, med ordene de står på. */
export function accountLinks(account: MatchAccount): { text: string; href: string }[] {
  return [...account.paragraphs, ...(account.gap ? [account.gap] : [])]
    .flatMap((text) => parseInline(text.replace(/\s+/g, " ")))
    .flatMap((part) => (part.href ? [{ text: part.text, href: part.href }] : []));
}

/**
 * Ordene som må ha dekning i en kontroll: tall, med siffer eller bokstaver, og
 * ord som sier at noe er størst, først eller det eneste. «En» og «ett» er
 * utelatt, for de er nesten alltid artikler.
 */
const NEEDS_COVER = /\d+|(?<!\p{L})(?:to|tre|fire|fem|seks|sju|åtte|ni|ti|elleve|tolv|tretten|fjorten|femten|seksten|sytten|atten|nitten|tjue|første|tredje|fjerde|femte|eneste|største|høyeste|flest|flere enn|aldri)(?!\p{L})/giu;

/**
 * Tall og superlativer i teksten som ingen kontroll dekker, og påstander som
 * ikke står i teksten. Begge deler betyr at teksten og kontrollene har glidd fra
 * hverandre: da kan en setning være feil uten at testen merker det.
 */
export function uncoveredClaims(account: MatchAccount): string[] {
  const text = plainAccountText(account);
  const problems: string[] = [];
  const covered: [number, number][] = [];
  for (const { claim } of account.checks) {
    const at = text.indexOf(claim);
    if (at < 0) problems.push(`${account.match}: påstanden «${claim}» står ikke i teksten`);
    for (let i = at; i >= 0; i = text.indexOf(claim, i + 1)) covered.push([i, i + claim.length]);
  }
  for (const match of text.matchAll(NEEDS_COVER)) {
    const end = match.index + match[0].length;
    if (!covered.some(([from, to]) => from <= match.index && end <= to)) {
      const around = text.slice(Math.max(0, match.index - 25), end + 25).replace(/\n/g, " ");
      problems.push(`${account.match}: «${match[0]}» i «…${around}…» har ingen kontroll`);
    }
  }
  return problems;
}

const OWN_KINDS = new Set<string>(ownCheckSchema.options.map((option) => option.shape.kind.value));
const isOwn = (check: MatchAccount["checks"][number]): check is OwnCheck => OWN_KINDS.has(check.kind);

interface MatchRow {
  match_id: string; opponent_club_id: string; after_extra_time: number;
  season: number; date: string; competition_id: string; competition_type: string; competition_tier: number | null; round: number | null; is_home: number;
  aafk_score: number; opponent_score: number;
  aafk_half_time_score: number | null; opponent_half_time_score: number | null;
  aafk_full_time_score: number | null; opponent_full_time_score: number | null;
  aafk_penalties: number | null; opponent_penalties: number | null; won_on_penalties: number | null;
  attendance: number | null; venue: string | null; stage: string | null;
  aafk_shots_on_target: number | null; opponent_shots_on_target: number | null;
  aafk_possession: number | null; opponent_possession: number | null;
}
interface EventRow {
  event_index: number; minute: number | null; event_type: string; team: "aafk" | "opponent"; player: string | null;
  person_id: string | null; assist_person_id: string | null; player_off_person_id: string | null;
}
interface TableRow {
  position: number; points: number; goal_difference: number; outcome: string | null; played: number;
}

/** Stillingen etter hver hendelse, med AaFKs mål først uansett hvem som var hjemme. */
function scoresAfter(events: EventRow[], match: MatchRow): (string | null)[] {
  const asHome: ScoringEvent[] = events.map((event) => ({
    type: event.event_type, team: event.team === "aafk" ? "home" : "away", ...(event.minute === null ? {} : { minute: event.minute }),
  }));
  return runningScores(asHome, match.aafk_score, match.opponent_score).map((score) => score?.replace("–", "-") ?? null);
}

/** Kjører kontrollene og returnerer påstandene som ikke holder, med hva arkivet sier. */
export function runAccountChecks(db: DatabaseSync, account: MatchAccount, playerTotals: PlayerTotalsFor): string[] {
  const failures: string[] = [];
  const findMatch = (id: string) => db.prepare("SELECT * FROM matches WHERE match_id = ?").get(id) as unknown as MatchRow | undefined;
  const match = findMatch(account.match);
  if (!match) return [`${account.match}: kampen finnes ikke`];

  const eventsOf = (row: MatchRow) => {
    const events = db.prepare("SELECT * FROM match_events WHERE match_id = ? ORDER BY event_index").all(row.match_id) as unknown as EventRow[];
    return { events, after: scoresAfter(events, row) };
  };
  const tableRow = (season: number, team: string) =>
    db.prepare("SELECT * FROM standings WHERE season = ? AND (club_id = ? OR team = ?)").get(season, team, team) as unknown as TableRow | undefined;

  const shared: StoryCheck[] = [];
  for (const check of account.checks) {
    if (!isOwn(check)) { shared.push(check); continue; }
    const fail = (actual: string) => failures.push(`${account.match}: «${check.claim}» – arkivet sier ${actual}`);
    /** Sammenligner bare det kontrollen oppgir. */
    const expect = (wanted: string | number | undefined, actual: string | number | null, what: string) => {
      if (wanted !== undefined && wanted !== actual) fail(`${what} ${actual ?? "ukjent"}`);
    };
    switch (check.kind) {
      case "moment": {
        const played = check.match === undefined ? match : findMatch(check.match);
        if (!played) { fail(`at ${check.match} ikke finnes`); break; }
        const { events, after } = eventsOf(played);
        const index = events.findIndex((event, i) =>
          event.minute === check.minute && event.event_type === check.event && event.team === check.team
          && (check.personId === undefined || event.person_id === check.personId)
          && (check.player === undefined || event.player === check.player)
          && (check.assist === undefined || event.assist_person_id === check.assist)
          && (check.off === undefined || event.player_off_person_id === check.off)
          && (check.score === undefined || after[i] === check.score));
        if (index >= 0) break;
        const same = events.flatMap((event, i) => (event.event_type === check.event && event.team === check.team
          ? [`${event.minute ?? "?"}′ ${event.player ?? "ukjent"}${after[i] ? ` ${after[i]}` : ""}`] : []));
        fail(same.length > 0 ? same.join(", ") : "at kampen ikke har noen slik hendelse");
        break;
      }
      case "facts": {
        const pair = (own: number | null, theirs: number | null) => (own === null || theirs === null ? null : `${own}-${theirs}`);
        expect(check.halfTime, pair(match.aafk_half_time_score, match.opponent_half_time_score), "pause");
        expect(check.fullTime, pair(match.aafk_full_time_score, match.opponent_full_time_score), "etter ordinær tid");
        expect(check.final, pair(match.aafk_score, match.opponent_score), "sluttresultat");
        expect(check.shootout, pair(match.aafk_penalties, match.opponent_penalties), "straffer");
        expect(check.attendance, match.attendance, "tilskuere");
        expect(check.venue, match.venue, "stadion");
        expect(check.stage, match.stage, "stadium");
        expect(check.round, match.round, "runde");
        expect(check.shotsOnTarget, pair(match.aafk_shots_on_target, match.opponent_shots_on_target), "skudd på mål");
        expect(check.possession, pair(match.aafk_possession, match.opponent_possession), "ballbesittelse");
        break;
      }
      case "kick": {
        const kicks = db.prepare("SELECT kick_number, team, player, outcome FROM shootout_kicks WHERE match_id = ? ORDER BY kick_number")
          .all(account.match) as { kick_number: number; team: string; player: string; outcome: string }[];
        const kick = kicks.find((row) => row.kick_number === check.number);
        if (!kick) { fail("at sparket ikke finnes"); break; }
        if (kick.team !== check.team || kick.player !== check.player || kick.outcome !== check.outcome) {
          fail(`${kick.team} ${kick.player} ${kick.outcome}`);
        }
        if (check.last && kicks.at(-1) !== kick) fail("at det kom flere spark");
        break;
      }
      case "kicksNotScored": {
        const row = db.prepare("SELECT count(*) AS n FROM shootout_kicks WHERE match_id = ? AND outcome <> 'scored'").get(account.match) as { n: number };
        expect(check.count, row.n, "spark uten mål");
        break;
      }
      case "table": {
        const row = tableRow(check.season, check.team);
        if (!row) { fail("ingen tabellrad"); break; }
        expect(check.position, row.position, "plass");
        expect(check.points, row.points, "poeng");
        expect(check.goalDifference, row.goal_difference, "målforskjell");
        expect(check.outcome, row.outcome, "utfall");
        break;
      }
      case "tableAfterRound": {
        const row = db.prepare("SELECT position, points FROM standings_progression WHERE competition_id = ? AND season = ? AND round = ?")
          .get(check.competition ?? match.competition_id, match.season, check.round) as { position: number; points: number } | undefined;
        if (!row) { fail("ingen tabell etter runden"); break; }
        expect(check.position, row.position, "plass");
        expect(check.points, row.points, "poeng");
        break;
      }
      case "pointsBeforeLastRound": {
        const own = tableRow(match.season, "aalesunds-fk");
        const theirs = tableRow(match.season, check.team);
        if (!own || !theirs) { fail("ingen tabellrad"); break; }
        const later = db.prepare("SELECT 1 FROM matches WHERE season = ? AND competition_id = ? AND date > ?").get(match.season, match.competition_id, match.date);
        if (later || match.round !== own.played || own.played !== theirs.played) { fail("at dette ikke var siste runde for begge"); break; }
        const won = match.aafk_score > match.opponent_score;
        const drew = match.aafk_score === match.opponent_score;
        expect(check.aafk, own.points - (won ? 3 : drew ? 1 : 0), "poeng for AaFK");
        expect(check.opponent, theirs.points - (won ? 0 : drew ? 1 : 3), "poeng for motstanderen");
        break;
      }
      case "largestWinSoFar": {
        expect(check.margin, match.aafk_score - match.opponent_score, "margin");
        const row = db.prepare("SELECT max(aafk_score - opponent_score) AS best FROM matches WHERE competition_type = ? AND date < ?")
          .get(match.competition_type, match.date) as { best: number | null };
        if (row.best !== null && row.best >= check.margin) fail(`en tidligere seier med ${row.best}`);
        break;
      }
      case "largestWinOfType": {
        expect(check.margin, match.aafk_score - match.opponent_score, "margin");
        const row = db.prepare("SELECT match_id FROM matches WHERE competition_type = ? AND aafk_score - opponent_score >= ? AND match_id <> ? LIMIT 1")
          .get(match.competition_type, check.margin, match.match_id) as { match_id: string } | undefined;
        if (row) fail(`en like stor seier i ${row.match_id}`);
        break;
      }
      case "firstAtStage": {
        const played = check.match === undefined ? match : findMatch(check.match);
        if (!played) { fail(`at ${check.match} ikke finnes`); break; }
        expect(check.stage, played.stage, "stadium");
        const row = db.prepare("SELECT match_id FROM matches WHERE competition_type = ? AND stage = ? AND date < ? LIMIT 1")
          .get(played.competition_type, check.stage, played.date) as { match_id: string } | undefined;
        if (row) fail(`${row.match_id} før den`);
        break;
      }
      case "stageMatches": {
        const last = findMatch(check.matchIds.at(-1)!);
        const rows = db.prepare("SELECT match_id FROM matches WHERE competition_type = ? AND stage = ? AND date <= ? ORDER BY date")
          .all(match.competition_type, check.stage, last?.date ?? "") as { match_id: string }[];
        const actual = rows.map((row) => row.match_id).join(", ");
        if (actual !== check.matchIds.join(", ")) fail(actual || "ingen");
        break;
      }
      case "nextAtStage": {
        const row = db.prepare("SELECT match_id FROM matches WHERE competition_type = ? AND stage = ? AND date > ? ORDER BY date LIMIT 1")
          .get(match.competition_type, check.stage, match.date) as { match_id: string } | undefined;
        expect(check.match, row?.match_id ?? null, "neste kamp");
        break;
      }
      case "winsAtStage": {
        const played = check.match === undefined ? match : findMatch(check.match);
        if (!played) { fail(`at ${check.match} ikke finnes`); break; }
        expect(check.stage, played.stage, "stadium");
        const row = db.prepare(
          `SELECT count(*) AS n FROM matches WHERE competition_type = ? AND stage = ? AND date <= ?
            AND (aafk_score > opponent_score OR won_on_penalties = 1)`,
        ).get(played.competition_type, check.stage, played.date) as { n: number };
        expect(check.count, row.n, "seire");
        if (played.aafk_score <= played.opponent_score && !played.won_on_penalties) fail("at kampen ikke ble vunnet");
        break;
      }
      case "firstOfType": {
        expect(check.type, match.competition_type, "turneringstype");
        const row = db.prepare("SELECT match_id FROM matches WHERE competition_type = ? AND date < ? LIMIT 1")
          .get(check.type, match.date) as { match_id: string } | undefined;
        if (row) fail(`${row.match_id} før den`);
        break;
      }
      case "typeSeasons": {
        const rows = db.prepare("SELECT DISTINCT season FROM matches WHERE competition_type = ? AND season <= ? ORDER BY season")
          .all(check.type, match.season) as { season: number }[];
        const actual = rows.map((row) => row.season).join(", ");
        if (match.competition_type !== check.type || actual !== check.seasons.join(", ")) fail(actual || "ingen");
        break;
      }
      case "firstWinInCompetition": {
        expect(check.competition, match.competition_id, "turnering");
        const row = db.prepare(
          "SELECT COUNT(*) AS n, COALESCE(SUM(aafk_score > opponent_score), 0) AS wins FROM matches WHERE competition_id = ? AND date < ? AND aafk_score IS NOT NULL",
        ).get(check.competition, match.date) as { n: number; wins: number };
        if (row.wins > 0) fail(`${row.wins} seire før den`);
        expect(check.winless, row.n, "kamper uten seier");
        if (match.aafk_score <= match.opponent_score) fail("at kampen ikke ble vunnet");
        break;
      }
      case "firstAtVenue": {
        expect(check.venue, match.venue, "stadion");
        const row = db.prepare("SELECT match_id FROM matches WHERE venue = ? AND date < ? LIMIT 1").get(check.venue, match.date) as { match_id: string } | undefined;
        if (row) fail(`${row.match_id} før den`);
        break;
      }
      case "lastAtVenue": {
        const other = findMatch(check.match);
        expect(check.venue, other?.venue ?? null, "stadion");
        const row = db.prepare("SELECT match_id FROM matches WHERE venue = ? AND date > ? LIMIT 1").get(check.venue, other?.date ?? "") as { match_id: string } | undefined;
        if (row) fail(`${row.match_id} etter den`);
        break;
      }
      case "mostGoalsAtTier": {
        expect(check.goals, match.aafk_score, "mål");
        expect(check.tier, match.competition_tier, "nivå");
        const row = db.prepare(
          "SELECT match_id FROM matches WHERE competition_type = 'league' AND competition_tier = ? AND aafk_score >= ? AND match_id <> ? LIMIT 1",
        ).get(check.tier, check.goals, match.match_id) as { match_id: string } | undefined;
        if (row) fail(`minst like mange mål i ${row.match_id}`);
        break;
      }
      case "attendanceRecordUntil": {
        if (check.venue !== undefined) expect(check.venue, match.venue, "stadion");
        const row = db.prepare(
          `SELECT match_id, attendance FROM matches WHERE match_id <> ? AND (venue = ? OR ? IS NULL)
            AND ((date < ? AND attendance >= ?) OR (date > ? AND attendance > ?)) ORDER BY date LIMIT 1`,
        ).get(match.match_id, check.venue ?? null, check.venue ?? null, match.date, match.attendance, match.date, match.attendance) as
          { match_id: string; attendance: number } | undefined;
        if (match.attendance === null || row?.match_id !== check.until) fail(row ? `${row.attendance} i ${row.match_id}` : "ingen kamp med flere");
        break;
      }
      case "onlyResult": {
        expect(check.score, `${match.aafk_score}-${match.opponent_score}`, "sluttresultat");
        const row = db.prepare("SELECT match_id FROM matches WHERE aafk_score = ? AND opponent_score = ? AND match_id <> ? LIMIT 1")
          .get(match.aafk_score, match.opponent_score, match.match_id) as { match_id: string } | undefined;
        if (row) fail(`det samme i ${row.match_id}`);
        break;
      }
      case "daysSince": {
        const other = findMatch(check.match);
        expect(check.days, other ? Math.round((Date.parse(match.date) - Date.parse(other.date)) / 86_400_000) : null, "dager");
        break;
      }
      case "startedBoth": {
        const starters = (id: string) => db.prepare("SELECT person_id FROM core_appearances WHERE match_id = ? AND role = 'start' ORDER BY person_id")
          .all(id).map((row) => (row as { person_id: string | null }).person_id);
        const [here, there] = [starters(account.match), starters(check.match)];
        // Uten elleve kjente spillere på begge lagene kan det mangle en.
        if ([here, there].some((ids) => ids.filter(Boolean).length !== 11)) { fail("at en av oppstillingene ikke er hel"); break; }
        const both = here.filter((id) => there.includes(id));
        if (both.join() !== [...check.personIds].sort().join()) fail(both.join(", ") || "ingen");
        break;
      }
      case "disagreement": {
        const row = db.prepare("SELECT 1 FROM match_conflicts WHERE match_id = ? AND field = ? AND value = ? AND is_chosen = 0")
          .get(account.match, check.field, check.value);
        if (!row) fail("at ingen kilde er ført med det");
        break;
      }
      case "firstLeg": {
        const second = findMatch(check.second);
        if (!second || second.opponent_club_id !== match.opponent_club_id || second.stage !== match.stage
          || second.season !== match.season || second.date <= match.date) fail("at returen ikke er mot samme lag i samme runde");
        break;
      }
      case "afterExtraTime": {
        const other = findMatch(check.match);
        if (!other?.after_extra_time) fail("at kampen ikke gikk til ekstraomganger");
        break;
      }
      case "observation": {
        const row = db.prepare("SELECT text, sources FROM core_historical_observations WHERE id = ?").get(check.id) as { text: string; sources: string } | undefined;
        if (!row) { fail("at observasjonen ikke finnes"); break; }
        const text = row.text.replace(/\s+/g, " ");
        const missing = check.contains.filter((part) => !text.includes(part));
        if (missing.length > 0) fail(`at observasjonen ikke har «${missing.join("», «")}»`);
        const cited = account.sources.flatMap((source) => ("sourceId" in source ? [source.sourceId] : []));
        if (!cited.some((id) => row.sources.includes(`"${id}"`))) fail("at kilden bak observasjonen ikke står under teksten");
        break;
      }
    }
  }
  return [...failures, ...runChecks(db, { slug: account.match, checks: shared }, playerTotals)];
}

/** Kildeadresser i omtalen som ikke står på kampen selv. */
export function unknownAccountSources(db: DatabaseSync, account: MatchAccount): string[] {
  const row = db.prepare("SELECT providers, external_reports FROM core_matches WHERE id = ?").get(account.match) as
    { providers: string | null; external_reports: string | null } | undefined;
  const known = `${row?.providers ?? ""}${row?.external_reports ?? ""}`;
  return account.sources.flatMap((source) => {
    if ("url" in source) return known.includes(`"${source.url}"`) ? [] : [`${account.match}: ${source.url}`];
    return db.prepare("SELECT 1 FROM core_sources WHERE id = ?").get(source.sourceId) ? [] : [`${account.match}: ${source.sourceId}`];
  });
}
