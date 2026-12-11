import { all, open } from "@aafkstats/db";
import { getDerivedPlayerById } from "@/lib/derived-players";
import { getPersonById, getPersonRoles, getPersonSeasons, mergeRoleSpells } from "@/lib/people";
import type { CareerBar, OgStat } from "./card";

/**
 * Hva delingsbildet for en person skal vise.
 *
 * ## Tallene skal stemme med siden
 *
 * Kamptallet er kamper spilt (startet eller kom inn), ikke kamper i troppen. En
 * spiller som satt ubrukt på benken, har ikke spilt kampen, og et delingsbilde
 * som sier 319 når siden sier 286, gjør begge mindre troverdige.
 *
 * ## Hva arkivet ikke vet
 *
 * Lagoppstillinger finnes fra ca. 1982, og ikke for alle kamper i hvert år
 * (1994, 1999 og 2000 har omtrent halvparten). En karriere som strekker seg inn
 * i år uten oppstillinger, har derfor et kamptall som er for lavt, og bildet sier
 * det: tallet får en merknad, og årene står som stiplede søyler i stedet for
 * tomme.
 */

/** Andel kamper med lagoppstilling før et år regnes som dekket. */
export const LINEUP_COVERAGE = 0.85;

export interface PlayerRoleSpell {
  title: string;
  category: string;
  from: string;
  to: string | null;
}

export interface PlayerCardInput {
  name: string;
  /** Posisjon fra personfila. Utledede spillere har ingen. */
  position: string | null;
  /** Kamper spilt per sesong, for sesonger der personen har spilt. */
  seasons: { season: number; played: number; goals: number }[];
  /** Sesonger i karrieren som personfila kjenner (draktnummer, stall), også uten kamper. */
  knownSeasons: number[];
  /** Hvor godt hver sesong er dekket av lagoppstillinger, 0–1. */
  lineupCoverage: Map<number, number>;
  roles: PlayerRoleSpell[];
}

export interface PlayerCard {
  kind: string;
  eyebrow: string | null;
  lines: string[];
  bars: CareerBar[];
  barsCaption: string | null;
  stats: OgStat[];
  alt: string;
}

const POSITIONS: Record<string, string> = { keeper: "Keeper", forsvar: "Forsvar", midtbane: "Midtbane", angrep: "Angrep" };

function year(value: string): string {
  return value.slice(0, 4);
}

