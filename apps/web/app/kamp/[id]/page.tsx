import type { Metadata } from "next";
import { publicSourceNote } from "@/lib/source-note";
import { PLAYED_SQL, all, one, open } from "@aafkstats/db";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { formatDate, formatDateShort, formatDayMonth } from "@/lib/date";
import { ContributionButton } from "@/components/ContributionButton";
import { isPlaceholderName, joinNorwegian, missingFacts, missingScorersPrompt, scorerGap, scorerPrompt, unknownAafkGoals } from "@/lib/match-asks";
import { Contributions } from "@/components/Contributions";
import { loadContributions, loadMatchIndex, loadMatchPlayerLinks } from "@/lib/archive";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd, matchJsonLd } from "@/lib/jsonld";
import { matchDescription, matchTitle, pageMetadata } from "@/lib/metadata";
import type { MatchMetaInput } from "@/lib/metadata";
import { hasBeenPlayed, statusNote } from "@/lib/status";
import { HistoricalObservations } from "@/components/HistoricalObservations";
import { MatchNewspaperArticles } from "@/components/MatchNewspaperArticles";
import { MatchReferat } from "@/components/MatchReferat";
import { getMatchReferat } from "@/lib/referat";
import { NewspaperArticleBadge } from "@/components/NewspaperArticleBadge";
import { getMatchObservations } from "@/lib/historical-observations";
import type { NewspaperReport } from "@/lib/newspaper-articles";
import { getMatchAbsences, getSourceTitles } from "@/lib/people";
import type { MatchAbsentee, MatchInjured } from "@/lib/people";
import { resolveRetiredMatchId } from "@/lib/retired-match";
import { ShareButton } from "@/components/ShareButton";
import { dayPath } from "@/lib/day-path";
import { getHomeVenues } from "@/lib/venues";
import { ERAS, MILESTONES, cupEdition, eraOf } from "@/lib/club-history";
import { getRecordMentions } from "@/lib/record-mentions";
import { RecordMentionLinks } from "@/components/RecordMentions";
import { trackOnward } from "@/lib/analytics-attrs";
import { StoryMentionLinks } from "@/components/StoryMentions";
import { getStoryMentions } from "@/lib/story-mentions";
import { SourceDisagreement } from "@/components/SourceDisagreement";
import { getMatchInsights } from "@aafkstats/query/services/match-insights";
import { hasInsights, insightRows } from "@/lib/match-insights";
import { MatchInsightRows } from "@/components/MatchInsights";

/**
 * Alle kampsidene forhåndsgenereres.
 *
 * Dataene endrer seg bare ved utrulling, så en side som bygges per forespørsel
 * gjør det samme arbeidet om og om igjen for et svar som ikke kan bli et annet.
 * Nye kampfiler kommer med automatisk: lista under leses fra arkivet ved bygging.
 */
export function generateStaticParams(): { id: string }[] {
  return loadMatchIndex().map((match) => ({ id: match.matchId }));
}

interface EventRow {
  /** Mangler når kilden bare gir målscorerne. Da står målene i kildens rekkefølge. */
  minute?: number;
  stoppage?: number;
  type: string;
  team: "home" | "away";
  player?: string;
  assist?: string;
  playerOff?: string;
  /** Satt når kortet gikk til treneren eller andre på benken, ikke en spiller. */
  staff?: "coach" | "assistant_coach" | "team_official";
}

interface Lineup {
  formation?: string;
  starters: string[];
  subs: string[];
  coach?: string;
}

interface TeamStats {
  possession?: number;
  shots?: number;
  shotsOnTarget?: number;
  corners?: number;
  fouls?: number;
  offsides?: number;
  xg?: number;
}

interface ProviderRef {
  providerId: string;
  url?: string;
  retrievedAt?: string;
  fields: string[];
  /** Navnet til den som meldte inn opplysningen, for bidrag fra skjemaet. */
  contributor?: string;
}

interface SourceRef {
  sourceId: string;
  page?: string;
  note?: string;
}

interface SourceDetailInfo {
  id: string;
  title: string;
}

/**
 * Linja under resultatet i en straffekamp. Stillingen står fra
 * hjemmelagets side som resultatet ellers, så hvem som vant må stå i ord: «4–3»
 * sier ikke om AaFK gikk videre når AaFK er bortelag.
 */
function shootoutLine(match: Pick<MatchDetail, "is_home" | "home_pens" | "away_pens">): string {
  if (match.home_pens === null || match.away_pens === null) return "Avgjort på straffespark";
  const ours = match.is_home ? match.home_pens : match.away_pens;
  const theirs = match.is_home ? match.away_pens : match.home_pens;
  return `Avgjort på straffespark ${match.home_pens}–${match.away_pens}, AaFK ${ours > theirs ? "vant" : "tapte"}`;
}

interface MatchDetail {
  id: string;
  season: number;
  opponent_club_id: string;
  opponent_name: string;
  is_home: number;
  match_date: string;
  kickoff: string | null;
  status: string;
  competition_name: string;
  round: number | null;
  round_derived: number;
  home_name: string;
  away_name: string;
  home_score: number | null;
  away_score: number | null;
  home_ht_score: number | null;
  away_ht_score: number | null;
  venue_id: string | null;
  venue_name: string | null;
  attendance: number | null;
  referee: string | null;
  events: string;
  lineups: string | null;
  stats: string | null;
  providers: string;
  external_reports: string;
  conflicts: string;
  sources: string;
  confidence: string;
  stage: string | null;
  home_et_score: number | null;
  away_et_score: number | null;
  home_pens: number | null;
  away_pens: number | null;
  note: string | null;
}

/** Sluttspillstadium skrevet ut. Cupkamper viser dette i stedet for et rundenummer. */
const stageNames: Record<string, string> = {
  group: "Gruppespill",
  qualifying: "Kvalifisering",
  round_of_32: "16-delsfinale",
  round_of_16: "Åttedelsfinale",
  quarter_final: "Kvartfinale",
  semi_final: "Semifinale",
  third_place: "Bronsefinale",
  final: "Finale",
  promotion_playoff: "Kvalifisering til opprykk",
  relegation_playoff: "Nedrykkskvalifisering",
  friendly: "Treningskamp",
};

