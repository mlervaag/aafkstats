import { getRecords, type Records } from "@aafkstats/query";
import { recordFacts, type RecordFact } from "@/lib/record-share";

/**
 * Hvor en kamp, en spiller eller en sesong står på rekordlista.
 *
 * Rekordsiden hadde 3 besøkende på en måned, selv om den står i toppmenyen.
 * Folk kommer inn på en kamp eller en spiller, og ingen av de sidene sa at de
 * sto der. Dette er oppslaget den andre veien: fra en side i arkivet til
 * rekordene den er med i.
 *
 * Lista bygges av de samme rekordene som /rekorder viser (`recordFacts`), så
 * tallene kan ikke bli ulike på de to stedene.
 */
export interface RecordMention {
  /** Rekordens ID, som også er adressen: `/rekorder/<id>`. */
  id: string;
  title: string;
  /** Plassen på lista, regnet på verdien: to med samme tall deler plassen. */
  rank: number;
  shared: boolean;
}

/** «klubbrekord», «delt klubbrekord», «nr. 3» eller «delt nr. 3». */
export function rankText(mention: RecordMention): string {
  if (mention.rank === 1) return mention.shared ? "delt klubbrekord" : "klubbrekord";
  return mention.shared ? `delt nr. ${mention.rank}` : `nr. ${mention.rank}`;
}

function add(index: Map<string, RecordMention[]>, url: string | null | undefined, mention: RecordMention) {
  if (!url) return;
  const list = index.get(url) ?? [];
  const existing = list.find((m) => m.id === mention.id);
  // Samme spiller kan stå flere ganger på samme liste (to kamper med mange
  // mål). Den beste plassen er den som sier noe.
  if (existing) {
    if (mention.rank < existing.rank) Object.assign(existing, mention);
    return;
  }
  list.push(mention);
  index.set(url, list);
}

/** Plassene på en liste, med delt plass når verdien er lik. */
function ranks(fact: RecordFact): { rank: number; shared: boolean }[] {
  const values = fact.ranking.map((row) => row.value);
  return values.map((value) => ({
    rank: values.indexOf(value) + 1,
    shared: values.filter((v) => v === value).length > 1,
  }));
}

export function buildRecordMentions(records: Records): Map<string, RecordMention[]> {
  const index = new Map<string, RecordMention[]>();
  for (const fact of recordFacts(records)) {
    if (fact.ranking.length > 0) {
      const places = ranks(fact);
      fact.ranking.forEach((row, i) => add(index, row.url, { id: fact.id, title: fact.title, ...places[i]! }));
    } else {
      add(index, fact.holderUrl, { id: fact.id, title: fact.title, rank: 1, shared: false });
    }
  }

  // Lista over flest mål i én kamp peker på spillerne. Kampen der det skjedde
  // er like mye en del av rekorden, og skal si det.
  const goalsFact = recordFacts(records).find((fact) => fact.id === "flest-mal-i-en-kamp");
  if (goalsFact) {
    const places = ranks(goalsFact);
    records.mostGoalsPlayerMatch.slice(0, goalsFact.ranking.length).forEach((row, i) =>
      add(index, row.match.url, { id: goalsFact.id, title: "Flest mål av én spiller i én kamp", ...places[i]! }));
  }

  // En rekke over flere sesonger hører til alle sesongene den gikk gjennom,
  // ikke bare den den startet i.
  for (const streak of records.streaks) {
    const fact = recordFacts(records).find((f) => f.section === "rekker" && f.holderUrl === `/sesong/${streak.from.season}` && f.value === String(streak.length));
    if (!fact) continue;
    for (let season = streak.from.season + 1; season <= streak.to.season; season++) {
      add(index, `/sesong/${season}`, { id: fact.id, title: fact.title, rank: 1, shared: false });
    }
  }

  for (const list of index.values()) list.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, "nb"));
  return index;
}

let cached: Map<string, RecordMention[]> | null = null;

/**
 * Rekordene en side i arkivet er med i, f.eks. `/kamp/…` eller `/personer/…`.
 *
 * Holdes i minnet: rekordene er like for hele bygget, og hver kamp-, spiller-
 * og sesongside spør etter dem.
 */
export function getRecordMentions(path: string): RecordMention[] {
  cached ??= buildRecordMentions(getRecords());
  return cached.get(path) ?? [];
}
