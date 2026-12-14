import { all, one, open } from "@aafkstats/db";
import type { SquadPlayer } from "./archive";

export interface DeclaredSquadSource {
  sourceId: string;
  page?: string;
  fields?: string[];
  note?: string;
}

export interface DeclaredSquadPlayer {
  name: string;
  person_id: string | null;
  number: number | null;
  position: string | null;
  player_note: string | null;
}

export interface DeclaredSquad {
  squad_id: string;
  squad_date: string | null;
  title: string | null;
  note: string | null;
  sources: DeclaredSquadSource[];
  players: DeclaredSquadPlayer[];
}

/** Stallistene kildene oppgir for en sesong, i kildens rekkefølge. */
export function getDeclaredSquads(season: number): DeclaredSquad[] {
  const db = open();
  try {
    const rows = all<DeclaredSquadPlayer & {
      squad_id: string; squad_date: string | null; title: string | null; note: string | null; sources: string;
    }>(
      db,
      `SELECT squad_id, squad_date, title, note, sources, name, person_id, number, position, player_note
         FROM declared_squads WHERE season = ? ORDER BY squad_id, player_no`,
      season,
    );
    const squads = new Map<string, DeclaredSquad>();
    for (const row of rows) {
      let squad = squads.get(row.squad_id);
      if (!squad) {
        let sources: DeclaredSquadSource[] = [];
        try { sources = JSON.parse(row.sources) as DeclaredSquadSource[]; } catch { sources = []; }
        squad = { squad_id: row.squad_id, squad_date: row.squad_date, title: row.title, note: row.note, sources, players: [] };
        squads.set(row.squad_id, squad);
      }
      squad.players.push({
        name: row.name, person_id: row.person_id, number: row.number, position: row.position, player_note: row.player_note,
      });
    }
    return [...squads.values()];
  } finally {
    db.close();
  }
}

/** Publikumssnittet en kilde oppgir for serien, når arkivet har et. */
export function getReportedAverageAttendance(season: number): { value: number; sources: DeclaredSquadSource[] } | null {
  const db = open();
  try {
    const row = one<{ value: number | null; sources: string }>(
      db,
      `SELECT reported_avg_home_attendance AS value, sources
         FROM seasons WHERE season = ? AND reported_avg_home_attendance IS NOT NULL LIMIT 1`,
      season,
    );
    if (!row || row.value === null) return null;
    let sources: DeclaredSquadSource[] = [];
    try { sources = JSON.parse(row.sources) as DeclaredSquadSource[]; } catch { sources = []; }
    return { value: row.value, sources: sources.filter((ref) => ref.fields?.includes("reportedAverageHomeAttendance")) };
  } finally {
    db.close();
  }
}

export type SquadRow = SquadPlayer & { listedOnly?: boolean; note?: string | null };

/**
 * Stallen fra oppstillingene, med stallistene fra kildene flettet inn.
 *
 * Før sto kildenes stalliste som en egen seksjon rett under tabellen, med
 * stort sett de samme navnene. Det lista tilfører er draktnummer og posisjon
 * for akkurat den sesongen, merknader («forlot klubben i løpet av sesongen»)
 * og de få spillerne som sto i stallen uten å komme med i en oppstilling.
 * Alt det får plass i én tabell. Posisjonen fra lista går foran personregisteret,
 * fordi den gjelder året og registeret gjelder hele karrieren.
 */
export function withDeclared(players: SquadPlayer[], declared: DeclaredSquad[]): SquadRow[] {
  if (declared.length === 0) return players;
  const listed = new Map<string, DeclaredSquad["players"][number]>();
  const unlinked: DeclaredSquad["players"] = [];
  for (const squad of declared) {
    for (const entry of squad.players) {
      if (!entry.person_id) {
        if (!unlinked.some((other) => other.name === entry.name)) unlinked.push(entry);
        continue;
      }
      const known = listed.get(entry.person_id);
      // To lister for samme år (2003, 2007) utfyller hverandre: den ene kan
      // mangle posisjon der den andre har den.
      listed.set(entry.person_id, known ? {
        ...known,
        number: known.number ?? entry.number,
        position: known.position ?? entry.position,
        player_note: known.player_note ?? entry.player_note,
      } : entry);
    }
  }
  const rows: SquadRow[] = players.map((player) => {
    const entry = player.personId ? listed.get(player.personId) : undefined;
    if (!entry) return player;
    listed.delete(player.personId!);
    return { ...player, number: entry.number ?? player.number, position: entry.position ?? player.position, note: entry.player_note };
  });
  const extra = [...listed.values(), ...unlinked].map((entry): SquadRow => ({
    personKey: `stalliste:${entry.person_id ?? entry.name}`,
    personId: entry.person_id,
    name: entry.name,
    number: entry.number,
    position: entry.position,
    nationality: null,
    wikidata: null,
    appearances: 0,
    starts: 0,
    goals: 0,
    firstMatch: "",
    lastMatch: "",
    isNew: false,
    arrivedFrom: null,
    url: entry.person_id ? `/personer/${entry.person_id}` : null,
    played: 0,
    listedOnly: true,
    note: entry.player_note,
  }));
  extra.sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.name.localeCompare(b.name, "nb"));
  return [...rows, ...extra];
}

