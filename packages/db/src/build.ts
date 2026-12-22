import { mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crossValidate, loadArchive } from "@aafkstats/schema/load";
import {
  attributeCoaches,
  completeness,
  eventStaffRole,
  isPlaceholderName,
  missingFields,
  nameAt,
  ourEventPeople,
  eventLinkIndex,
  personIndex,
  personKey,
  preferredPersonName,
  toAafkPerspective,
  transferSeason,
  flattenSourceResults,
} from "@aafkstats/schema";
import type { Archive } from "@aafkstats/schema/load";
import type { DeclaredSpell, EventPerson, RegisteredCoach } from "@aafkstats/schema";
import { openForBuild } from "./index.js";

/**
 * Sesongen en kamp hører til når kampene fordeles på trenere.
 *
 * Trenerperiodene er oppgitt i serie-sesonger. Før 1962 gikk serien fra høst
 * til vår, og seriekampene har vårårets nummer: høsten 1954 er sesong 1955.
 * Cupkampene og treningskampene har kalenderåret. Uten dette fikk en cupkamp i
 * august 1954 en annen trener enn seriekampene uka før og uka etter.
 *
 * En kamp hører derfor til seriesesongen den spilles i. Ligger den mellom to
 * sesonger, avgjør høst–vår-årene for seg: se under.
 */
export function coachSeasons<T extends { date: string; season: number; league: number }>(matches: T[]): (T & { season: number })[] {
  const windows = new Map<number, { from: string; to: string }>();
  for (const m of matches) {
    if (!m.league) continue;
    const w = windows.get(m.season);
    if (!w) windows.set(m.season, { from: m.date, to: m.date });
    else {
      if (m.date < w.from) w.from = m.date;
      if (m.date > w.to) w.to = m.date;
    }
  }
  const ordered = [...windows.entries()].sort((a, b) => a[1].from.localeCompare(b[1].from));
  return matches.map((m) => {
    if (m.league) return m;
    const inside = ordered.find(([, w]) => m.date >= w.from && m.date <= w.to);
    if (inside) return { ...m, season: inside[0] };
    // Mellom to sesonger: i høst–vår-årene hører sommeren til sesongen som
    // starter, ellers beholder kampen sitt eget nummer. Kvalifisering i
    // november hører til sesongen som nettopp ble spilt, ikke den neste.
    const next = ordered.find(([, w]) => w.from > m.date);
    const spansYears = next && next[1].from.slice(0, 4) !== next[1].to.slice(0, 4);
    return spansYears ? { ...m, season: next[0] } : m;
  });
}

const schemaSql = () =>
  readFileSync(resolve(fileURLToPath(new URL(".", import.meta.url)), "schema.sql"), "utf8");

/**
 * Viewene som lagres ferdig utregnet, med indeksene oppslagene trenger.
 *
 * Arkivfilen skrives én gang i byggesteget og leses bare etterpå, så et view
 * regnes ut på nytt hver gang noen spør, uten at svaret noen gang endrer seg.
 * For de fleste viewene koster det ingenting. Disse tre er unntakene:
 *
 * - `squad` grupperer alle oppstillingene og teller mål ved å pakke ut
 *   hendelsene i hver kamp i sesongen. Et oppslag på én person som joiner mot
 *   viewet, regner ut hele stallen for alle år (rundt 250 ms), og personsiden
 *   gjorde det tre ganger per side. Det var hovedgrunnen til at byggetiden gikk
 *   fra 3 til 10 minutter i desember 2026.
 * - `match_events` pakker ut JSON-hendelsene i alle kampene.
 * - `goalscorers` gjør det samme og grupperer i tillegg.
 *
 * Definisjonen i schema.sql er fortsatt sannheten: tabellen lages fra viewet,
 * med samme navn, kolonner og radrekkefølge, og viewet fjernes først etterpå.
 * For den som leser datasettet (sidene, API-et og chatten) er forskjellen
 * bare at spørringene går fortere. Ingen andre view bygger på disse, ellers
 * hadde det ikke gått an å bytte dem ut.
 */
export const MATERIALIZED_VIEWS: Record<string, string[]> = {
  squad: ["person_id, season", "season", "person_key"],
  match_events: ["match_id, event_index", "person_id", "season"],
  goalscorers: ["person_id", "season"],
  player_matches: ["person_id", "person_key", "match_id", "season"],
};

