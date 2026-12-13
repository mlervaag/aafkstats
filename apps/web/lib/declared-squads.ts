import { all, one, open } from "@aafkstats/db";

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