function loadMatch(id: string): MatchDetail | undefined {
  const db = open();
  try {
    return one<MatchDetail>(
      db,
      `SELECT m.id, m.season, m.opponent_club_id, m.opponent_name, m.is_home,
              m.match_date, m.kickoff, m.status, m.competition_name, m.round, m.round_derived, m.stage,
              h.name AS home_name, a.name AS away_name, m.home_score, m.away_score,
              m.home_ht_score, m.away_ht_score, m.home_et_score, m.away_et_score,
              m.home_pens, m.away_pens,
              m.venue_id, m.venue_name, m.attendance, m.referee, m.note,
              m.events, m.lineups, m.stats, m.external_reports, m.providers, m.sources, m.conflicts, m.confidence
       FROM core_matches m
       JOIN core_clubs h ON h.id = m.home_club_id
       JOIN core_clubs a ON a.id = m.away_club_id
       WHERE m.id = ?`,
      id,
    );
  } finally {
    db.close();
  }
}

const getMatch = cache(loadMatch);

interface ConflictValue {
  value: string | number | null;
  providerId: string;
  note?: string;
}

interface ConflictRow {
  field: string;
  values: ConflictValue[];
  resolved: boolean;
  chosen?: string | number | null;
  chosenProviderId?: string;
  decision: string;
  decidedAt?: string;
  reason?: string;
  locked: boolean;
  note?: string;
}

interface Neighbour {
  id: string;
  match_date: string;
  opponent_name: string;
}

/**
 * Kampen før og etter, i samme sesong og samme konkurranse.
 *
 * Kampsiden var en blindvei: eneste vei videre var tilbakeknappen. Serien leses
 * som en rekkefølge, og det er den rekkefølgen som skal kunne følges.
 *
 * Er kampen den første eller siste i konkurransen den sesongen, er neste steg
 * AaFKs kamp før eller etter, uansett konkurranse. Ellers sluttet veien på
 * cupfinalen 2009 og på siste serierunde hvert år.
 */
function loadNeighbours(match: MatchDetail): { previous?: Neighbour; next?: Neighbour } {
  const db = open();
  try {
    const sameCompetition = (direction: "<" | ">") =>
      `SELECT id, match_date, opponent_name FROM core_matches
        WHERE season = ? AND competition_id = (SELECT competition_id FROM core_matches WHERE id = ?)
          AND match_date ${direction} ?
        ORDER BY match_date ${direction === "<" ? "DESC" : "ASC"} LIMIT 1`;
    const anyMatch = (direction: "<" | ">") =>
      `SELECT id, match_date, opponent_name FROM core_matches
        WHERE match_date ${direction} ? AND id <> ?
        ORDER BY match_date ${direction === "<" ? "DESC" : "ASC"}, id LIMIT 1`;
    const find = (direction: "<" | ">") =>
      one<Neighbour>(db, sameCompetition(direction), match.season, match.id, match.match_date) ??
      one<Neighbour>(db, anyMatch(direction), match.match_date, match.id);
    return { previous: find("<"), next: find(">") };
  } finally {
    db.close();
  }
}

interface Meetings {
  previous?: Neighbour;
  next?: Neighbour;
  total: number;
}

/**
 * Møtet før og etter med samme motstander.
 *
 * Det er det folk slår opp etter en kamp mot Molde: hvordan gikk det sist?
 * Motstandersiden har hele lista, men å finne nabokampen der krever at man vet
 * hvor i lista man er.
 */
function loadMeetings(match: MatchDetail): Meetings {
  const db = open();
  try {
    const sql = (direction: "<" | ">") =>
      `SELECT id, match_date, opponent_name FROM core_matches
        WHERE opponent_club_id = ? AND id <> ? AND match_date ${direction} ?
          AND (${PLAYED_SQL} OR status = 'scheduled')
        ORDER BY match_date ${direction === "<" ? "DESC" : "ASC"} LIMIT 1`;
    const total = one<{ n: number }>(db, `SELECT count(*) AS n FROM core_matches WHERE opponent_club_id = ? AND ${PLAYED_SQL}`, match.opponent_club_id)?.n ?? 0;
    return {
      previous: one<Neighbour>(db, sql("<"), match.opponent_club_id, match.id, match.match_date),
      next: one<Neighbour>(db, sql(">"), match.opponent_club_id, match.id, match.match_date),
      total,
    };
  } finally {
    db.close();
  }
}

/**
 * Hvor mange andre kamper som er spilt samme dag og måned i et annet år.
 *
 * Lenken til «På denne dagen» vises bare når det finnes noe der. Ellers viser
 * den siden uka rundt datoen, og lenken ville lovet mer enn den holder.
 */
function loadSameDayCount(match: MatchDetail): number {
  const db = open();
  try {
    return one<{ n: number }>(
      db,
      `SELECT count(*) AS n FROM core_matches
        WHERE ${PLAYED_SQL} AND aafk_score IS NOT NULL
          AND substr(match_date, 6, 5) = substr(?, 6, 5) AND substr(match_date, 1, 4) <> substr(?, 1, 4)`,
      match.match_date, match.match_date,
    )?.n ?? 0;
  } finally {
    db.close();
  }
}

interface CupStep {
  id: string;
  match_date: string;
  opponent_name: string;
  stage: string | null;
  round: number | null;
}

/**
 * AaFKs vei gjennom cupen det året kampen ble spilt, runde for runde.
 *
 * En cupkamp leses som ett steg i en rekke: hvem slo de ut for å komme hit,
 * og hvor endte det? Sesongsiden har kampene, men blandet med serien. Høstcupen
 * fra 2025 er sin egen utgave, samme regel som sesongsidene.
 */
function loadCupRun(match: MatchDetail): CupStep[] {
  const db = open();
  try {
    const competition = one<{ competition_id: string }>(db, "SELECT competition_id FROM core_matches WHERE id = ?", match.id)?.competition_id;
    if (competition !== "nm") return [];
    const edition = cupEdition(match.season, match.match_date);
    return all<CupStep>(
      db,
      `SELECT id, match_date, opponent_name, stage, round FROM core_matches
        WHERE competition_id = 'nm' AND season = ? AND ${PLAYED_SQL}
        ORDER BY match_date, id`,
      match.season,
    ).filter((step) => cupEdition(match.season, step.match_date) === edition);
  } finally {
    db.close();
  }
}

/** «1. runde», «Kvartfinale». Runde uten nummer står uten etikett. */
function cupStepLabel(step: CupStep): string | null {
  if (step.stage && step.stage !== "regular_season") return stageNames[step.stage] ?? null;
  return step.round ? `${step.round}. runde` : null;
}