function materializeViews(db: ReturnType<typeof openForBuild>): void {
  for (const [name, indexes] of Object.entries(MATERIALIZED_VIEWS)) {
    db.exec(`CREATE TABLE "${name}__materialized" AS SELECT * FROM "${name}"`);
    db.exec(`DROP VIEW "${name}"`);
    db.exec(`ALTER TABLE "${name}__materialized" RENAME TO "${name}"`);
    indexes.forEach((columns, i) => {
      db.exec(`CREATE INDEX "${name}_idx_${i}" ON "${name}" (${columns})`);
    });
  }
}

export interface BuildResult {
  path: string;
  matches: number;
  seasons: number;
  clubs: number;
  sourceResults: number;
  bytes: number;
  durationMs: number;
}

/**
 * Bygger arkivfilen fra en validert YAML-katalog.
 *
 * Filen skrives fra bunnen hver gang i stedet for å oppdateres inkrementelt. Det er
 * både enklest og mest korrekt: resultatet avhenger kun av innholdet i data/, så to
 * bygg av samme commit gir samme fil, og en slettet YAML-fil forsvinner faktisk.
 */
export function buildArchive(archive: Archive, outPath: string): BuildResult {
  const started = Date.now();

  mkdirSync(dirname(outPath), { recursive: true });
  // Rydd bort en tidligere fil. SQLite ville ellers klaget på at tabellene finnes.
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`${outPath}${suffix}`, { force: true });
  }

  const db = openForBuild(outPath);
  db.exec(schemaSql());

  const clubById = new Map(archive.clubs.map((c) => [c.id, c]));
  const venueById = new Map(archive.venues.map((v) => [v.id, v]));
  const competitionById = new Map(archive.competitions.map((c) => [c.id, c]));

  const json = (value: unknown) => JSON.stringify(value);
  const bool = (value: boolean) => (value ? 1 : 0);

  db.exec("BEGIN");
  try {
    const insertClub = db.prepare(
      `INSERT INTO core_clubs (id, name, short_name, identity_key, name_variants, country, city, founded, founded_date, names, aliases, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of archive.clubs) {
      const allVariants = [
        ...(c.nameVariants ?? []),
        ...(c.nameVariants ?? []).map((v) => v.toLowerCase()),
      ];
      insertClub.run(
        c.id, c.name, c.shortName ?? null, c.identityKey ?? null, json([...new Set(allVariants)]),
        c.country, c.city ?? null,
        c.founded ?? null, c.foundedDate ?? null, json(c.names), json(c.aliases), json(c.sources), c.note ?? null,
      );
    }

    const insertVenue = db.prepare(
      `INSERT INTO core_venues (id, name, city, country, capacity, opened, opened_date, closed, closed_date, surface, names, surface_history, home_periods, attendance_records, events, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const v of archive.venues) {
      insertVenue.run(
        v.id, v.name, v.city ?? null, v.country, v.capacity ?? null,
        v.opened ?? null, v.openedDate ?? null, v.closed ?? null, v.closedDate ?? null,
        v.surface ?? null, json(v.names), json(v.surfaceHistory), json(v.homePeriods),
        json(v.attendanceRecords), json(v.events), json(v.sources), v.note ?? null,
      );
    }

    const insertCompetition = db.prepare(
      `INSERT INTO core_competitions (id, name, type, tier, organizer, country, names, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of archive.competitions) {
      insertCompetition.run(
        c.id, c.name, c.type, c.tier ?? null, c.organizer ?? null,
        c.country ?? null, json(c.names), c.note ?? null,
      );
    }

    const insertProvider = db.prepare(
      `INSERT INTO core_providers (id, name, url, priority, license,
         automated_access, public_redistribution, attribution_required,
         permission_status, ingest_decision, permission_requested_at,
         risk_accepted_at, risk_accepted_by,
         terms_checked_at, robots_checked_at, permission_note, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const s of archive.providers) {
      insertProvider.run(
        s.id, s.name, s.url ?? null, s.priority, s.license ?? null,
        s.automatedAccess, s.publicRedistribution, bool(s.attributionRequired),
        s.permissionStatus, s.ingestDecision,
        s.permissionRequestedAt ?? null, s.riskAcceptedAt ?? null, s.riskAcceptedBy ?? null,
        s.termsCheckedAt ?? null, s.robotsCheckedAt ?? null,
        s.permissionNote ?? null, s.note ?? null,
      );
    }

    const insertContribution = db.prepare(
      `INSERT INTO core_contributions (id, scope, target_id, category, text, contributor, submitted_at, verification, source_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const c of archive.contributions) {
      insertContribution.run(
        c.id, c.scope, c.targetId, c.category, c.text,
        c.contributor ?? null, c.submittedAt, c.verification, c.sourceUrl ?? null
      );
    }

    const insertSource = db.prepare(
      `INSERT INTO core_sources (id, parent_source_id, title, source_type, issue, volume, publisher, year,
         urn, author, description, cover_url, access_url, providers)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    // Foreldreseriene må finnes før utgavene når SQLite håndhever fremmednøkkelen.
    // Filnavnrekkefølge er ikke en kontrakt og kan ikke brukes som innsettingsrekkefølge.
    const orderedSources = [...archive.sources].sort((a, b) =>
      Number(a.parentSourceId !== undefined) - Number(b.parentSourceId !== undefined),
    );
    for (const p of orderedSources) {
      insertSource.run(
        p.id, p.parentSourceId ?? null, p.title, p.sourceType, p.issue ?? null, p.volume ?? null, p.publisher ?? null, p.year ?? null,
        p.urn ?? null, p.author ?? null, p.description ?? null,
        p.coverUrl ?? null, p.accessUrl ?? null, json(p.providers ?? [])
      );
    }

    const insertVerificationCase = db.prepare(
      `INSERT INTO core_verification_cases
         (id, status, category, claim, question, context, why_it_matters,
          yes_meaning, no_meaning, inconclusive_meaning, instructions, target_type, target_id,
          target_field, sources, search_hint, newspaper, research_task, estimated_minutes, priority,
          revision, published_at, resolution, source_file)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const item of archive.verificationCases) {
      insertVerificationCase.run(
        item.id, item.status, item.category, item.claim, item.question,
        item.context, item.whyItMatters, item.yesMeaning, item.noMeaning, item.inconclusiveMeaning ?? null,
        json(item.instructions), item.target.type, item.target.id, item.target.field,
        json(item.sources), item.searchHint ?? null, item.newspaper ? json(item.newspaper) : null,
        item.researchTask ? json(item.researchTask) : null, item.estimatedMinutes,
        item.priority, item.revision, item.publishedAt ?? null,
        item.resolution ? json(item.resolution) : null, item.file,
      );
    }

    const insertExtraction = db.prepare(
      `INSERT INTO core_publication_extractions
         (source_id, provider_id, adapter, retrieved_at, ocr_access, pages_expected, pages_processed, pages_failed, content_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertCandidate = db.prepare(
      `INSERT INTO core_fact_candidates
         (source_id, id, kind, page, confidence, keywords, names, years, scores, person_ids, match_ids)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertResolvedRole = db.prepare(
      `INSERT INTO core_resolved_roles
         (source_id, id, page, column_no, person_name, person_id, category, title,
          body, from_date, to_date, confidence, rule)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertResolvedLineup = db.prepare(
      `INSERT INTO core_resolved_lineups
         (source_id, id, page, column_no, season, names, person_ids, confidence)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertSourcePage = db.prepare(
      `INSERT INTO core_source_pages
         (source_id, page, page_no, printed_page, kinds, heading, year_from, year_to, summary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertSourcePageReading = db.prepare(
      `INSERT INTO core_source_page_readings
         (source_id, page, reading_no, purposes, method, read_by, read_at, outcome, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const map of archive.sourcePages) {
      for (const page of map.pages) {
        insertSourcePage.run(
          map.sourceId, page.page, Number(page.page), page.printedPage ?? null, json(page.kinds),
          page.heading ?? null, page.years?.from ?? null, page.years?.to ?? null, page.summary,
        );
        for (const [index, reading] of page.readings.entries()) {
          insertSourcePageReading.run(
            map.sourceId, page.page, index, json(reading.purposes), reading.method, reading.by,
            reading.date, reading.outcome, reading.note ?? null,
          );
        }
      }
    }
    for (const extraction of archive.extractions) {
      insertExtraction.run(
        extraction.sourceId, extraction.providerId, extraction.adapter, extraction.retrievedAt,
        extraction.ocrAccess, extraction.pagesExpected, extraction.pagesProcessed,
        json(extraction.pagesFailed), extraction.contentHash ?? null,
      );
      for (const candidate of extraction.candidates) {
        insertCandidate.run(
          extraction.sourceId, candidate.id, candidate.kind, candidate.page, candidate.confidence,
          json(candidate.keywords), json(candidate.names), json(candidate.years), json(candidate.scores),
          json(candidate.personIds), json(candidate.matchIds),
        );
      }
      for (const role of extraction.resolvedRoles) {
        insertResolvedRole.run(
          extraction.sourceId, role.id, role.page, role.column ?? null,
          role.personName, role.personId ?? null, role.category, role.title,
          role.body ?? null, role.from ?? null, role.to, role.confidence, role.rule,
        );
      }
      for (const lineup of extraction.resolvedLineups) {
        insertResolvedLineup.run(
          extraction.sourceId, lineup.id, lineup.page, lineup.column ?? null,
          lineup.season ?? null, json(lineup.names), json(lineup.personIds), lineup.confidence,
        );
      }
    }

    const insertPerson = db.prepare(
      `INSERT INTO core_people
         (id, person_key, name, nationality, birth_date, birth_place, position, wikidata, sources, conflicts, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertOrganization = db.prepare(
      `INSERT INTO core_organizations (id, name, organization_number, kind, note)
       VALUES (?, ?, ?, ?, ?)`,
    );
    for (const organization of archive.organizations) {
      insertOrganization.run(
        organization.id, organization.name, organization.organizationNumber ?? null,
        organization.kind, organization.note ?? null,
      );
    }
    const insertPersonName = db.prepare(
      `INSERT OR IGNORE INTO core_person_names (person_id, person_key, name, from_season, to_season)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const insertSquadNumber = db.prepare(
      `INSERT INTO core_squad_numbers (person_id, season, number) VALUES (?, ?, ?)`,
    );
    const insertDeclaredSpell = db.prepare(
      `INSERT INTO core_declared_coach_spells (person_id, from_season, to_season, from_date, to_date)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const insertTransfer = db.prepare(
      `INSERT INTO core_transfers
         (person_id, transfer_id, direction, kind, club, club_id, date, season, sources, providers, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertAbsence = db.prepare(
      `INSERT INTO core_absences
         (person_id, absence_id, reason, from_date, until_date, expected_return, doubtful,
          onset_match_id, onset_minute, body_part, injury_kind, surgery, sources, providers, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertOpponentSpell = db.prepare(
      `INSERT INTO core_opponent_spells (person_id, club_id, from_season, to_season, providers, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insertReportedTotal = db.prepare(
      `INSERT INTO core_person_reported_totals
         (person_id, total_no, metric, value, scope, year_from, year_to, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertPersonRole = db.prepare(
      `INSERT INTO core_person_roles
         (person_id, role_id, category, title, organization_id, body, from_date, to_date, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const p of archive.people) {
      insertPerson.run(
        p.id, personKey(p.name), p.name, p.nationality ?? null,
        p.birthDate ?? null, p.birthPlace ?? null, p.position ?? null, p.wikidata ?? null, json(p.sources ?? []), json(p.conflicts), p.note ?? null,
      );
      for (const written of [p.name, ...p.names]) {
        insertPersonName.run(
          p.id, personKey(written), written, p.matchSeasons?.from ?? null, p.matchSeasons?.to ?? null,
        );
      }
      for (const entry of p.squadNumbers) insertSquadNumber.run(p.id, entry.season, entry.number);
      for (const spell of p.opponentSpells ?? []) {
        insertOpponentSpell.run(p.id, spell.clubId, spell.from, spell.to, json(spell.providers), spell.note ?? null);
      }
      for (const spell of p.coachSpells) {
        insertDeclaredSpell.run(p.id, spell.fromSeason, spell.toSeason, spell.fromDate ?? null, spell.toDate ?? null);
      }
      for (const entry of p.transfers) {
        insertTransfer.run(
          p.id, entry.id, entry.direction, entry.kind, entry.club, entry.clubId ?? null,
          entry.date, transferSeason(entry), json(entry.sources), json(entry.providers), entry.note ?? null,
        );
      }
      for (const entry of p.absences ?? []) {
        const surgery = entry.injury?.surgery;
        insertAbsence.run(
          p.id, entry.id, entry.reason, entry.from, entry.until, entry.expectedReturn ?? null, entry.doubtful ? 1 : 0,
          entry.onset?.matchId ?? null, entry.onset?.minute ?? null, entry.injury?.bodyPart ?? null,
          entry.injury?.kind ?? null, surgery === undefined ? null : surgery ? 1 : 0,
          json(entry.sources), json(entry.providers), entry.note ?? null,
        );
      }
      (p.reportedTotals ?? []).forEach((total, index) => {
        insertReportedTotal.run(
          p.id, index, total.metric, total.value, total.scope, total.from ?? null, total.to ?? null,
          json(total.sources), total.note ?? null,
        );
      });
      for (const role of p.roles) {
        insertPersonRole.run(
          p.id, role.id, role.category, role.title, role.organizationId ?? null, role.body ?? null,
          role.from, role.to, json(role.sources), role.note ?? null,
        );
      }
    }

    const insertDeclaredSquadPlayer = db.prepare(
      `INSERT INTO core_declared_squad_players
         (squad_id, season, squad_date, title, player_no, name, person_id, number, position, player_note, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const squad of archive.declaredSquads) {
      squad.players.forEach((player, index) => {
        insertDeclaredSquadPlayer.run(
          squad.id, squad.season, squad.date ?? null, squad.title ?? null, index, player.name,
          player.personId ?? null, player.number ?? null, player.position ?? null, player.note ?? null,
          json(squad.sources), squad.note ?? null,
        );
      });
    }

    const insertOrganizationSnapshotPerson = db.prepare(
      `INSERT INTO core_organization_snapshot_people
         (snapshot_date, organization_id, person_id, observed_title, category, body, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const snapshot of archive.organizationSnapshots) {
      for (const observed of snapshot.people) {
        insertOrganizationSnapshotPerson.run(
          snapshot.date, snapshot.organizationId, observed.personId, observed.observedTitle,
          observed.category, observed.body ?? null, json(snapshot.sources), snapshot.note ?? null,
        );
      }
    }

    const insertSeason = db.prepare(
      `INSERT INTO core_seasons
         (year, competition_id, competition_name, final_position, teams_in_league,
          expected_matches, expected_rounds, head_coach, reported_avg_home_attendance,
          promoted, relegated, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const s of archive.seasons) {
      // Midt i sesongen som referansedato — et navnebytte skjer mellom sesonger,
      // så 1. juli treffer alltid navnet som gjaldt det året.
      const competition = competitionById.get(s.competitionId);
      const competitionName = competition
        ? nameAt(competition.names, competition.name, `${s.year}-07-01`)
        : s.competitionId;
      insertSeason.run(
        s.year, s.competitionId, competitionName, s.finalPosition, s.teamsInLeague ?? null,
        s.expectedMatches ?? null, s.expectedRounds ?? null,
        s.headCoach ?? null, s.reportedAverageHomeAttendance ?? null, bool(s.promoted), bool(s.relegated), json(s.sources), s.note ?? null,
      );
    }

    const insertHistoricalObservation = db.prepare(
      `INSERT INTO core_historical_observations (id, title, text, date, note, sources)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const insertObservationPerson = db.prepare(
      `INSERT INTO observation_people (observation_id, person_id) VALUES (?, ?)`,
    );
    const insertObservationSeason = db.prepare(
      `INSERT INTO observation_seasons (observation_id, season) VALUES (?, ?)`,
    );
    const insertObservationMatch = db.prepare(
      `INSERT INTO observation_matches (observation_id, match_id) VALUES (?, ?)`,
    );
    const insertObservationCompetition = db.prepare(
      `INSERT INTO observation_competitions (observation_id, competition_id) VALUES (?, ?)`,
    );
    const insertObservationVenue = db.prepare(
      `INSERT INTO observation_venues (observation_id, venue_id) VALUES (?, ?)`,
    );
    for (const observation of archive.historicalObservations) {
      insertHistoricalObservation.run(
        observation.id, observation.title, observation.text, observation.date ?? null,
        observation.note ?? null, json(observation.sources),
      );
      for (const personId of observation.personIds) insertObservationPerson.run(observation.id, personId);
      for (const season of observation.seasonYears) insertObservationSeason.run(observation.id, season);
      for (const competitionId of observation.competitionIds) insertObservationCompetition.run(observation.id, competitionId);
      for (const venueId of observation.venueIds) insertObservationVenue.run(observation.id, venueId);
    }

    const insertStanding = db.prepare(
      `INSERT INTO core_standings
         (competition_id, season, position, team, club_id, played, wins, draws,
          losses, goals_for, goals_against, points, outcome, sources, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertProgression = db.prepare(
      `INSERT INTO core_standings_progression
         (competition_id, season, round, position, points, played, goal_difference)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const table of archive.standings) {
      for (const row of table.table) {
        insertStanding.run(
          table.competitionId, table.season, row.position, row.name, row.clubId,
          row.played, row.wins, row.draws, row.losses, row.goalsFor, row.goalsAgainst,
          row.points, row.outcome, json(table.sources ?? []), row.note ?? null,
        );
      }
      for (const point of table.progression) {
        insertProgression.run(
          table.competitionId, table.season, point.round, point.position,
          point.points, point.played, point.goalDifference,
        );
      }
    }

    // Samles under kamploopen og skrives etterpå, når alle navnevariantene er
    // kjent. Se under COMMIT.
    const appearances: { matchId: string; season: number; name: string; role: "start" | "bench" }[] = [];
    // Spillernavnene i hendelsene, på vår egen side. De kobles til personer etter
    // at alle kampene er lest, med samme regel som oppstillingene.
    const eventPeople: EventPerson[] = [];
    const coachMatches: { matchId: string; season: number; date: string; name: string }[] = [];

    const insertMatch = db.prepare(
      `INSERT INTO core_matches (
         id, match_date, date_confidence, kickoff, status,
         competition_id, season, stage, round, round_derived, leg, group_name,
         home_club_id, away_club_id, home_score, away_score,
         home_ht_score, away_ht_score, home_et_score, away_et_score, home_pens, away_pens,
         venue_id, neutral_venue, attendance, referee,
         is_home, opponent_club_id, aafk_score, opponent_score, goal_difference,
         result, after_extra_time, decided_on_pens, won_on_pens,
         competition_name, opponent_name, venue_name,
         events, lineups, stats, report_summary, report_body, report_byline,
         external_reports, providers, sources, confidence, conflicts, tags, aliases,
         completeness, missing_fields, note, source_file
       ) VALUES (${Array.from({ length: 55 }, () => "?").join(", ")})`,
    );

    const insertReport = db.prepare(
      `INSERT INTO reports
         (match_id, date, season, opponent, is_home, result, summary, body, byline, url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const eventLinks = eventLinkIndex(archive.people);
    for (const m of archive.matches) {
      const p = toAafkPerspective(m);

      // Navnene som gjaldt på kampdatoen, slått opp én gang her i stedet for per
      // spørring. nameAt() er den samme funksjonen visningslaget bruker.
      const opponent = clubById.get(p.opponentClubId);
      const competition = competitionById.get(m.competition.id);
      const venue = m.venueId ? venueById.get(m.venueId) : undefined;

      const opponentName = opponent
        ? nameAt(opponent.names, opponent.name, m.date)
        : p.opponentClubId;
      const competitionName = competition
        ? nameAt(competition.names, competition.name, m.date)
        : m.competition.id;
      const venueName = venue ? nameAt(venue.names, venue.name, m.date) : null;

      insertMatch.run(
        m.id, m.date, m.dateConfidence, m.kickoff ?? null, m.status,
        m.competition.id, m.competition.season, m.competition.stage,
        m.competition.round ?? null, bool(m.competition.roundDerived ?? false),
        m.competition.leg ?? null, m.competition.groupName ?? null,
        m.home.clubId, m.away.clubId, m.home.score, m.away.score,
        m.home.halfTimeScore, m.away.halfTimeScore,
        m.extraTime?.home ?? null, m.extraTime?.away ?? null,
        m.penaltyShootout?.home ?? null, m.penaltyShootout?.away ?? null,
        m.venueId ?? null, bool(m.neutralVenue), m.attendance ?? null, m.referee ?? null,
        bool(p.isHome), p.opponentClubId, p.aafkScore, p.opponentScore, p.goalDifference,
        p.result, bool(p.afterExtraTime), bool(p.decidedOnPenalties),
        p.wonOnPenalties === null ? null : bool(p.wonOnPenalties),
        competitionName, opponentName, venueName,
        // Kort til treneren får `staff` også når kilden ikke merket det, så
        // kampsida og match_events viser hvem det gjaldt.
        // En plassholder i stedet for et navn lagres som et mål uten kjent scorer.
        json(m.events.map((e) => {
          const staff = eventStaffRole(m, e);
          const event = staff && !e.staff ? { ...e, staff } : e;
          return event.player !== undefined && isPlaceholderName(event.player) ? { ...event, player: undefined } : event;
        })), m.lineups ? json(m.lineups) : null, m.stats ? json(m.stats) : null,
        m.report?.summary ?? null, m.report?.body ?? null, m.report?.byline ?? null,
        json(m.externalReports ?? []), json(m.providers ?? []), json(m.sources ?? []), m.confidence, json(m.conflicts ?? []),
        json(m.tags ?? []), json(m.aliases ?? {}),
        completeness(m), json(missingFields(m)),
        m.note ?? null, m.file,
      );

      // Oppstillingen på vår egen side av kampen. Motstanderens elleve er
      // registrert, men de er ikke vår stall, og å telle dem ville gjort
      // «spillere i 2011» til 22 i stedet for 11.
      const ours = p.isHome ? m.lineups?.home : m.lineups?.away;
      if (ours) {
        for (const [role, players] of [["start", ours.starters], ["bench", ours.subs]] as const) {
          for (const player of players ?? []) {
            appearances.push({ matchId: m.id, season: m.competition.season, name: player, role });
          }
        }
        if (ours.coach) {
          coachMatches.push({
            matchId: m.id,
            season: m.competition.season,
            date: m.date,
            name: ours.coach,
          });
        }
      }

      eventPeople.push(...ourEventPeople(m, eventLinks));

      if (m.report?.summary || m.report?.body) {
        insertReport.run(
          m.id, m.date, m.competition.season, opponentName, bool(p.isHome),
          p.result, m.report.summary ?? "", m.report.body ?? "",
          m.report.byline ?? "", `/kamp/${m.id}`,
        );
      }
    }

    // Kamprelasjoner må skrives etter kampene de peker på.
    for (const observation of archive.historicalObservations) {
      for (const matchId of observation.matchIds) insertObservationMatch.run(observation.id, matchId);
    }

    // Et kilderesultat kan peke på en kanonisk kamp når en annen kilde har
    // identifisert den sikkert. Kampene må derfor finnes før fremmednøkkelen
    // skrives; ellers feiler det første kilderesultatet med `matchId` i byggingen.
    const insertSourceResult = db.prepare(
      `INSERT INTO core_source_results
         (claim_id, source_id, id, season, source_order, page, date, opponent, opponent_club_id,
          aafk_score, opponent_score, competition_id, status, replay,
          after_extra_time, round, result_group_id, match_id, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const collection of archive.sourceResults) {
      for (const result of flattenSourceResults(collection)) {
        insertSourceResult.run(
          result.claimId, result.sourceId, result.id, result.season, result.order, result.page,
          result.date ?? null,
          result.opponent, result.opponentClubId, result.aafkGoals, result.opponentGoals,
          result.competitionId, result.status, bool(result.replay), bool(result.extraTime),
          result.round, result.resultGroupId ?? null, result.matchId, result.note ?? null,
        );
      }
    }

    // Navnene samles først, slik at hver person kan få én skrivemåte før noe
    // skrives. Å velge den underveis ville gjort svaret avhengig av hvilken kamp
    // som ble lest først.
    const variants = new Map<string, Map<string, number>>();
    const countName = (name: string) => {
      const key = personKey(name);
      const forKey = variants.get(key) ?? new Map<string, number>();
      forKey.set(name, (forKey.get(name) ?? 0) + 1);
      variants.set(key, forKey);
    };
    for (const a of appearances) countName(a.name);
    for (const c of coachMatches) countName(c.name);

    const display = new Map<string, string>();
    for (const [key, forKey] of variants) {
      display.set(key, preferredPersonName([...forKey].map(([name, count]) => ({ name, count }))));
    }

    // Personen avgjøres her, per sesong, og ikke i SQL på navnenøkkelen. To
    // navnebrødre i hver sin epoke har samme nøkkel; det er sesongen som sier
    // hvem av dem som sto i laguttaket. Viewene og nettsidene leser person_id.
    const people = personIndex(archive.people);
    const insertAppearance = db.prepare(
      `INSERT OR IGNORE INTO core_appearances (match_id, season, person_key, person_id, name, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const a of appearances) {
      const key = personKey(a.name);
      insertAppearance.run(
        a.matchId, a.season, key, people.find(a.name, a.season)?.id ?? null, display.get(key) ?? a.name, a.role,
      );
    }

    // Hendelsene får samme nøkkel og samme personoppslag som oppstillingene. Før
    // 1980 finnes nesten ingen oppstillinger, men målscorerne står i referatene;
    // uten denne koblingen telte ikke de målene på personen. Et navn som bare er
    // et etternavn får sin egen nøkkel og kobles ikke: «Nedregård» kan være to,
    // med mindre en personfil har gjort krav på akkurat den hendelsen (`matchEvents`).
    // Da får raden personens egen nøkkel, så alt som grupperer på nøkkelen,
    // samler etternavnet og det fulle navnet på samme person.
    const insertEventPerson = db.prepare(
      `INSERT OR IGNORE INTO core_event_people (match_id, event_index, field, season, person_key, person_id, name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const personById = new Map(archive.people.map((p) => [p.id, p]));
    for (const e of eventPeople) {
      const explicit = e.personId === undefined ? undefined : personById.get(e.personId);
      const person = explicit ?? people.find(e.name, e.season);
      const key = explicit ? personKey(explicit.name) : personKey(e.name);
      insertEventPerson.run(
        e.matchId, e.eventIndex, e.field, e.season, key,
        person?.id ?? null, display.get(key) ?? person?.name ?? e.name,
      );
    }

    // Sparkene i straffesparkkonkurransene. De er ikke mål og holdes utenfor
    // core_event_people, ellers ville de telt i måltotalene. AaFKs skyttere får
    // samme personoppslag som oppstillingene.
    const insertShootoutKick = db.prepare(
      `INSERT INTO core_shootout_kicks
         (match_id, kick_index, side, is_aafk, season, player, person_key, person_id, outcome, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const m of archive.matches) {
      const kicks = m.penaltyShootout?.kicks;
      if (!kicks || kicks.length === 0) continue;
      const ourSide = toAafkPerspective(m).isHome ? "home" : "away";
      kicks.forEach((kick, index) => {
        const ours = kick.team === ourSide;
        const person = ours && kick.player ? people.find(kick.player, m.competition.season) : undefined;
        const key = ours && kick.player ? personKey(kick.player) : null;
        insertShootoutKick.run(
          m.id, index, kick.team, bool(ours), m.competition.season, kick.player ?? null,
          key, person?.id ?? null, kick.outcome, kick.note ?? null,
        );
      });
    }

    const insertCoachMatch = db.prepare(
      `INSERT OR IGNORE INTO core_coach_matches (match_id, season, match_date, person_key, person_id, name)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const registeredCoaches = new Map<string, RegisteredCoach>();
    for (const c of coachMatches) {
      const key = personKey(c.name);
      const personId = people.find(c.name, c.season)?.id ?? null;
      const name = display.get(key) ?? c.name;
      insertCoachMatch.run(c.matchId, c.season, c.date, key, personId, name);
      if (!registeredCoaches.has(c.matchId)) registeredCoaches.set(c.matchId, { key, personId, name });
    }

    // Treneren i hver spilte kamp, også de uten laguttak. Reglene står i
    // attributeCoaches(); her hentes bare kampene og periodene fram.
    const played = coachSeasons(
      db
        .prepare(
          `SELECT m.id, m.match_date AS date, m.season, c.type = 'league' AND m.stage = 'regular_season' AS league
             FROM core_played m JOIN core_competitions c ON c.id = m.competition_id
            ORDER BY m.match_date`,
        )
        .all() as { id: string; date: string; season: number; league: number }[],
    );
    const spells: DeclaredSpell[] = archive.people.flatMap((person) =>
      person.coachSpells.map((spell) => ({
        personId: person.id,
        fromSeason: spell.fromSeason,
        toSeason: spell.toSeason,
        fromDate: spell.fromDate ?? null,
        toDate: spell.toDate ?? null,
      })),
    );
    const insertMatchCoach = db.prepare(
      `INSERT INTO core_match_coaches (match_id, basis, coach_season, person_id, person_key, name, candidates)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const seasonOf = new Map(played.map((m) => [m.id, m.season]));
    for (const a of attributeCoaches(played, registeredCoaches, spells)) {
      insertMatchCoach.run(a.matchId, a.basis, seasonOf.get(a.matchId)!, a.personId, a.personKey, a.name, json(a.candidates));
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    db.close();
    throw err;
  }

  materializeViews(db);

  // Pakk filen tett og bygg statistikk, så spørreplanleggeren tar gode valg.
  db.exec("ANALYZE");
  db.exec("VACUUM");
  db.close();

  return {
    path: outPath,
    matches: archive.matches.length,
    seasons: archive.seasons.length,
    clubs: archive.clubs.length,
    sourceResults: archive.sourceResults.reduce((sum, collection) => sum + collection.seasons.reduce((seasonSum, season) => seasonSum + season.results.length, 0), 0),
    bytes: statSync(outPath).size,
    durationMs: Date.now() - started,
  };
}

/** Laster, validerer og bygger. Kaster hvis arkivet ikke validerer. */
export async function loadValidateAndBuild(
  dataRoot: string,
  outPath: string,
): Promise<BuildResult> {
  const archive = await loadArchive(dataRoot);
  const issues = [...archive.issues, ...crossValidate(archive)];
  if (issues.length > 0) {
    throw new Error(
      `${issues.length} valideringsfeil — kjør «pnpm validate» for detaljer.\n` +
        "Bygger ikke: en halvgyldig database er verre enn ingen.",
    );
  }
  if (archive.matches.length === 0 && archive.clubs.length === 0) {
    throw new Error(`Fant ingen data i ${dataRoot}`);
  }
  return buildArchive(archive, outPath);
}
