import type { Records, RecordMatch, Scope, Streak } from "@aafkstats/query";
import { formatDate } from "@/lib/date";
import { aafkScoreText } from "@/lib/score";

/**
 * Rekordene som kan deles én og én.
 *
 * Et delingsbilde følger en adresse, ikke et sted på en side. Skal noen kunne
 * dele «flest mål for AaFK» og få et kort som viser akkurat det, må rekorden ha
 * sin egen adresse. Denne lista er de adressene: en fast ID per rekord, og en
 * funksjon som henter rekorden ut av `getRecords()`.
 *
 * ID-ene er en del av adressen og skal ikke endres når de først er delt. En ny
 * rekord får en ny ID; en rekord som forsvinner, får siden sin til å svare 404.
 */

export interface RecordRankingRow {
  value: string;
  label: string;
  detail: string | null;
  url: string | null;
}

export interface RecordFact {
  id: string;
  /** Rekordens navn, f.eks. «Flest mål for AaFK». */
  title: string;
  /** Ankeret på rekordsiden der rekorden står i sammenheng. */
  section: string;
  /** Hvem eller hva som holder rekorden: en spiller, en kamp, en sesong. */
  holder: string;
  holderUrl: string | null;
  /** Rekordtallet, som det skal stå stort: «59», «9–0». */
  value: string;
  /** Det som står etter tallet: «mål», «seriekamper på rad uten tap». */
  unit: string;
  /** Én linje om når og hvor. */
  detail: string;
  /** De neste på lista, inkludert rekordholderen øverst. */
  ranking: RecordRankingRow[];
  scope: Scope;
}

const number = (n: number) => n.toLocaleString("nb-NO");
const score = (m: RecordMatch) => aafkScoreText(m);
const years = (from: number, to: number) => (from === to ? `${from}` : `${from}–${to}`);
const venue = (m: RecordMatch) => (m.isHome ? "hjemme mot" : "borte mot");

function matchRow(m: RecordMatch): RecordRankingRow {
  return { value: score(m), label: `${venue(m)} ${m.opponent}`, detail: `${formatDate(m.date)} · ${m.competition}`, url: m.url };
}

function matchFact(id: string, title: string, matches: RecordMatch[], scope: Scope): RecordFact | null {
  const top = matches[0];
  if (!top) return null;
  return {
    id,
    title,
    section: "kamper",
    holder: `AaFK ${venue(top)} ${top.opponent}`,
    holderUrl: top.url,
    value: score(top),
    unit: "",
    detail: `${formatDate(top.date)} · ${top.competition}`,
    ranking: matches.slice(0, 5).map(matchRow),
    scope,
  };
}

export const STREAK_RECORDS: Record<Streak["kind"], { id: string; title: string; unit: string }> = {
  unbeaten: { id: "lengst-uten-tap", title: "Lengste rekke uten tap", unit: "seriekamper på rad uten tap" },
  wins: { id: "flest-seire-pa-rad", title: "Flest seire på rad", unit: "seire på rad i serien" },
  winless: { id: "lengst-uten-seier", title: "Lengste rekke uten seier", unit: "seriekamper på rad uten seier" },
  losses: { id: "flest-tap-pa-rad", title: "Flest tap på rad", unit: "tap på rad i serien" },
};

function streakFact(kind: Streak["kind"]) {
  return (r: Records): RecordFact | null => {
    const s = r.streaks.find((streak) => streak.kind === kind);
    if (!s) return null;
    const meta = STREAK_RECORDS[kind];
    return {
      id: meta.id,
      title: meta.title,
      section: "rekker",
      holder: s.from.season === s.to.season ? `Sesongen ${s.from.season}` : `${s.from.season}–${s.to.season}`,
      holderUrl: `/sesong/${s.from.season}`,
      value: String(s.length),
      unit: meta.unit,
      detail: `Fra ${formatDate(s.from.date)} til ${formatDate(s.to.date)}${s.ongoing ? ". Rekka pågår" : ""}`,
      ranking: [],
      scope: r.streakScope,
    };
  };
}

interface Entry {
  id: string;
  build: (r: Records) => RecordFact | null;
}