interface MatchCoach {
  person_id: string;
  name: string;
  basis: "registered" | "adjacent" | "period";
}

interface ShootoutKickRow {
  kick_number: number;
  team: "aafk" | "opponent";
  player: string | null;
  person_id: string | null;
  outcome: "scored" | "saved" | "missed";
  note: string | null;
}

/** Sparkene i straffesparkkonkurransen, i den rekkefølgen de ble tatt. */
function loadShootoutKicks(matchId: string): ShootoutKickRow[] {
  const db = open();
  try {
    return all<ShootoutKickRow>(
      db,
      `SELECT kick_number, team, player, person_id, outcome, note
         FROM shootout_kicks WHERE match_id = ? ORDER BY kick_number`,
      matchId,
    );
  } finally {
    db.close();
  }
}

const shootoutOutcomeNames: Record<ShootoutKickRow["outcome"], string> = {
  scored: "Scoret",
  saved: "Reddet",
  missed: "Bom",
};

/**
 * AaFKs trener i kampen, slik trenersidene fordeler kampene.
 *
 * Bare der personen er kjent. Grunnlaget vises, fordi «etter perioden» er en
 * slutning fra når treneren hadde jobben, ikke noe kampkilden sier.
 */
function loadCoach(matchId: string): MatchCoach | undefined {
  const db = open();
  try {
    return one<MatchCoach>(
      db,
      `SELECT mc.person_id, p.name, mc.basis FROM core_match_coaches mc
         JOIN core_people p ON p.id = mc.person_id
        WHERE mc.match_id = ? AND mc.basis IN ('registered', 'adjacent', 'period')`,
      matchId,
    );
  } finally {
    db.close();
  }
}

const COACH_BASIS: Record<MatchCoach["basis"], string | null> = {
  registered: null,
  adjacent: "samme trener kampen før og etter",
  period: "etter trenerperioden",
};

function json<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

const staffNames: Record<NonNullable<EventRow["staff"]>, string> = {
  coach: "trener",
  assistant_coach: "assistenttrener",
  team_official: "lagleder",
};

const eventNames: Record<string, string> = {
  goal: "Mål",
  own_goal: "Selvmål",
  penalty_goal: "Straffemål",
  missed_penalty: "Straffebom",
  yellow_card: "Gult kort",
  second_yellow_card: "Andre gule",
  red_card: "Rødt kort",
  substitution: "Bytte",
  var_decision: "VAR",
};

/**
 * Feltene tittel, beskrivelse og strukturerte data er enige om.
 *
 * Sto to steder: én gang i `generateMetadata` og én gang i JSON-LD-en. To kopier
 * av «legg ekstraomgangsmålene til sluttresultatet» er én kopi som før eller
 * siden får rettet regelen alene.
 */
function matchMetaInput(match: MatchDetail): MatchMetaInput {
  return {
    homeName: match.home_name,
    awayName: match.away_name,
    homeScore: match.home_score === null ? null : match.home_score + (match.home_et_score ?? 0),
    awayScore: match.away_score === null ? null : match.away_score + (match.away_et_score ?? 0),
    date: match.match_date,
    status: match.status,
    competition: match.competition_name,
    venue: match.venue_name,
    attendance: match.attendance,
  };
}

