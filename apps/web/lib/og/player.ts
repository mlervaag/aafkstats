import { all, open } from "@aafkstats/db";
import { getPlayerMatches, type PlayerIdentity } from "@aafkstats/query/services/player-matches";
import { getDerivedPlayerById } from "@/lib/derived-players";
import { played as hasPlayed } from "@/lib/player-career";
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

  // Spennet er årene på banen, som på spillersiden («Kamper 2001–2014»). År
  // spilleren bare sto i stallen, tas med bare når ingen kamper er kjent.
  const careerYears = played > 0
    ? playedSeasons.map((s) => s.season).sort((a, b) => a - b)
    : [...new Set(input.knownSeasons)].sort((a, b) => a - b);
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
      // Et år uten fullstendige oppstillinger er stiplet også når noen kamper er
      // kjent, for eksempel fra målene: en søyle der ville sett ut som hele året.
      const covered = (input.lineupCoverage.get(season) ?? 0) >= LINEUP_COVERAGE;
      bars.push({ season, value: covered ? bySeason.get(season) ?? 0 : null });
    }
  }

  const stats: OgStat[] = [
    { label: "Kamper", value: played, note: partial ? "ikke komplett" : null },
    { label: "Mål", value: goals },
    { label: playedSeasons.length === 1 ? "Sesong" : "Sesonger", value: playedSeasons.length },
  ];

  const eyebrow = ["Spiller", input.position ? POSITIONS[input.position] ?? null : null, span].filter(Boolean).join(" · ");

  return {
    kind: "SPILLER",
    eyebrow,
    lines,
    // Er alle årene ukjente, sier søylene ingenting tallene ikke sier bedre.
    bars: bars.length >= 2 && bars.some((b) => b.value !== null) ? bars : [],
    barsCaption: bars.length >= 2 && bars.some((b) => b.value !== null) ? (bars.some((b) => b.value === null) ? "Kamper per sesong · stiplet: oppstillinger mangler" : "Kamper per sesong") : null,
    stats,
    alt: `${input.name}: ${plural(played, "kamp", "kamper")} og ${plural(goals, "mål", "mål")} for AaFK${span ? ` ${span}` : ""}${partial ? " (kamptallet er ikke komplett)" : ""}.`,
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
 * Samme spørring og samme regel for «spilt» som spillersiden (`getPlayerMatches`
 * og `played` i `lib/player-career.ts`), og målene telles som i `totals`. Bildet
 * og siden kan da ikke vise hvert sitt tall.
 */
export function loadPlayerSeasons(who: PlayerIdentity): PlayerCardInput["seasons"] {
  const bySeason = new Map<number, { season: number; played: number; goals: number }>();
  for (const match of getPlayerMatches(who)) {
    const row = bySeason.get(match.season) ?? { season: match.season, played: 0, goals: 0 };
    if (hasPlayed(match)) row.played += 1;
    row.goals += match.goals.length;
    bySeason.set(match.season, row);
  }
  return [...bySeason.values()].sort((a, b) => a.season - b.season);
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