export const RECORD_ENTRIES: Entry[] = [
  {
    id: "flest-mal",
    build: (r) => {
      const top = r.topScorers[0];
      if (!top) return null;
      return {
        id: "flest-mal",
        title: "Flest mål for AaFK",
        section: "malscorere",
        holder: top.name,
        holderUrl: top.url,
        value: String(top.value),
        unit: "mål",
        detail: years(top.firstSeason, top.lastSeason),
        ranking: r.topScorers.slice(0, 5).map((p) => ({
          value: String(p.value), label: p.name, detail: years(p.firstSeason, p.lastSeason), url: p.url,
        })),
        scope: r.scorerScope,
      };
    },
  },
  {
    id: "flest-mal-i-en-sesong",
    build: (r) => {
      const top = r.topScorersSeason[0];
      if (!top) return null;
      return {
        id: "flest-mal-i-en-sesong",
        title: "Flest mål i én sesong",
        section: "malscorere",
        holder: top.name,
        holderUrl: top.url,
        value: String(top.value),
        unit: "mål",
        detail: `Sesongen ${top.season}`,
        ranking: r.topScorersSeason.slice(0, 5).map((p) => ({
          value: String(p.value), label: p.name, detail: String(p.season), url: p.url,
        })),
        scope: r.scorerScope,
      };
    },
  },
  {
    id: "flest-mal-i-en-kamp",
    build: (r) => {
      const top = r.mostGoalsPlayerMatch[0];
      if (!top) return null;
      return {
        id: "flest-mal-i-en-kamp",
        title: "Flest mål i én kamp",
        section: "malscorere",
        holder: top.name,
        holderUrl: top.url,
        value: String(top.value),
        unit: "mål",
        detail: `${score(top.match)} ${venue(top.match)} ${top.match.opponent}, ${formatDate(top.match.date)}`,
        ranking: r.mostGoalsPlayerMatch.slice(0, 5).map((p) => ({
          value: String(p.value), label: p.name, detail: `${score(p.match)} mot ${p.match.opponent}, ${p.match.season}`, url: p.url,
        })),
        scope: r.scorerScope,
      };
    },
  },
  {
    id: "flest-kamper",
    build: (r) => {
      const top = r.mostAppearances[0];
      if (!top) return null;
      return {
        id: "flest-kamper",
        title: "Flest kamper for AaFK",
        section: "flest-kamper",
        holder: top.name,
        holderUrl: top.url,
        value: String(top.value),
        unit: "kamper",
        detail: years(top.firstSeason, top.lastSeason),
        ranking: r.mostAppearances.slice(0, 5).map((p) => ({
          value: String(p.value), label: p.name, detail: years(p.firstSeason, p.lastSeason), url: p.url,
        })),
        scope: r.appearanceScope,
      };
    },
  },
  { id: "storste-seier", build: (r) => matchFact("storste-seier", "Største seier", r.biggestWins, r.matchScope) },
  { id: "storste-seier-i-serien", build: (r) => matchFact("storste-seier-i-serien", "Største seier i serien", r.biggestLeagueWins, r.matchScope) },
  { id: "storste-tap", build: (r) => matchFact("storste-tap", "Største tap", r.biggestDefeats, r.matchScope) },
  ...(Object.keys(STREAK_RECORDS) as Streak["kind"][]).map((kind) => ({ id: STREAK_RECORDS[kind].id, build: streakFact(kind) })),
  {
    id: "flest-mal-per-seriekamp",
    build: (r) => {
      const top = r.mostLeagueGoalsSeason[0];
      if (!top) return null;
      const perMatch = (n: number) => n.toLocaleString("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return {
        id: "flest-mal-per-seriekamp",
        title: "Flest mål per seriekamp",
        section: "sesonger",
        holder: `Sesongen ${top.season}`,
        holderUrl: top.url,
        value: perMatch(top.perMatch),
        unit: "mål per kamp",
        detail: `${top.value} mål på ${top.played} kamper i ${top.competition}`,
        ranking: r.mostLeagueGoalsSeason.slice(0, 5).map((s) => ({
          value: perMatch(s.perMatch), label: `${s.season}`, detail: `${s.value} mål på ${s.played} kamper, ${s.competition}`, url: s.url,
        })),
        scope: r.seasonScope,
      };
    },
  },
  {
    id: "publikumsrekord",
    build: (r) => {
      const top = r.attendanceAny;
      if (!top) return null;
      return {
        id: "publikumsrekord",
        title: "Flest tilskuere på en AaFK-kamp",
        section: "publikum",
        holder: `AaFK ${venue(top)} ${top.opponent}`,
        holderUrl: top.url,
        value: number(top.attendance),
        unit: "tilskuere",
        detail: [formatDate(top.date), top.venue].filter(Boolean).join(" · "),
        ranking: [],
        scope: r.attendanceScope,
      };
    },
  },
];

export function recordFact(id: string, records: Records): RecordFact | null {
  return RECORD_ENTRIES.find((entry) => entry.id === id)?.build(records) ?? null;
}

/** Rekordene som finnes nå, til statiske sider og lenker fra rekordsiden. */
export function recordFacts(records: Records): RecordFact[] {
  return RECORD_ENTRIES.map((entry) => entry.build(records)).filter((fact): fact is RecordFact => fact !== null);
}