/**
 * Metadata per kamp.
 *
 * Alle kampsidene delte tittelen «AaFK-arkivet» og prosjektbeskrivelsen fra
 * rotoppsettet. Delte noen en kamp, fikk mottakeren ingenting om kampen, og en
 * søkemotor så tusen identiske sider.
 *
 * Kampen slås opp én gang per forespørsel: `cache` gjør at `generateMetadata` og
 * selve siden deler resultatet i stedet for å åpne databasen to ganger.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const match = getMatch(id);
  // Samme tittel som 404-siden, som er den som vises.
  if (!match) return { title: "Fant ikke siden" };

  const meta = matchMetaInput(match);
  return pageMetadata(matchTitle(meta), matchDescription(meta), `/kamp/${id}`);
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = getMatch(id);
  if (!match) {
    // Adressen kan ha vært riktig en gang. Klubber slås sammen og kamper flyttes,
    // og da skal en gammel lenke ende på kampen, ikke på 404.
    const current = resolveRetiredMatchId(id, loadMatchIndex());
    if (current) permanentRedirect(`/kamp/${current}`);
    notFound();
  }
  const { previous, next } = loadNeighbours(match);
  const meetings = loadMeetings(match);
  const sameDay = loadSameDayCount(match);
  const coach = loadCoach(match.id);
  const recordMentions = getRecordMentions(`/kamp/${match.id}`);
  const storyMentions = getStoryMentions(`/kamp/${match.id}`);
  const cupRun = loadCupRun(match);
  const showCupRun = cupRun.length >= 2;
  const insights = insightRows(getMatchInsights().get(match.id), match.season);
  // Kampene /historie trekker fram. Tittelen er historiesidens egen, og lenken
  // går til kapitlet kampen står i.
  const milestone = MILESTONES.find((m) => m.kind === "match" && m.id === match.id);
  const milestoneEra = milestone ? ERAS.find((e) => e.id === eraOf(Number(match.match_date.slice(0, 4)))) : undefined;
  const homeVenue = match.venue_id && getHomeVenues().some((venue) => venue.id === match.venue_id) ? match.venue_id : null;
  const contributions = loadContributions(match.id, "match");
  // Observasjonene har pekt på kamper siden PR 142, men ingen side viste dem.
  // Publikumsrekorden fra 1962 lå i arkivet uten å stå på kampen den gjaldt.
  const observations = getMatchObservations(match.id);

  const events = json<EventRow[]>(match.events, []);
  const shootoutKicks = loadShootoutKicks(match.id);
  // Bare AaFKs side lenkes; se loadMatchPlayerLinks.
  const aafkSide = match.is_home ? "home" : "away";
  const playerLinks = loadMatchPlayerLinks(match.id);
  const absences = getMatchAbsences(match.id);
  const noLinks = new Map<string, string>();
  const lineups = json<{ home?: Lineup; away?: Lineup }>(match.lineups, {});
  const stats = json<{ home?: TeamStats; away?: TeamStats }>(match.stats, {});
  const providers = json<ProviderRef[]>(match.providers, []);
  // Avisfaksimilene skilles på lenken til Nasjonalbiblioteket, ikke på avisnavnet.
  // Sidene fra før 1927 står under det gamle navnet Søndmørsposten og forsvant da
  // filteret var avisnavnet; databaseoppslag som NIFS hører ikke hjemme her.
  // Avisteksten fra det private referatrepoet, når den finnes og er publisert.
  // Siden den står i sin helhet, trengs ikke lenken til samme side i lista under.
  const referat = getMatchReferat(match.id);
  const transcribedPages = new Set(referat.map((item) => item.nbUrl));
  const allNewspaperArticles = json<NewspaperReport[]>(match.external_reports, [])
    .filter((report) => report.url?.startsWith("https://www.nb.no/"));
  const newspaperArticles = allNewspaperArticles.filter((report) => !transcribedPages.has(report.url!));
  const newspaperPublishers = [...new Set(allNewspaperArticles.map((report) => report.publisher))];
  const sources = json<SourceRef[]>(match.sources, []);
  const conflicts = json<ConflictRow[]>(match.conflicts, []);

  const db = open();
  const sourceInfos = new Map<string, string>();
  const providerInfos = new Map<string, string>();
  try {
    const sourceIds = [...new Set(sources.map((source) => source.sourceId))];
    if (sourceIds.length > 0) {
      const placeholders = sourceIds.map(() => "?").join(",");
      for (const row of all<SourceDetailInfo>(
        db,
        `SELECT id, title FROM core_sources WHERE id IN (${placeholders})`,
        ...sourceIds,
      )) {
        sourceInfos.set(row.id, row.title);
      }
    }

    const providerIds = [...new Set(providers.map((provider) => provider.providerId))];
    if (providerIds.length > 0) {
      const placeholders = providerIds.map(() => "?").join(",");
      for (const row of all<{ id: string; name: string }>(
        db,
        `SELECT id, name FROM core_providers WHERE id IN (${placeholders})`,
        ...providerIds,
      )) {
        providerInfos.set(row.id, row.name);
      }
    }
  } finally {
    db.close();
  }
  // Overskriftsresultatet er sluttresultatet. home_score er stillingen etter
  // ordinær tid, så ekstraomgangsmålene må legges til — ellers står en cupkamp
  // som endte 2-1 på overtid oppført som 1-1.
  const hasScore = match.home_score !== null && match.away_score !== null;
  const homeFull = hasScore ? match.home_score! + (match.home_et_score ?? 0) : null;
  const awayFull = hasScore ? match.away_score! + (match.away_et_score ?? 0) : null;
  const score = homeFull === null || awayFull === null ? "–" : `${homeFull}–${awayFull}`;

  const afterExtraTime = match.home_et_score !== null || match.away_et_score !== null;
  const extraTimeGoals = (match.home_et_score ?? 0) > 0 || (match.away_et_score ?? 0) > 0;
  const shootout = match.home_pens !== null && match.away_pens !== null;
  const stageLabel = match.stage && match.stage !== "regular_season"
    ? stageNames[match.stage] ?? null
    : null;
  const played = hasBeenPlayed(match.status);
  const formTitle = `${match.home_name} mot ${match.away_name} ${formatDateShort(match.match_date)}`;
  const aafkGoals = match.is_home ? match.home_score : match.away_score;
  const linkedScorer = (name: string) => playerLinks.has(name);
  // Med ekstraomganger, slik hendelsene teller målene.
  const aafkGoalsTotal = aafkGoals === null ? null : aafkGoals + ((match.is_home ? match.home_et_score : match.away_et_score) ?? 0);
  const missingGoals = unknownAafkGoals(aafkGoalsTotal, events, aafkSide);
  // Bare spilte kamper har hull. En kamp på terminlista mangler ikke stadion, den
  // har bare ikke fått det ennå.
  const factsMissing = played ? missingFacts(match) : [];
  // Den som meldte inn noe som ble tatt inn, nevnes ved navn. Det er det som viser
  // at et svar i skjemaet faktisk havner i arkivet.
  const thanked = [...new Set(providers.flatMap((p) => (p.providerId === "contribution" && p.contributor ? [p.contributor] : [])))];
  const status = statusNote(match.status);
  const metaInput = matchMetaInput(match);
  const breadcrumbName = `${match.home_name} mot ${match.away_name}`;

  return (
    <article className="match-page">
      {/* Kampen som `SportsEvent`, og brødsmulen under som `BreadcrumbList`.
          Begge beskriver nøyaktig det som står på siden: de samme lagene, den
          samme datoen og de samme tre leddene i stien. */}
      <JsonLd
        data={[
          matchJsonLd({
            id,
            homeName: match.home_name,
            awayName: match.away_name,
            date: match.match_date,
            kickoff: match.kickoff,
            status: match.status,
            venue: match.venue_name,
            attendance: match.attendance,
            name: matchTitle(metaInput),
            description: matchDescription(metaInput),
          }),
          breadcrumbJsonLd([
            { name: "Sesonger", path: "/sesonger" },
            { name: String(match.season), path: `/sesong/${match.season}` },
            { name: breadcrumbName, path: `/kamp/${id}` },
          ]),
        ]}
      />
      {/* Brødsmulen sa «Forsiden / Kamp» — to ledd som ikke plasserte kampen i
          noe. Sesongen og motstanderen er de to sammenhengene kampen hører til,
          og begge har en side å gå til. */}
      <p className="breadcrumb">
        <a href="/sesonger">Sesonger</a> / <a href={`/sesong/${match.season}`}>{match.season}</a> /{" "}
        {breadcrumbName}
      </p>
      <header className="match-header">
        <p className="small muted num">
          {formatDate(match.match_date)}{match.kickoff ? ` kl. ${match.kickoff}` : ""} · {match.competition_name}
          {stageLabel ? ` · ${stageLabel}` : match.round ? ` · Runde ${match.round}${match.round_derived ? " (etter kamprekkefølgen)" : ""}` : ""}
        </p>
        <h1 className="scoreboard">
          <span className="scoreboard-team">{match.home_name}</span>
          {/* Avsparket står der resultatet ellers ville stått. En tankestrek her
              leses som et tall vi mangler. */}
          <strong className={played ? "scoreline" : "scoreline scoreline-upcoming"}>
            {played ? score : match.kickoff ?? "mot"}
          </strong>
          <span className="scoreboard-team">{match.away_name}</span>
        </h1>
        {status && (
          <p className={`match-status match-status-${match.status}`}>
            <strong>{status.label}.</strong> {status.note}
          </p>
        )}
        {(afterExtraTime || shootout) && (
          <p className="small muted">
            {shootout
              ? shootoutLine(match)
              : "Etter ekstraomganger"}
            {/* Bare når ekstraomgangene faktisk ga mål. Er extraTime 0-0, er
                ordinærresultatet identisk med sluttresultatet i tallene våre — og
                for kilder som bare oppgir sluttresultatet vet vi ikke stillingen
                etter 90. Da ville linja påstått noe kilden ikke dekker. */}
            {extraTimeGoals && hasScore
              ? ` · ${match.home_score}–${match.away_score} etter ordinær tid`
              : ""}
          </p>
        )}
        {match.home_ht_score !== null && match.away_ht_score !== null && (
          <p className="small muted">Pause {match.home_ht_score}–{match.away_ht_score}</p>
        )}
        {/* Forbehold som hører til kampen selv. Typisk fra eldre kilder som bare
            oppgir sluttresultatet. Lagres det uten å vises, er det like borte. */}
        {match.note && <p className="small muted match-note">{match.note}</p>}
        {allNewspaperArticles.length > 0 ? (
          <div style={{ marginTop: "0.9rem" }}>
            <NewspaperArticleBadge
              count={allNewspaperArticles.length}
              publisher={newspaperPublishers.length === 1 ? newspaperPublishers[0] : null}
              href={referat.length > 0 ? `#${referat.length === 1 ? "referat" : `referat-${referat[0]!.id}`}` : "#avisartikler"}
            />
          </div>
        ) : null}
        <div style={{ marginTop: "1.5rem" }}>
          <ContributionButton 
            scope="match" 
            targetId={match.id} 
            title={formTitle}
            label="Bidra om kampen"
          />
        </div>
        <p className="small muted match-opponent-link">
          <Link href={`/motstander/${match.opponent_club_id}`}>Se alle kamper mot {match.opponent_name}</Link>
        </p>
        <div className="share-row"><ShareButton path={`/kamp/${match.id}`} title={`${match.home_name} – ${match.away_name}, ${formatDate(match.match_date)}`} /></div>
      </header>

      {/* Bare når det finnes noe å vise. Eldre kamper har ofte ingen av de
          tre, og en tom liste tegnet likevel sin egen skillestrek. */}
      {(match.venue_name || match.attendance !== null || match.referee || coach) && (
        <dl className="facts">
          {match.venue_name && (
            <><dt>Stadion</dt><dd>{homeVenue ? <Link href={`/hjemmebaner#${homeVenue}`}>{match.venue_name}</Link> : match.venue_name}</dd></>
          )}
          {match.attendance !== null && <><dt>Tilskuere</dt><dd className="num">{match.attendance.toLocaleString("nb-NO")}</dd></>}
          {match.referee && <><dt>Dommer</dt><dd>{match.referee}</dd></>}
          {coach && (
            <>
              <dt>AaFK-trener</dt>
              <dd>
                <Link href={`/personer/${coach.person_id}`}>{coach.name}</Link>
                {COACH_BASIS[coach.basis] ? <span className="small muted"> · {COACH_BASIS[coach.basis]}</span> : null}
              </dd>
            </>
          )}
        </dl>
      )}
      {factsMissing.length > 0 && (
        <p className="small muted match-gap">
          Arkivet mangler {joinNorwegian(factsMissing)} for denne kampen.{" "}
          <ContributionButton
            scope="match"
            targetId={match.id}
            title={formTitle}
            kind="missing"
            variant="inline"
            prompt={`Vet du ${joinNorwegian(factsMissing.map((fact) => fact === "stadion" ? "hvor kampen ble spilt" : "når avsparket var"))}?`}
            label="Vet du det?"
          />
        </p>
      )}

      {/* Uenigheten står rett under kampfaktaene den gjelder, sammenfoldet til én
          linje. Den er en opplysning om kildene: den som vil etterprøve, åpner
          den, mens resten av siden handler om kampen. */}
      {conflicts.length > 0 && (
        <SourceDisagreement id="kildekonflikter" summary={conflictSummary(conflicts)}>
          {conflicts.map((conflict, index) => (
            <div key={`${conflict.field}-${index}`} className="conflict">
              <p className="conflict-field">{conflictHeading(conflict.field, events, match.home_name, match.away_name)}</p>
              <ul className="conflict-values">
                {conflict.values.map((entry, valueIndex) => {
                  const chosen = conflict.resolved &&
                    entry.providerId === conflict.chosenProviderId &&
                    entry.value === conflict.chosen;
                  return (
                    <li key={`${entry.providerId}-${String(entry.value)}-${valueIndex}`}>
                      <strong className="num">{entry.value === null ? "ingen verdi" : String(entry.value)}</strong>
                      <span className="muted"> · {providerInfos.get(entry.providerId) ?? sourceInfos.get(entry.providerId) ?? entry.providerId}</span>
                      {chosen && <span className="conflict-chosen"> · arkivet bruker denne</span>}
                      {entry.note && <span className="small muted conflict-note">{entry.note}</span>}
                    </li>
                  );
                })}
              </ul>
              <p className="small muted">
                {conflict.resolved
                  ? <>{decisionText(conflict.decision)}{conflict.decidedAt ? `, ${formatDate(conflict.decidedAt)}` : ""}. {conflict.reason}{conflict.locked ? " Verdien er låst mot ny innhøsting." : ""}</>
                  : <>Ingen har tatt stilling ennå. Begge verdiene står, og arkivet velger ikke etter kildeprioritet av seg selv.{conflict.note ? ` ${conflict.note}` : ""}</>}
              </p>
            </div>
          ))}
        </SourceDisagreement>
      )}

      <MatchReferat items={referat} />

      <MatchNewspaperArticles articles={newspaperArticles} />

      {/* Hendelser, oppstilling og statistikk finnes ikke før kampen er spilt.
          «Ingen hendelser registrert» under en kamp som er tre uker unna er ikke
          en opplysning, det er en tom seksjon som ser ut som et hull. */}
      {played && (
      <section>
        <h2>Kamphendelser</h2>
        {/* Scoret AaFK uten at et eneste mål har en målscorer, er det hullet tusenvis
            av eldre kamper har. Spørsmålet står der leseren ser at det mangler. */}
        {missingGoals > 0 && (
          <p className="small muted match-gap">
            {missingGoals === aafkGoalsTotal
              ? "Arkivet vet ikke hvem som scoret for AaFK."
              : `Arkivet vet ikke hvem som scoret ${missingGoals === 1 ? "ett" : missingGoals} av AaFKs ${aafkGoalsTotal} mål.`}{" "}
            <ContributionButton
              scope="match"
              targetId={match.id}
              title={formTitle}
              kind="missing"
              variant="inline"
              prompt={missingScorersPrompt(aafkGoalsTotal!, missingGoals)}
              label="Vet du det?"
            />
          </p>
        )}
        {events.length === 0 ? <p className="muted">Ingen hendelser registrert.</p> : (
          <ol className="timeline">
            {events.map((event, index) => (
              <li key={`${event.minute ?? "u"}-${event.stoppage ?? 0}-${event.type}-${index}`}>
                {event.minute === undefined
                  ? <span className="event-time num" title="Kilden oppgir ikke minuttet">–</span>
                  : <span className="event-time num">{event.minute}{event.stoppage ? `+${event.stoppage}` : ""}′</span>}
                <span>
                  <strong>{eventNames[event.type] ?? event.type}</strong>{" "}
                  {isPlaceholderName(event.player)
                    ? "Ukjent spiller"
                    : event.staff
                      // Ikke lenket som spiller: kortet ga ingen spilt kamp.
                      ? <>{event.player} <span className="muted">({staffNames[event.staff]})</span></>
                      : <PlayerName name={event.player!} links={event.team === aafkSide ? playerLinks : noLinks} />}
                  {event.playerOff ? <> for <PlayerName name={event.playerOff} links={event.team === aafkSide ? playerLinks : noLinks} /></> : null}
                  {event.assist ? <span className="muted"> · <PlayerName name={event.assist} links={event.team === aafkSide ? playerLinks : noLinks} /></span> : null}
                  <span className="small muted"> · {event.team === "home" ? match.home_name : match.away_name}</span>
                  <ScorerAsk event={event} aafkSide={aafkSide} linked={linkedScorer} matchId={match.id} title={formTitle} />
                </span>
              </li>
            ))}
          </ol>
        )}
        {/* Sparkene i straffesparkkonkurransen er ikke mål og står ikke i
            hendelseslista over. Stillingen i venstre kolonne er konkurransens
            egen, fra hjemmelagets side som resultatet ellers. */}
        {shootoutKicks.length > 0 && (
          <>
            <h3 id="straffesparkkonkurranse">Straffesparkkonkurransen</h3>
            <ol className="timeline">
              {(() => {
                let home = 0;
                let away = 0;
                return shootoutKicks.map((kick) => {
                  const side = (kick.team === "aafk") === (aafkSide === "home") ? "home" : "away";
                  if (kick.outcome === "scored") {
                    if (side === "home") home += 1;
                    else away += 1;
                  }
                  return (
                    <li key={kick.kick_number}>
                      <span className="event-time num">{kick.outcome === "scored" ? `${home}–${away}` : "–"}</span>
                      <span>
                        <strong>{shootoutOutcomeNames[kick.outcome]}</strong>{" "}
                        {kick.player
                          ? kick.person_id ? <Link href={`/personer/${kick.person_id}`}>{kick.player}</Link> : kick.player
                          : "Ukjent skytter"}
                        <span className="small muted"> · {side === "home" ? match.home_name : match.away_name}</span>
                        {kick.note ? <span className="small muted"> · {kick.note}</span> : null}
                      </span>
                    </li>
                  );
                });
              })()}
            </ol>
            <p className="small muted">Sparkene i straffesparkkonkurransen teller ikke som mål i spillernes statistikk.</p>
          </>
        )}
      </section>
      )}

      {played && (lineups.home || lineups.away) && (
        <section>
          <h2>Lagoppstillinger</h2>
          <div className="two-column">
            <LineupBlock name={match.home_name} lineup={lineups.home} links={aafkSide === "home" ? playerLinks : noLinks} />
            <LineupBlock name={match.away_name} lineup={lineups.away} links={aafkSide === "away" ? playerLinks : noLinks} />
          </div>
          <AbsenceNote out={absences.out} injured={absences.injured} />
        </section>
      )}

      {played && (stats.home || stats.away) && (
        <section>
          <h2>Statistikk</h2>
          <StatsTable homeName={match.home_name} awayName={match.away_name} home={stats.home} away={stats.away} />
        </section>
      )}

      <HistoricalObservations observations={observations} titles={getSourceTitles()} className="" />

      <Contributions contributions={contributions} />

      <section>
        <h2>Kilder</h2>
        {thanked.length > 0 && (
          <p className="match-thanks">
            Takk til {thanked.length === 1 ? thanked[0] : `${thanked.slice(0, -1).join(", ")} og ${thanked.at(-1)}`}, som
            meldte inn opplysninger om denne kampen.
          </p>
        )}
        {providers.length === 0 && sources.length === 0 ? <p className="muted">Ingen kilde registrert.</p> : (
          <>
            {sources.length > 0 && (
              <>
                <h3 style={{ fontSize: "1.1rem", margin: "1rem 0 0.5rem 0" }}>Historiske kilder</h3>
                <ul>
                  {sources.map((source, i) => (
                    <li key={`source-${source.sourceId}-${i}`}>
                      <Link href={`/kilder/${source.sourceId}`}>{sourceInfos.get(source.sourceId) || source.sourceId}</Link>
                      {source.page && <span className="muted"> · Side {source.page}</span>}
                      {source.note && <span className="muted"> · {publicSourceNote(source.note)}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {providers.length > 0 && (
              <>
                <h3 style={{ fontSize: "1.1rem", margin: "1rem 0 0.5rem 0" }}>Datakilder</h3>
                <ul>
                  {providers.map((p, i) => (
                    <li key={`provider-${p.providerId}-${i}`}>
                      {p.url ? <a href={p.url} rel="noreferrer">{providerInfos.get(p.providerId) || p.providerId}</a> : (providerInfos.get(p.providerId) || p.providerId)}
                      {p.contributor ? ` · meldt inn av ${p.contributor}` : ""}
                      {p.retrievedAt ? ` · hentet ${formatDate(p.retrievedAt)}` : ""}
                      <span className="muted"> · {p.fields.length} {p.fields.length === 1 ? "dokumentert felt" : "dokumenterte felt"}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        {/* Sikkerheten sto som en rad i faktalista, over tilskuertallet, og sa
            «Foreløpig» på nesten hver eneste kamp. Den hører til kildene: det er
            der den betyr noe, og der en leser leter etter den. */}
        <p className="small muted">{confidenceNote(match.confidence, played)}</p>
      </section>

      {(meetings.previous || meetings.next || sameDay > 0 || recordMentions.length > 0 || storyMentions.length > 0 || milestoneEra || showCupRun || hasInsights(insights)) && (
        <section className="match-context" aria-label="Rundt kampen">
          <dl className="facts">
            <MatchInsightRows rows={insights} />
            {milestone && milestone.kind === "match" && milestoneEra && (
              <>
                <dt>Klubbens historie</dt>
                <dd {...trackOnward("history-chapter")}><Link href={`/historie#${milestoneEra.id}`}>{milestone.title}</Link><span className="muted"> · {milestoneEra.title}</span></dd>
              </>
            )}
            {storyMentions.length > 0 && (
              <>
                <dt>{storyMentions.length === 1 ? "Historie" : "Historier"}</dt>
                <dd><StoryMentionLinks path={`/kamp/${match.id}`} /></dd>
              </>
            )}
            {showCupRun && (
              <>
                <dt>NM {cupEdition(match.season, match.match_date)}</dt>
                <dd {...trackOnward("cup-run")}>
                  {cupRun.map((step, index) => {
                    const label = cupStepLabel(step);
                    const text = <>{step.opponent_name}{label ? <span className="muted"> ({label.toLowerCase()})</span> : null}</>;
                    return (
                      <span key={step.id}>
                        {index > 0 ? <span className="muted"> · </span> : null}
                        {step.id === match.id
                          ? <strong aria-current="page">{text}</strong>
                          : <Link href={`/kamp/${step.id}`}>{text}</Link>}
                      </span>
                    );
                  })}
                </dd>
              </>
            )}
            {recordMentions.length > 0 && (
              <>
                <dt>Rekordlista</dt>
                <dd><RecordMentionLinks path={`/kamp/${match.id}`} /></dd>
              </>
            )}
            {(meetings.previous || meetings.next) && (
              <>
                <dt>Mot {match.opponent_name}</dt>
                <dd {...trackOnward("meetings")}>
                  {meetings.previous && (
                    <Link href={`/kamp/${meetings.previous.id}`}>Forrige møte, {formatDateShort(meetings.previous.match_date)}</Link>
                  )}
                  {meetings.previous && meetings.next ? <span className="muted"> · </span> : null}
                  {meetings.next && (
                    <Link href={`/kamp/${meetings.next.id}`}>Neste møte, {formatDateShort(meetings.next.match_date)}</Link>
                  )}
                  <span className="muted"> · </span>
                  <Link href={`/motstander/${match.opponent_club_id}`}>Alle {meetings.total} kamper</Link>
                </dd>
              </>
            )}
            {sameDay > 0 && (
              <>
                <dt>Samme dato</dt>
                <dd {...trackOnward("same-date")}>
                  <Link href={dayPath(match.match_date.slice(5, 10))}>
                    {sameDay === 1 ? "1 kamp" : `${sameDay} kamper`} på {formatDayMonth(match.match_date)} i andre år
                  </Link>
                </dd>
              </>
            )}
          </dl>
        </section>
      )}

      <nav className="match-nav" aria-label="Kampen før og etter" {...trackOnward("match-nav")}>
        {previous
          ? <a href={`/kamp/${previous.id}`}>← {previous.opponent_name}<span className="small muted"> {formatDateShort(previous.match_date)}</span></a>
          : <span />}
        <a href={`/sesong/${match.season}`}>Hele {match.season}</a>
        {next
          ? <a href={`/kamp/${next.id}`}>{next.opponent_name} →<span className="small muted"> {formatDateShort(next.match_date)}</span></a>
          : <span />}
      </nav>
    </article>
  );
}

/**
 * Feltet i en konflikt, slik en leser sier det i en setning: «Kildene er uenige
 * om tilskuertallet». Kolonnenavnet (`attendance`) er en intern nøkkel og står
 * ikke på siden.
 */
function conflictFieldName(field: string): string {
  if (field === "attendance") return "tilskuertallet";
  if (field === "referee") return "dommeren";
  if (field === "date") return "datoen";
  if (field === "venueId") return "stadion";
  if (field === "status") return "om kampen ble spilt";
  if (field === "competition.round") return "runden";
  if (/^(home|away)\.score$/.test(field)) return "resultatet";
  if (/^(home|away)\.halfTimeScore$/.test(field)) return "pausestillingen";
  if (/^(home|away)\.clubId$/.test(field)) return "lagene";
  if (field.startsWith("lineups")) return "lagoppstillingen";
  if (field.startsWith("events")) return "kamphendelsene";
  return field;
}

/**
 * Overskriften over verdiene til ett felt inne i den åpnede uenigheten. Her er
 * det plass til å si nøyaktig hva det gjelder, også hvilken hendelse.
 */
function conflictHeading(field: string, events: EventRow[], homeName: string, awayName: string): string {
  const team = (side: string) => (side === "home" ? homeName : awayName);
  const side = /^(home|away)\./.exec(field)?.[1];
  if (side && field.endsWith(".score")) return `Mål for ${team(side)}`;
  if (side && field.endsWith(".halfTimeScore")) return `Pausestilling for ${team(side)}`;
  if (side && field.endsWith(".clubId")) return side === "home" ? "Hjemmelaget" : "Bortelaget";
  const lineup = /^lineups\.(home|away)/.exec(field);
  if (lineup) return `Lagoppstillingen til ${team(lineup[1]!)}`;
  if (field === "events") return "Kamphendelsene";
  const event = /^events\[(\d+)\]\.(\w+)$/.exec(field);
  if (event) {
    const row = events[Number(event[1])];
    const part = event[2]!;
    if (!row) return "En av kamphendelsene";
    const kind = (eventNames[row.type] ?? "hendelse").toLowerCase();
    const at = row.minute === undefined ? "" : ` i ${row.minute}. minutt`;
    const who = row.player && !isPlaceholderName(row.player) ? ` av ${row.player}` : "";
    if (part === "minute") return `Minuttet for ${kind}${who}`;
    if (part === "player") return `Spilleren bak ${kind}${at}`;
    if (part === "assist") return `Målgivende til ${kind}${who || at}`;
    if (part === "type") return `Hendelsen${at}${who}`;
    return `En opplysning om ${kind}${who || at}`;
  }
  const name = conflictFieldName(field);
  return name[0]!.toUpperCase() + name.slice(1);
}

/**
 * Én setning om hva kildene er uenige om. Står synlig når uenigheten er lukket.
 * Er alle avgjort, står den i fortid: arkivet har da valgt, og uenigheten er
 * kildehistorikk.
 */
function conflictSummary(conflicts: ConflictRow[]): string {
  const names = [...new Set(conflicts.map((conflict) => conflictFieldName(conflict.field)))];
  const what = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
  const open = conflicts.some((conflict) => !conflict.resolved);
  return `Kildene ${open ? "er" : "var"} uenige om ${what}`;
}

/** Hva slags avgjørelse som ble tatt. Grunnlaget hører til begrunnelsen. */
function decisionText(decision: string): string {
  switch (decision) {
    case "manual":
      return "Avgjort for hånd";
    case "source_priority":
      return "Avgjort etter kildeprioritet";
    case "independent_source":
      return "Avgjort mot en uavhengig kilde";
    default:
      return "Avgjort";
  }
}

function confidenceNote(confidence: string, played: boolean): string {
  // En kamp på terminlista er ikke usikker fordi den mangler resultat. Den er
  // ikke spilt, og «hentet fra én kilde» hører ikke hjemme under en dato som
  // klubben selv har publisert.
  if (!played) {
    return confidence === "confirmed"
      ? "Dato og motstander er hentet fra terminlista. Resultatet kommer når kampen er spilt."
      : "Dato og motstander er foreløpige, og kan bli endret.";
  }
  switch (confidence) {
    case "confirmed":
      return "Opplysningene er bekreftet mot kilden over.";
    case "disputed":
      return "Kildene er uenige om noe i denne kampen. Se hva det gjelder lenger opp på siden.";
    default:
      return "Opplysningene er foreløpige, og hentet fra én kilde.";
  }
}


/** «Vet du hvem?» ved et AaFK-mål uten fullt, kjent navn. */
function ScorerAsk({ event, aafkSide, linked, matchId, title }: {
  event: EventRow;
  aafkSide: "home" | "away";
  linked: (name: string) => boolean;
  matchId: string;
  title: string;
}) {
  const gap = scorerGap(event, aafkSide, linked);
  if (!gap) return null;
  return (
    <>
      {" "}
      <ContributionButton
        scope="match"
        targetId={matchId}
        title={title}
        kind="missing"
        variant="inline"
        prompt={scorerPrompt(event, gap)}
        label={gap === "unknown" ? "Vet du hvem?" : "Hvem er dette?"}
      />
    </>
  );
}

function PlayerName({ name, links }: { name: string; links: Map<string, string> }) {
  const url = links.get(name);
  return url ? <Link href={url}>{name}</Link> : <>{name}</>;
}

function PlayerNames({ names, links }: { names: string[]; links: Map<string, string> }) {
  return names.map((name, index) => (
    <span key={`${name}-${index}`}>{index > 0 ? ", " : ""}<PlayerName name={name} links={links} /></span>
  ));
}

const OUT_REASON: Record<MatchAbsentee["reason"], string> = {
  injury: "skadet",
  illness: "syk",
  suspension: "karantene",
  international: "landslag",
  other: "andre grunner",
};

/**
 * Én dempet linje under oppstillingene: AaFK-spillere en kilde sier var borte,
 * og de som ble skadet i kampen. Fotnote, ikke en egen seksjon: kildene er få
 * og kan ta feil, og den som ikke står her, kan også ha vært borte.
 */
function AbsenceNote({ out, injured }: { out: MatchAbsentee[]; injured: MatchInjured[] }) {
  if (out.length === 0 && injured.length === 0) return null;
  const person = (name: string, pageId: string | null) => (pageId ? <Link href={`/personer/${pageId}`}>{name}</Link> : name);
  return (
    <p className="small muted">
      {out.length > 0 ? (
        <>
          AaFK uten:{" "}
          {out.map((entry, index) => (
            <span key={entry.name}>{index > 0 ? ", " : ""}{person(entry.name, entry.pageId)} ({OUT_REASON[entry.reason]})</span>
          ))}
          .{" "}
        </>
      ) : null}
      {injured.length > 0 ? (
        <>
          Skadet i kampen:{" "}
          {injured.map((entry, index) => (
            <span key={entry.name}>
              {index > 0 ? ", " : ""}{person(entry.name, entry.pageId)}{entry.minute ? ` (${entry.minute}. min.)` : ""}
            </span>
          ))}
          .{" "}
        </>
      ) : null}
      Etter klubbens og pressens opplysninger, ikke nødvendigvis fullstendig.
    </p>
  );
}

function LineupBlock({ name, lineup, links }: { name: string; lineup?: Lineup; links: Map<string, string> }) {
  if (!lineup) return <div><h3>{name}</h3><p className="muted">Ikke registrert.</p></div>;
  return (
    <div>
      <h3>{name}{lineup.formation ? ` · ${lineup.formation}` : ""}</h3>
      <p><PlayerNames names={lineup.starters} links={links} /></p>
      {lineup.subs.length > 0 && <p className="small"><strong>Benk:</strong> <PlayerNames names={lineup.subs} links={links} /></p>}
      {lineup.coach && <p className="small muted">Trener: {lineup.coach}</p>}
    </div>
  );
}

function StatsTable({ homeName, awayName, home, away }: {
  homeName: string;
  awayName: string;
  home?: TeamStats;
  away?: TeamStats;
}) {
  const rows: [keyof TeamStats, string][] = [
    ["possession", "Ballbesittelse (%)"], ["shots", "Skudd"], ["shotsOnTarget", "Skudd på mål"],
    ["corners", "Hjørnespark"], ["fouls", "Frispark mot"], ["offsides", "Offside"], ["xg", "xG"],
  ];
  return (
    <div className="table-scroll"><table className="stats-table">
      <thead><tr><th scope="col">Felt</th><th scope="col">{homeName}</th><th scope="col">{awayName}</th></tr></thead>
      <tbody>{rows.filter(([key]) => home?.[key] !== undefined || away?.[key] !== undefined).map(([key, label]) => (
        <tr key={key}><td>{label}</td><td className="num">{home?.[key] ?? "–"}</td><td className="num">{away?.[key] ?? "–"}</td></tr>
      ))}</tbody>
    </table></div>
  );
}