function spellText(spell: PlayerRoleSpell): string {
  const from = year(spell.from);
  const to = spell.to ? year(spell.to) : null;
  return to && to !== from ? `${spell.title} ${from}–${to}` : `${spell.title} ${from}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function playerCard(input: PlayerCardInput): PlayerCard {
  const playedSeasons = input.seasons.filter((s) => s.played > 0);
  const played = playedSeasons.reduce((sum, s) => sum + s.played, 0);
  const goals = playedSeasons.reduce((sum, s) => sum + s.goals, 0);

  const careerYears = [...new Set([...playedSeasons.map((s) => s.season), ...input.knownSeasons])].sort((a, b) => a - b);
  const first = careerYears[0] ?? null;
  const last = careerYears.at(-1) ?? null;
  const span = first === null ? null : first === last ? String(first) : `${first}–${last}`;

  // Sesonger i karrieren der arkivet ikke har (alle) lagoppstillingene.
  // Hele spennet, ikke bare årene med kamper: et år midt i karrieren uten
  // oppstillinger er nettopp et år der kampene kan mangle.
  const range = first === null || last === null ? [] : Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const uncovered = range.filter((season) => (input.lineupCoverage.get(season) ?? 0) < LINEUP_COVERAGE);
  const partial = uncovered.length > 0;

  // «Spiller 1955–1965» sier ingenting søylene ikke viser, når kampene er talt.
  const roles = played > 0 ? input.roles.filter((role) => role.category !== "player") : input.roles;
  const roleSpells = roles.slice(0, played > 0 ? 2 : 3).map(spellText);
  const lines = played > 0 && roleSpells.length > 0 ? [`Også ${roleSpells.join(" · ")}`] : roleSpells;

  if (played === 0) {
    const isPlayer = input.position !== null || input.knownSeasons.length > 0;
    if (isPlayer && lines.length === 0 && span) {
      // Ingen kamper betyr ikke null kamper. Enten finnes ikke oppstillingene,
      // eller navnet i kilden er ikke koblet til personen ennå.
      lines.push(uncovered.length === range.length
        ? `Arkivet har ikke lagoppstillinger fra ${span}, så kampene er ikke talt.`
        : "Kampene er ikke koblet til personen ennå.");
    }
    return {
      kind: isPlayer ? "SPILLER" : "PERSON",
      eyebrow: [input.position ? POSITIONS[input.position] ?? null : null, span].filter(Boolean).join(" · ") || "Klubbhistorie",
      lines,
      bars: [],
      barsCaption: null,
      stats: input.roles.length > 1 ? [{ label: "Verv i klubben", value: input.roles.length }] : [],
      alt: input.roles.length > 0
        ? `${input.name}: ${input.roles.slice(0, 3).map(spellText).join(", ")}.`
        : `${input.name} i AaFK-arkivet.`,
    };
  }

  const bars: CareerBar[] = [];
  if (first !== null && last !== null) {
    const bySeason = new Map(playedSeasons.map((s) => [s.season, s.played]));
    for (let season = first; season <= last; season += 1) {
      const covered = (input.lineupCoverage.get(season) ?? 0) >= LINEUP_COVERAGE;
      bars.push({ season, value: bySeason.get(season) ?? (covered ? 0 : null) });
    }
  }

  const stats: OgStat[] = [
    { label: "Kamper", value: played, note: partial ? "med kjent oppstilling" : null },
    { label: "Mål", value: goals, note: partial ? "i de samme kampene" : null },
    { label: playedSeasons.length === 1 ? "Sesong" : "Sesonger", value: playedSeasons.length },
  ];

  const eyebrow = ["Spiller", input.position ? POSITIONS[input.position] ?? null : null, span].filter(Boolean).join(" · ");

  return {
    kind: "SPILLER",
    eyebrow,
    lines,
    bars: bars.length >= 2 ? bars : [],
    barsCaption: bars.length >= 2 ? (bars.some((b) => b.value === null) ? "Kamper per sesong · stiplet: oppstillinger mangler" : "Kamper per sesong") : null,
    stats,
    alt: `${input.name}: ${plural(played, "kamp", "kamper")} og ${plural(goals, "mål", "mål")} for AaFK${span ? ` ${span}` : ""}${partial ? ", talt i kamper med kjent lagoppstilling" : ""}.`,
  };
}

/**
 * Andelen spilte kamper per sesong som har lagoppstilling.
 *
 * Treningskamper telles ikke: de har sjelden oppstilling, og ville gjort hvert
 * år til et år med hull.
 */
export function loadLineupCoverage(): Map<number, number> {
  const db = open();
  try {
    const rows = all<{ season: number; matches: number; with_lineup: number }>(
      db,
      `SELECT m.season, count(DISTINCT m.id) AS matches, count(DISTINCT a.match_id) AS with_lineup
         FROM core_played m
         JOIN core_competitions c ON c.id = m.competition_id
         LEFT JOIN core_appearances a ON a.match_id = m.id
        WHERE c.type <> 'friendly'
        GROUP BY m.season`,
    );
    return new Map(rows.map((r) => [r.season, r.matches === 0 ? 0 : r.with_lineup / r.matches]));
  } finally {
    db.close();
  }
}

/**
 * Kamper spilt og mål per sesong for én spiller.
 *
 * Spilt = startet, eller sto på benken og kom inn (bytte i hendelsene). Mål er
 * AaFK-mål i kampene spilleren spilte.
 */
export function loadPlayerSeasons(where: { personId: string } | { personKey: string }): PlayerCardInput["seasons"] {
  const db = open();
  try {
    const [column, value] = "personId" in where ? ["person_id", where.personId] : ["person_key", where.personKey];
    const extra = "personKey" in where ? " AND a.person_id IS NULL" : "";
    return all<{ season: number; played: number; goals: number }>(
      db,
      `WITH mine AS (
         SELECT a.match_id, a.season, a.name, a.role, m.is_home, m.events
           FROM core_appearances a JOIN core_played m ON m.id = a.match_id
          WHERE a.${column} = ?${extra}
       ),
       played AS (
         SELECT * FROM mine
          WHERE role = 'start'
             OR EXISTS (SELECT 1 FROM json_each(mine.events) e
                         WHERE json_extract(e.value, '$.type') = 'substitution'
                           AND json_extract(e.value, '$.player') = mine.name
                           AND (json_extract(e.value, '$.team') = 'home') = (mine.is_home = 1))
       )
       SELECT season, count(*) AS played,
              sum((SELECT count(*) FROM json_each(played.events) e
                    WHERE json_extract(e.value, '$.type') IN ('goal', 'penalty_goal')
                      AND json_extract(e.value, '$.player') = played.name
                      AND (json_extract(e.value, '$.team') = 'home') = (played.is_home = 1))) AS goals
         FROM played GROUP BY season ORDER BY season`,
      value,
    );
  } finally {
    db.close();
  }
}

/** Kortet for en person med fil eller en spiller kjent fra lagoppstillingene, eller null. */
export function loadPlayerCard(id: string): (PlayerCard & { name: string }) | null {
  const coverage = loadLineupCoverage();

  const person = getPersonById(id);
  if (person) {
    const roles = mergeRoleSpells(getPersonRoles(id))
      .reverse()
      .map((role) => ({ title: role.title, category: role.category, from: role.from_date, to: role.to_date }));
    const card = playerCard({
      name: person.name,
      position: person.position,
      seasons: loadPlayerSeasons({ personId: id }),
      knownSeasons: getPersonSeasons(id).map((s) => s.season),
      lineupCoverage: coverage,
      roles,
    });
    return { ...card, name: person.name };
  }

  const derived = getDerivedPlayerById(id);
  if (!derived) return null;
  const card = playerCard({
    name: derived.name,
    position: null,
    seasons: loadPlayerSeasons({ personKey: derived.personKey }),
    knownSeasons: [],
    lineupCoverage: coverage,
    roles: [],
  });
  return { ...card, name: derived.name };
}
