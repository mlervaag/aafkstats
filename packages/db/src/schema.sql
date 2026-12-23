-- SQLite-skjemaet for arkivet.
--
-- Bygges fra data/ ved hver utrulling og legges ved som en fil i funksjonsbunten.
-- Siden git er sannheten, kan dataene ikke endre seg mellom to utrullinger — et
-- byggetidsøyeblikksbilde er derfor alltid ferskt, ikke en cache som kan bli utdatert.
--
-- SQLite har ingen skjemaer, så skillet mellom internt og publisert uttrykkes med
-- navn: tabeller med core_-prefiks er interne, og viewene uten prefiks er den
-- offentlige kontrakten som nettstedet og spørrefunksjonen leser fra. Senere API- og
-- MCP-grensesnitt skal bruke den samme kontrakten når de blir bygget.

PRAGMA journal_mode = OFF;
PRAGMA synchronous = OFF;

-- ── Interne tabeller ────────────────────────────────────────────────────────

CREATE TABLE core_clubs (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  short_name  TEXT,
  identity_key TEXT,
  name_variants TEXT NOT NULL DEFAULT '[]', -- JSON
  country     TEXT NOT NULL DEFAULT 'NO',
  city        TEXT,
  founded     INTEGER,
  founded_date TEXT,
  names       TEXT NOT NULL DEFAULT '[]',   -- JSON
  aliases     TEXT NOT NULL DEFAULT '{}',   -- JSON
  sources     TEXT NOT NULL DEFAULT '[]',   -- JSON
  note        TEXT
);

CREATE TABLE core_venues (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  city      TEXT,
  country   TEXT NOT NULL DEFAULT 'NO',
  capacity  INTEGER,
  opened    INTEGER,
  opened_date TEXT,
  closed    INTEGER,
  closed_date TEXT,
  surface   TEXT CHECK (surface IN ('gravel','grass','artificial_turf')),
  names     TEXT NOT NULL DEFAULT '[]',
  surface_history TEXT NOT NULL DEFAULT '[]',
  home_periods TEXT NOT NULL DEFAULT '[]',
  attendance_records TEXT NOT NULL DEFAULT '[]',
  events    TEXT NOT NULL DEFAULT '[]',
  sources   TEXT NOT NULL DEFAULT '[]',
  note      TEXT
);

CREATE TABLE core_competitions (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL
               CHECK (type IN ('league','national_cup','european','friendly','playoff')),
  tier       INTEGER,
  organizer  TEXT,
  country    TEXT,
  names      TEXT NOT NULL DEFAULT '[]',
  note       TEXT
);

CREATE TABLE core_providers (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  url       TEXT,
  priority  INTEGER NOT NULL,
  license   TEXT,
  -- Rettighetsstatus. «Kan hentes» og «kan publiseres» er to forskjellige
  -- spørsmål, og de holdes derfor i hvert sitt felt.
  automated_access       TEXT NOT NULL DEFAULT 'unknown',
  public_redistribution  TEXT NOT NULL DEFAULT 'unknown',
  attribution_required   INTEGER NOT NULL DEFAULT 0,
  -- Hva motparten har sagt. Vår egen beslutning ligger i ingest_decision, og de
  -- to er ulike spørsmål: RSSSF er forespurt uten svar, og videreført likevel.
  permission_status      TEXT NOT NULL DEFAULT 'pending',
  ingest_decision        TEXT NOT NULL DEFAULT 'pending',
  permission_requested_at TEXT,
  risk_accepted_at       TEXT,
  risk_accepted_by       TEXT,
  terms_checked_at       TEXT,
  robots_checked_at      TEXT,
  permission_note        TEXT,
  note      TEXT
);

CREATE TABLE core_seasons (
  year             INTEGER PRIMARY KEY,
  competition_id   TEXT NOT NULL REFERENCES core_competitions(id),
  -- Navnet konkurransen hadde det året, slått opp ved bygging på samme måte som
  -- for kampene. Uten dette sier sesongsiden «Eliteserien» for 2005 mens kampene
  -- samme år sier «Tippeligaen» — to svar på samme spørsmål.
  competition_name TEXT NOT NULL,
  final_position   INTEGER,
  teams_in_league  INTEGER,
  -- Forventet omfang, oppgitt for hånd. Brukes bare når sluttabellen ikke svarer;
  -- se coverage_evidence i seasons-viewet.
  expected_matches INTEGER,
  expected_rounds  INTEGER,
  head_coach       TEXT,
  -- Snittet en publikasjon oppgir for hjemmekampene i serien. Ikke regnet ut.
  reported_avg_home_attendance INTEGER,
  promoted         INTEGER NOT NULL DEFAULT 0,
  relegated        INTEGER NOT NULL DEFAULT 0,
  sources          TEXT NOT NULL DEFAULT '[]',
  note             TEXT
);

-- Korte, redaksjonelt kontrollerte historiske fakta. Relasjonene er normalisert
-- fordi samme hendelse skal kunne vises på flere sider uten å kopieres.
CREATE TABLE core_historical_observations (
  id       TEXT PRIMARY KEY,
  title    TEXT NOT NULL,
  text     TEXT NOT NULL,
  date     TEXT,
  note     TEXT,
  sources  TEXT NOT NULL
);

CREATE TABLE observation_people (
  observation_id TEXT NOT NULL REFERENCES core_historical_observations(id),
  person_id TEXT NOT NULL REFERENCES core_people(id),
  PRIMARY KEY (observation_id, person_id)
);
CREATE TABLE observation_seasons (
  observation_id TEXT NOT NULL REFERENCES core_historical_observations(id),
  season INTEGER NOT NULL,
  PRIMARY KEY (observation_id, season)
);
CREATE TABLE observation_matches (
  observation_id TEXT NOT NULL REFERENCES core_historical_observations(id),
  match_id TEXT NOT NULL REFERENCES core_matches(id),
  PRIMARY KEY (observation_id, match_id)
);
CREATE TABLE observation_competitions (
  observation_id TEXT NOT NULL REFERENCES core_historical_observations(id),
  competition_id TEXT NOT NULL REFERENCES core_competitions(id),
  PRIMARY KEY (observation_id, competition_id)
);
CREATE TABLE observation_venues (
  observation_id TEXT NOT NULL REFERENCES core_historical_observations(id),
  venue_id TEXT NOT NULL REFERENCES core_venues(id),
  PRIMARY KEY (observation_id, venue_id)
);

-- Sluttabellen for én konkurranse i én sesong, og AaFKs vei gjennom den.
--
-- Lagene bærer kildens eget navn. En divisjon har seksten lag og AaFK har aldri
-- møtt alle, så en klubbrad per lag ville betydd rundt 40 klubber i arkivet uten
-- en eneste kamp. `club_id` settes for dem vi kjenner fra før, og er NULL for
-- resten — en normal tilstand, ikke et hull.
CREATE TABLE core_standings (
  competition_id   TEXT NOT NULL REFERENCES core_competitions(id),
  season           INTEGER NOT NULL,
  position         INTEGER NOT NULL,
  team             TEXT NOT NULL,
  club_id          TEXT REFERENCES core_clubs(id),
  played           INTEGER NOT NULL,
  wins             INTEGER NOT NULL,
  draws            INTEGER NOT NULL,
  losses           INTEGER NOT NULL,
  goals_for        INTEGER NOT NULL,
  goals_against    INTEGER NOT NULL,
  -- Poeng slik tabellen viser dem. Regnes ikke ut: poengtrekk finnes, og to
  -- poeng for seier gjaldt til 1987.
  points           INTEGER NOT NULL,
  outcome          TEXT NOT NULL DEFAULT 'none'
                     CHECK (outcome IN ('promoted','relegated','promotion_playoff',
                                        'relegation_playoff','playoff','none')),
  sources          TEXT NOT NULL DEFAULT '[]',
  note             TEXT,
  PRIMARY KEY (competition_id, season, position)
);

-- AaFKs plassering etter hver runde, regnet ut ved innhøsting av kildens fulle
-- runderekke. Kampene bak utregningen lagres ikke; se packages/schema/src/standings.ts.
CREATE TABLE core_standings_progression (
  competition_id   TEXT NOT NULL REFERENCES core_competitions(id),
  season           INTEGER NOT NULL,
  round            INTEGER NOT NULL,
  position         INTEGER NOT NULL,
  points           INTEGER NOT NULL,
  played           INTEGER NOT NULL,
  goal_difference  INTEGER NOT NULL,
  PRIMARY KEY (competition_id, season, round)
);

-- Personer det er noe å si om: draktnummer, posisjon, nasjonalitet, Wikidata-ID
-- eller en trenerperiode fra før kampdataene rekker. De fleste som har spilt har
-- ingen rad her, og finnes bare som et navn i en oppstilling.
--
-- person_key er den samme nøkkelen core_appearances bruker, slik at stallen kan
-- slås opp mot registeret uten å gjette.
CREATE TABLE core_people (
  id           TEXT PRIMARY KEY,
  person_key   TEXT NOT NULL,
  name         TEXT NOT NULL,
  nationality  TEXT,
  birth_date   TEXT,
  birth_place  TEXT,
  position     TEXT CHECK (position IN ('keeper','forsvar','midtbane','angrep')),
  wikidata     TEXT,
  sources      TEXT NOT NULL DEFAULT '[]',
  -- Kilder som er uenige om et verv. At de er uenige er en opplysning i seg
  -- selv, og den skal kunne vises — ikke bare ligge i YAML-en.
  conflicts    TEXT NOT NULL DEFAULT '[]',
  note         TEXT
);

-- Juridiske og organisatoriske enheter må være eksplisitte. «AaFK» og
-- «Ålesund Fotball AS» kan ha parallelle lederroller uten å være samme organ.
CREATE TABLE core_organizations (
  id                   TEXT PRIMARY KEY,
  name                 TEXT NOT NULL,
  organization_number  TEXT,
  kind                 TEXT NOT NULL CHECK (kind IN ('club','company','stadium')),
  note                 TEXT
);

-- Skrivemåtene en person er kjent under, én rad per form. Brukes til å knytte et
-- navn fra en oppstilling til registeret når kildene staver det ulikt.
--
-- from_season og to_season er personfilas matchSeasons. De er satt bare når to
-- personer deler et navn i hver sin epoke, og da er det sesongen som skiller dem.
-- Koblingen er allerede gjort i byggesteget (core_appearances.person_id);
-- kolonnene er her så den kan forklares og etterprøves.
CREATE TABLE core_person_names (
  person_id    TEXT NOT NULL REFERENCES core_people(id),
  person_key   TEXT NOT NULL,
  name         TEXT NOT NULL,
  from_season  INTEGER,
  to_season    INTEGER,
  PRIMARY KEY (person_key, person_id)
);

CREATE TABLE core_squad_numbers (
  person_id    TEXT NOT NULL REFERENCES core_people(id),
  season       INTEGER NOT NULL,
  number       INTEGER NOT NULL,
  PRIMARY KEY (person_id, season)
);

-- Kildeførte overganger inn til og ut av klubben.
--
-- Holdt utenfor squad med vilje: squad er utledet av oppstillingene og vet at
-- noen var med, mens dette er kildens påstand om hvorfor han kom eller forsvant.
-- De to skal ikke summeres, og den ene utleder ikke den andre.
--
-- club er kildens egen skrivemåte og club_id arkivets klubb, når klubben finnes
-- der. Klubbkatalogen inneholder motstandere, og en spiller går ofte til en
-- klubb AaFK aldri har møtt — da er club_id tom, og det er ikke en mangel.
CREATE TABLE core_transfers (
  person_id    TEXT NOT NULL REFERENCES core_people(id),
  transfer_id  TEXT NOT NULL,
  direction    TEXT NOT NULL CHECK (direction IN ('in','out')),
  kind         TEXT NOT NULL CHECK (kind IN
                 ('transfer','loan','loan_return','free','academy','released','retired')),
  club         TEXT,
  club_id      TEXT REFERENCES core_clubs(id),
  date         TEXT NOT NULL,
  -- Materialisert ved bygging framfor utledet i viewet, slik at sesongsiden er
  -- ett oppslag og ikke en strengoperasjon per rad.
  season       INTEGER NOT NULL,
  sources      TEXT NOT NULL,
  -- Nettmeldinger hører hjemme her og ikke i core_sources: en klubbmelding er
  -- ikke et dokument med sidetall, og én source-fil per nyhetssak ville fylt
  -- publikasjonskatalogen med lenker.
  providers    TEXT NOT NULL DEFAULT '[]',
  note         TEXT,
  PRIMARY KEY (person_id, transfer_id)
);

CREATE INDEX idx_transfers_season ON core_transfers(season);

-- Skader og annet fravær slik en kilde har offentliggjort dem. «Kamper borte»
-- lagres ikke: det regnes fra oppstillingene, så tallet følger kamplista.
CREATE TABLE core_absences (
  person_id        TEXT NOT NULL REFERENCES core_people(id),
  absence_id       TEXT NOT NULL,
  reason           TEXT NOT NULL CHECK (reason IN ('injury','illness','suspension','international','other')),
  from_date        TEXT NOT NULL,
  until_date       TEXT,
  expected_return  TEXT,
  doubtful         INTEGER NOT NULL DEFAULT 0,
  -- Ingen fremmednøkkel: personene bygges før kampene. Valideringen sjekker kampen.
  onset_match_id   TEXT,
  onset_minute     INTEGER,
  body_part        TEXT,
  injury_kind      TEXT,
  surgery          INTEGER,
  sources          TEXT NOT NULL,
  providers        TEXT NOT NULL DEFAULT '[]',
  note             TEXT,
  PRIMARY KEY (person_id, absence_id)
);

-- Perioder en AaFK-spiller var i en annen klubb, bekreftet av en kilde. Navnet i
-- den klubbens oppstilling mot AaFK i disse sesongene er da personen. Uten en
-- slik periode kobles motstandernes navn aldri til personer.
CREATE TABLE core_opponent_spells (
  person_id    TEXT NOT NULL REFERENCES core_people(id),
  club_id      TEXT NOT NULL REFERENCES core_clubs(id),
  from_season  INTEGER NOT NULL,
  to_season    INTEGER NOT NULL,
  providers    TEXT NOT NULL,
  note         TEXT
);

CREATE INDEX idx_opponent_spells_club ON core_opponent_spells(club_id);

-- Summer en publikasjon oppgir for en person (mål, kamper), med periode og omfang.
-- Kildens tall, ikke arkivets telling; se person_reported_totals.
CREATE TABLE core_person_reported_totals (
  person_id  TEXT NOT NULL REFERENCES core_people(id),
  total_no   INTEGER NOT NULL,
  metric     TEXT NOT NULL CHECK (metric IN ('goals','appearances')),
  value      INTEGER NOT NULL,
  scope      TEXT NOT NULL CHECK (scope IN ('all_matches','eliteserien')),
  year_from  INTEGER,
  year_to    INTEGER,
  sources    TEXT NOT NULL,
  note       TEXT,
  PRIMARY KEY (person_id, total_no)
);

-- Trenerperioder oppgitt av en kilde, ikke utledet av kampene. Se coach_spells.
CREATE TABLE core_declared_coach_spells (
  person_id    TEXT NOT NULL REFERENCES core_people(id),
  from_season  INTEGER NOT NULL,
  to_season    INTEGER,
  -- Dagen perioden begynte og sluttet, der kilden oppgir den. De fleste eldre
  -- periodene har bare årstall, og da står disse tomme.
  from_date    TEXT,
  to_date      TEXT,
  PRIMARY KEY (person_id, from_season)
);

-- Kildeførte roller utenfor den kampavledede spiller- og trenerstatistikken.
-- Samme person kan være spiller, formann og æresmedlem i ulike perioder.
CREATE TABLE core_person_roles (
  person_id    TEXT NOT NULL REFERENCES core_people(id),
  role_id      TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN
                 ('player','coach','sporting_staff','board','administration','honorary','founder','project')),
  title        TEXT NOT NULL,
  organization_id TEXT REFERENCES core_organizations(id),
  body         TEXT,
  from_date    TEXT NOT NULL,
  to_date      TEXT,
  sources      TEXT NOT NULL,
  note         TEXT,
  PRIMARY KEY (person_id, role_id)
);

CREATE INDEX idx_person_roles_category_dates
ON core_person_roles(category, from_date, to_date);

CREATE INDEX idx_person_roles_body_dates
ON core_person_roles(body, from_date, to_date);

-- Et snapshot sier hvem som er observert i en rolle på én dato. Det må holdes
-- atskilt fra rolleperioder, fordi observasjonsdatoen ikke er en startdato.
CREATE TABLE core_organization_snapshot_people (
  snapshot_date  TEXT NOT NULL,
  organization_id TEXT NOT NULL REFERENCES core_organizations(id),
  person_id      TEXT NOT NULL REFERENCES core_people(id),
  observed_title TEXT NOT NULL,
  category       TEXT NOT NULL CHECK (category IN
                   ('player','coach','sporting_staff','board','administration','honorary','founder','project')),
  body           TEXT,
  sources        TEXT NOT NULL,
  note           TEXT,
  PRIMARY KEY (snapshot_date, organization_id, person_id, observed_title)
);

-- Stallister slik en publikasjon oppgir dem (data/squads/). En samtidig liste,
-- ikke en utledning av kampene: et navn her er ikke bevis for at spilleren spilte.
CREATE TABLE core_declared_squad_players (
  squad_id    TEXT NOT NULL,
  season      INTEGER NOT NULL,
  squad_date  TEXT,
  title       TEXT,
  player_no   INTEGER NOT NULL,
  name        TEXT NOT NULL,
  person_id   TEXT REFERENCES core_people(id),
  number      INTEGER,
  position    TEXT CHECK (position IN ('keeper','forsvar','midtbane','angrep')),
  player_note TEXT,
  sources     TEXT NOT NULL,
  note        TEXT,
  PRIMARY KEY (squad_id, player_no)
);
CREATE INDEX declared_squad_season_idx ON core_declared_squad_players (season);
CREATE INDEX declared_squad_person_idx ON core_declared_squad_players (person_id);

-- Én rad per spiller per kamp. Utledet av lineups ved bygging, ikke lagret i
-- data/ — oppstillingen ligger allerede på kampen, og en egen fil per opptreden
-- ville vært samme opplysning to steder.
--
-- person_key slår sammen skrivemåter av samme navn; se personKey() i
-- packages/schema. name er den skrivemåten vi viser.
--
-- person_id er personfila navnet hører til den sesongen, avgjort i byggesteget
-- med personIndex(). Navnenøkkelen alene holder ikke: Sigurd Tafjord i 1957 og
-- Sigurd Tafjord i 2016 er to personer. NULL betyr at ingen fil dekker navnet.
CREATE TABLE core_appearances (
  match_id    TEXT NOT NULL REFERENCES core_matches(id),
  season      INTEGER NOT NULL,
  person_key  TEXT NOT NULL,
  person_id   TEXT REFERENCES core_people(id),
  name        TEXT NOT NULL,
  -- 'start' eller 'bench'. Benken er de som sto oppført, ikke nødvendigvis de
  -- som kom inn: kilden skiller ikke, og å påstå noe annet ville vært å gjette.
  role        TEXT NOT NULL CHECK (role IN ('start','bench')),
  PRIMARY KEY (match_id, person_key)
);
-- people-viewet teller kampene per personfil. Uten indeksen leser hver rad der
-- hele tabellen.
CREATE INDEX appearances_person_idx ON core_appearances (person_id);

-- Én rad per AaFK-spiller som er nevnt i en kamphendelse: målscorer, kortet
-- spiller, innbytter, målgiver eller spilleren som gikk ut. Utledet av
-- events ved bygging, med samme person_key og samme personoppslag per sesong
-- som core_appearances.
--
-- Før 1980 har arkivet nesten ingen oppstillinger, men målscorerne står i
-- referatene. Uten denne tabellen telte ikke de målene på noen person.
-- Motstanderens spillere er holdt utenfor av samme grunn som i oppstillingene.
-- Et selvmål står på laget som fikk målet; er det ført på motstanderen, var
-- det en av våre som laget det, og raden er med.
CREATE TABLE core_event_people (
  match_id     TEXT NOT NULL REFERENCES core_matches(id),
  event_index  INTEGER NOT NULL,
  field        TEXT NOT NULL CHECK (field IN ('player','assist','player_off')),
  season       INTEGER NOT NULL,
  person_key   TEXT NOT NULL,
  person_id    TEXT REFERENCES core_people(id),
  name         TEXT NOT NULL,
  PRIMARY KEY (match_id, event_index, field)
);
CREATE INDEX event_people_person_idx ON core_event_people (person_id);
CREATE INDEX event_people_key_idx ON core_event_people (person_key);

-- Én rad per spark i en straffesparkkonkurranse, i den rekkefølgen de ble tatt.
-- Utledet av penaltyShootout.kicks ved bygging.
--
-- Sparkene er ikke mål og står med vilje utenfor core_event_people: der teller
-- de i måltotalene. Bare AaFKs skyttere kobles til en person, med samme
-- personoppslag per sesong som oppstillingene.
CREATE TABLE core_shootout_kicks (
  match_id     TEXT NOT NULL REFERENCES core_matches(id),
  kick_index   INTEGER NOT NULL,
  side         TEXT NOT NULL CHECK (side IN ('home','away')),
  is_aafk      INTEGER NOT NULL CHECK (is_aafk IN (0,1)),
  season       INTEGER NOT NULL,
  player       TEXT,
  person_key   TEXT,
  person_id    TEXT REFERENCES core_people(id),
  outcome      TEXT NOT NULL CHECK (outcome IN ('scored','saved','missed')),
  note         TEXT,
  PRIMARY KEY (match_id, kick_index)
);
CREATE INDEX shootout_kicks_person_idx ON core_shootout_kicks (person_id);

-- Én rad per trener per kamp. Samme utledning, fra lineups.coach.
--
-- person_id avgjøres i byggesteget med personIndex(), som for spillerne. NULL
-- betyr at treneren ikke har personfil, som en vikar i én kamp.
CREATE TABLE core_coach_matches (
  match_id    TEXT NOT NULL PRIMARY KEY REFERENCES core_matches(id),
  season      INTEGER NOT NULL,
  match_date  TEXT NOT NULL,
  person_key  TEXT NOT NULL,
  person_id   TEXT REFERENCES core_people(id),
  name        TEXT NOT NULL
);

-- Hovedtreneren i hver spilte kamp, og hvor arkivet vet det fra.
--
-- Laguttaket har trener bare fra 2010. For årene før fordeles kampene etter
-- trenerperiodene på personfilene, med attributeCoaches() i packages/schema.
-- basis sier hvilken regel som ga svaret, slik at en side aldri viser et
-- utregnet tall som om det var registrert:
--   registered  treneren står i laguttaket
--   adjacent    samme trener står på kampen før og kampen etter
--   period      bare én trener hadde en periode som dekker kampen
--   unresolved  flere trenere kan ha hatt laget; candidates lister dem
--   unknown     ingen trener er kjent
CREATE TABLE core_match_coaches (
  match_id    TEXT NOT NULL PRIMARY KEY REFERENCES core_matches(id),
  basis       TEXT NOT NULL CHECK (basis IN ('registered','adjacent','period','unresolved','unknown')),
  -- Seriesesongen kampen hører til når den fordeles på trenere. Ulik season
  -- bare for cup- og treningskamper i høst–vår-årene; se coachSeasons() i build.ts.
  coach_season INTEGER NOT NULL,
  person_id   TEXT REFERENCES core_people(id),
  person_key  TEXT,
  name        TEXT,
  candidates  TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX match_coaches_person_idx ON core_match_coaches (person_id);

CREATE TABLE core_matches (
  id               TEXT PRIMARY KEY,
  match_date       TEXT NOT NULL,          -- 'YYYY-MM-DD'. Sorterer riktig som tekst.
  date_confidence  TEXT NOT NULL DEFAULT 'exact'
                     CHECK (date_confidence IN ('exact','month','year')),
  kickoff          TEXT,
  status           TEXT NOT NULL
                     CHECK (status IN ('scheduled','played','abandoned','awarded','cancelled','postponed')),

  competition_id   TEXT NOT NULL REFERENCES core_competitions(id),
  season           INTEGER NOT NULL,
  stage            TEXT NOT NULL DEFAULT 'regular_season',
  round            INTEGER,
  -- 1 når runden er avledet av kamprekkefølgen og ikke oppgitt i en kilde.
  round_derived    INTEGER NOT NULL DEFAULT 0,
  leg              INTEGER,
  group_name       TEXT,

  home_club_id     TEXT NOT NULL REFERENCES core_clubs(id),
  away_club_id     TEXT NOT NULL REFERENCES core_clubs(id),
  home_score       INTEGER,
  away_score       INTEGER,
  home_ht_score    INTEGER,
  away_ht_score    INTEGER,
  home_et_score    INTEGER,
  away_et_score    INTEGER,
  home_pens        INTEGER,
  away_pens        INTEGER,

  venue_id         TEXT REFERENCES core_venues(id),
  neutral_venue    INTEGER NOT NULL DEFAULT 0,
  attendance       INTEGER,
  referee          TEXT,

  -- Avledet ved bygging av toAafkPerspective() i packages/schema, ikke i SQL.
  -- Én implementasjon delt av databasen og testene, så de ikke kan bli uenige.
  is_home          INTEGER NOT NULL,
  opponent_club_id TEXT NOT NULL REFERENCES core_clubs(id),
  aafk_score       INTEGER,
  opponent_score   INTEGER,
  goal_difference  INTEGER,
  result           TEXT CHECK (result IN ('S','U','T')),
  after_extra_time INTEGER NOT NULL DEFAULT 0,
  decided_on_pens  INTEGER NOT NULL DEFAULT 0,
  won_on_pens      INTEGER,

  -- Navnene som gjaldt på kampdatoen, slått opp ved bygging.
  --
  -- I Postgres-utkastet var dette en SQL-funksjon som kjørte per rad per spørring.
  -- Her er det løst én gang: navnet for en gitt kampdato kan aldri endre seg, så
  -- oppslaget hører hjemme i byggesteget. Enklere og raskere.
  competition_name TEXT NOT NULL,
  opponent_name    TEXT NOT NULL,
  venue_name       TEXT,

  events           TEXT NOT NULL DEFAULT '[]',
  lineups          TEXT,
  stats            TEXT,
  report_summary   TEXT,
  report_body      TEXT,
  report_byline    TEXT,
  external_reports TEXT NOT NULL DEFAULT '[]',
  providers        TEXT NOT NULL DEFAULT '[]',
  confidence       TEXT NOT NULL DEFAULT 'probable'
                     CHECK (confidence IN ('confirmed','probable','disputed')),
  conflicts        TEXT NOT NULL DEFAULT '[]',
  tags             TEXT NOT NULL DEFAULT '[]',
  aliases          TEXT NOT NULL DEFAULT '{}',
  completeness     REAL NOT NULL DEFAULT 0,
  missing_fields   TEXT NOT NULL DEFAULT '[]',
  sources          TEXT NOT NULL DEFAULT '[]',
  note             TEXT,
  source_file      TEXT NOT NULL
);

CREATE INDEX matches_date_idx        ON core_matches (match_date DESC);
CREATE INDEX matches_season_idx      ON core_matches (season);
CREATE INDEX matches_opponent_idx    ON core_matches (opponent_club_id);
CREATE INDEX matches_competition_idx ON core_matches (competition_id);
CREATE INDEX matches_result_idx      ON core_matches (result);

-- Kampene som har funnet sted.
--
-- Én definisjon av «spilt», delt av alle aggregatene. Regelen sto tidligere tre
-- steder: `seasons` tok bare 'played', `opponents` talte kamper på én måte og
-- seire på en annen, og nettstedet hadde sin egen streng. Samme kamp kunne
-- dermed telles i forsidens totalsum og mangle i sesongsammendraget.
--
-- 'awarded' er med fordi en kamp avgjort på grønt bord har et resultat og ligger
-- bak oss. 'abandoned' er ikke med: en avbrutt kamp har ingen sluttstilling.
-- Statuslista er den samme som PLAYED_STATUSES i packages/db/src/index.ts, og
-- en test feiler hvis de to skiller lag.
CREATE VIEW core_played AS
SELECT * FROM core_matches WHERE status IN ('played', 'awarded');

-- ── Publisert kontrakt ──────────────────────────────────────────────────────

-- Stadionfakta er egne historiske påstander. Hjemmebaneperioder og rekorder
-- beholdes som JSON fordi én bane kan ha flere perioder og flere kildeførte rekorder.
CREATE VIEW venues AS
SELECT
  id,
  name,
  city,
  country,
  capacity,
  opened,
  opened_date,
  closed,
  closed_date,
  surface,
  names,
  surface_history,
  home_periods,
  attendance_records,
  events,
  sources,
  note
FROM core_venues;

-- Én rad per kamp, sett fra AaFKs synsvinkel.
--
-- Den viktigste avgjørelsen i hele datasettet. I stedet for hjemme/borte-kolonner
-- der man må vite hvilken side AaFK spilte på, er hver kamp flatet ut til «oss» og
-- «motstander». Det gjør «når tapte vi sist med 6 mål på hjemmebane?» til én
-- WHERE-setning i stedet for et resonnement modellen kan bomme på.
CREATE VIEW matches AS
SELECT
  m.id                AS match_id,
  m.match_date        AS date,
  m.season,
  m.date_confidence,
  m.kickoff,
  m.status,
  m.competition_id    AS competition_id,
  m.competition_name  AS competition,
  c.type              AS competition_type,
  c.tier              AS competition_tier,
  m.stage,
  m.round,
  m.round_derived,
  m.is_home,
  m.opponent_name     AS opponent,
  m.opponent_club_id,
  m.aafk_score,
  m.opponent_score,
  m.goal_difference,
  m.result,
  -- Stillingen underveis, vendt mot AaFK som resten av viewet.
  CASE WHEN m.is_home = 1 THEN m.home_ht_score ELSE m.away_ht_score END AS aafk_half_time_score,
  CASE WHEN m.is_home = 1 THEN m.away_ht_score ELSE m.home_ht_score END AS opponent_half_time_score,
  -- Stillingen etter 90 minutter. Er den ulik og ekstraomgangene ført 0–0, kjenner
  -- kilden bare sluttresultatet, og da er stillingen etter 90 minutter ukjent. Er
  -- ekstraomgangene ført med mål, er den kjent: et returoppgjør kan gå til
  -- ekstraomganger på 3–1.
  CASE WHEN m.after_extra_time = 1 AND m.home_score <> m.away_score
            AND coalesce(m.home_et_score, 0) + coalesce(m.away_et_score, 0) = 0 THEN NULL
       WHEN m.is_home = 1 THEN m.home_score ELSE m.away_score END AS aafk_full_time_score,
  CASE WHEN m.after_extra_time = 1 AND m.home_score <> m.away_score
            AND coalesce(m.home_et_score, 0) + coalesce(m.away_et_score, 0) = 0 THEN NULL
       WHEN m.is_home = 1 THEN m.away_score ELSE m.home_score END AS opponent_full_time_score,
  m.after_extra_time,
  m.decided_on_pens   AS decided_on_penalties,
  m.won_on_pens       AS won_on_penalties,
  CASE WHEN m.is_home = 1 THEN m.home_pens ELSE m.away_pens END AS aafk_penalties,
  CASE WHEN m.is_home = 1 THEN m.away_pens ELSE m.home_pens END AS opponent_penalties,
  m.venue_name        AS venue,
  m.neutral_venue,
  m.attendance,
  m.referee,
  CASE WHEN
    json_extract(m.stats, '$.home.possession') IS NOT NULL OR json_extract(m.stats, '$.away.possession') IS NOT NULL OR
    json_extract(m.stats, '$.home.shots') IS NOT NULL OR json_extract(m.stats, '$.away.shots') IS NOT NULL OR
    json_extract(m.stats, '$.home.shotsOnTarget') IS NOT NULL OR json_extract(m.stats, '$.away.shotsOnTarget') IS NOT NULL OR
    json_extract(m.stats, '$.home.corners') IS NOT NULL OR json_extract(m.stats, '$.away.corners') IS NOT NULL OR
    json_extract(m.stats, '$.home.fouls') IS NOT NULL OR json_extract(m.stats, '$.away.fouls') IS NOT NULL OR
    json_extract(m.stats, '$.home.offsides') IS NOT NULL OR json_extract(m.stats, '$.away.offsides') IS NOT NULL OR
    json_extract(m.stats, '$.home.xg') IS NOT NULL OR json_extract(m.stats, '$.away.xg') IS NOT NULL
  THEN 1 ELSE 0 END AS has_stats,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.possession' ELSE '$.away.possession' END) AS aafk_possession,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.possession' ELSE '$.home.possession' END) AS opponent_possession,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.shots' ELSE '$.away.shots' END) AS aafk_shots,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.shots' ELSE '$.home.shots' END) AS opponent_shots,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.shotsOnTarget' ELSE '$.away.shotsOnTarget' END) AS aafk_shots_on_target,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.shotsOnTarget' ELSE '$.home.shotsOnTarget' END) AS opponent_shots_on_target,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.corners' ELSE '$.away.corners' END) AS aafk_corners,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.corners' ELSE '$.home.corners' END) AS opponent_corners,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.fouls' ELSE '$.away.fouls' END) AS aafk_fouls,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.fouls' ELSE '$.home.fouls' END) AS opponent_fouls,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.offsides' ELSE '$.away.offsides' END) AS aafk_offsides,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.offsides' ELSE '$.home.offsides' END) AS opponent_offsides,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.home.xg' ELSE '$.away.xg' END) AS aafk_xg,
  json_extract(m.stats, CASE WHEN m.is_home = 1 THEN '$.away.xg' ELSE '$.home.xg' END) AS opponent_xg,
  m.report_summary,
  m.confidence,
  CASE WHEN json_array_length(m.conflicts) > 0 THEN 1 ELSE 0 END AS has_conflicts,
  m.completeness,
  -- Hvilke felt som mangler, med samme navn som completeness regner på. Lå bare i
  -- basetabellen, så «hva mangler vi?» kunne ikke besvares uten å regne det ut på
  -- nytt utenfor databasen — og da med en annen definisjon enn completeness sin.
  m.missing_fields,
  -- Siste gang en kilde ble hentet for denne kampen. Brukes til lastModified i
  -- sitemap, så søkemotorer får vite når opplysningen sist ble kontrollert i
  -- stedet for å anta at hele arkivet er like gammelt som byggetidspunktet.
  (SELECT max(json_extract(pv.value, '$.retrievedAt')) FROM json_each(m.providers) pv)
                      AS last_retrieved_at,
  m.providers,
  m.sources,
  m.note,
  m.tags,
  '/kamp/' || m.id    AS url
FROM core_matches m
JOIN core_competitions c ON c.id = m.competition_id;

-- To rader per kamp med statistikk: én for AaFK og én for motstanderen. Dette
-- formatet passer best til summering og sammenligning mellom lag/sider.
CREATE VIEW match_stats AS
SELECT
  match_id, date, season, competition, competition_type, is_home,
  'aafk' AS side, 'Aalesunds FK' AS team, opponent,
  aafk_possession AS possession, aafk_shots AS shots,
  aafk_shots_on_target AS shots_on_target, aafk_corners AS corners,
  aafk_fouls AS fouls, aafk_offsides AS offsides, aafk_xg AS xg, url
FROM matches WHERE has_stats = 1
UNION ALL
SELECT
  match_id, date, season, competition, competition_type, is_home,
  'opponent' AS side, opponent AS team, 'Aalesunds FK' AS opponent,
  opponent_possession, opponent_shots, opponent_shots_on_target,
  opponent_corners, opponent_fouls, opponent_offsides, opponent_xg, url
FROM matches WHERE has_stats = 1;

-- Ett sammendrag per sesong OG konkurranse.
--
-- Var tidligere én rad per år, knyttet til core_seasons.competition_id. Det holdt
-- så lenge arkivet bare hadde serien. Med cup og treningskamper inne ble raden
-- feil på en stille måte: sesongposten peker på den konkurransen som tilfeldigvis
-- ble høstet først, og aggregatet talte bare den. Sesongen 1998 har 26 seriekamper
-- og 3 cupkamper, men sto med «Norgesmesterskapet, 3 kamper» — hele
-- divisjonssesongen var usynlig.
--
-- Sannheten om hvilke konkurranser et år inneholder ligger i kampene, så den
-- utledes derfra. core_seasons bidrar fortsatt med det bare den vet: sluttplass,
-- antall lag, trener, opp- og nedrykk og forbehold — men bare for den
-- konkurransen sesongposten faktisk gjelder.
CREATE VIEW seasons AS
SELECT
  m.season                                                  AS season,
  m.competition_id                                          AS competition_id,
  m.competition_name                                        AS competition,
  c.type                                                    AS competition_type,
  c.tier                                                    AS competition_tier,
  -- Sluttplassen kommer fra tabellen når vi har den, ellers fra sesongposten.
  -- core_seasons har feltet, men ingen har fylt det for en eneste sesong; tabellen
  -- vet svaret, og den vet det for alle lagene, ikke bare vårt.
  coalesce(
    (SELECT t.position FROM core_standings t
      WHERE t.competition_id = m.competition_id AND t.season = m.season
        AND t.club_id = 'aalesunds-fk'),
    s.final_position
  )                                                         AS final_position,
  coalesce(
    (SELECT count(*) FROM core_standings t
      WHERE t.competition_id = m.competition_id AND t.season = m.season),
    s.teams_in_league
  )                                                         AS teams_in_league,
  s.head_coach,
  coalesce(s.promoted, 0)                                   AS promoted,
  coalesce(s.relegated, 0)                                  AS relegated,
  coalesce(s.sources, '[]')                                 AS sources,
  s.note,
  count(m.id)                                               AS played,
  sum(CASE WHEN m.result = 'S' THEN 1 ELSE 0 END)           AS wins,
  sum(CASE WHEN m.result = 'U' THEN 1 ELSE 0 END)           AS draws,
  sum(CASE WHEN m.result = 'T' THEN 1 ELSE 0 END)           AS losses,
  coalesce(sum(m.aafk_score), 0)                            AS goals_for,
  coalesce(sum(m.opponent_score), 0)                        AS goals_against,
  coalesce(sum(m.goal_difference), 0)                       AS goal_difference,
  CAST(round(avg(CASE WHEN m.is_home = 1 THEN m.attendance END)) AS INTEGER)
                                                            AS avg_home_attendance,
  s.reported_avg_home_attendance                            AS reported_avg_home_attendance,

  -- Forventet antall seriekamper, og hvor tallet kommer fra.
  --
  -- Sluttabellen er førstevalget: står AaFK der med 26 spilte kamper, er 26
  -- fasiten, og den er kildeført. Finnes ingen tabell, kan sesongfila oppgi
  -- tallet for hånd, og da krever skjemaet en note som sier hvor det kommer fra.
  -- Finnes ingen av delene, vet vi ikke omfanget, og da kan ingen sesong kalles
  -- komplett.
  coalesce(
    (SELECT t.played FROM core_standings t
      WHERE t.competition_id = m.competition_id AND t.season = m.season
        AND t.club_id = 'aalesunds-fk'),
    s.expected_matches
  )                                                         AS expected_matches,

  -- Hvor godt sesongen er dekket, utledet av kampene og det forventede omfanget.
  --
  -- «87 sesonger» betyr her 87 år med minst én registrert kamp. Det
  -- er noe annet enn 85 komplette sesonger, og forskjellen var usynlig for den
  -- som leste forsiden.
  --
  -- Den forrige utgaven svarte «komplett» på runde 1 til N uten hull. Det er
  -- sant også når den virkelige sesongen hadde 22 runder og arkivet har fem: da
  -- er runde 1 til 5 sammenhengende, og merket lyver. Nå kreves begge deler,
  -- sammenhengende runder OG et kjent forventet omfang som stemmer.
  --
  -- Cup og treningskamper har ingen slik struktur, en cupsesong slutter når
  -- laget ryker ut, så de svarer «ikke relevant» framfor å gjette.
  CASE
    WHEN c.type <> 'league' THEN 'not_applicable'
    WHEN (SELECT count(*) FROM core_matches u
           WHERE u.season = m.season AND u.competition_id = m.competition_id
             AND u.status = 'scheduled') > 0 THEN 'in_progress'
    WHEN count(m."round") = 0 THEN 'isolated'
    WHEN count(m."round") < count(m.id) THEN 'partial'
    WHEN min(m."round") <> 1
      OR count(DISTINCT m."round") <> count(m.id)
      OR max(m."round") <> count(m.id) THEN 'partial'
    -- Sammenhengende runder, men ingen vet hvor mange det skulle vært.
    WHEN coalesce(
           (SELECT t.played FROM core_standings t
             WHERE t.competition_id = m.competition_id AND t.season = m.season
               AND t.club_id = 'aalesunds-fk'),
           s.expected_matches
         ) IS NULL THEN 'unverified'
    WHEN count(m.id) = coalesce(
           (SELECT t.played FROM core_standings t
             WHERE t.competition_id = m.competition_id AND t.season = m.season
               AND t.club_id = 'aalesunds-fk'),
           s.expected_matches
         ) THEN 'complete'
    ELSE 'partial'
  END                                                       AS coverage,

  -- Hva merket over hviler på. Uten dette er «komplett» en påstand uten grunnlag,
  -- og en leser har ingen måte å vurdere hvor mye den er verdt.
  CASE
    WHEN c.type <> 'league' THEN 'not_applicable'
    WHEN (SELECT count(*) FROM core_matches u
           WHERE u.season = m.season AND u.competition_id = m.competition_id
             AND u.status = 'scheduled') > 0 THEN 'season_in_progress'
    WHEN count(m."round") = 0 THEN 'isolated_matches_only'
    -- Rundene er nummerert etter kamprekkefølgen. Da er det sluttabellen alene
    -- som sier at kamplista er hel; rundenumrene bekrefter ingenting selv.
    WHEN max(m.round_derived) = 1
     AND (SELECT count(*) FROM core_standings t
           WHERE t.competition_id = m.competition_id AND t.season = m.season
             AND t.club_id = 'aalesunds-fk') > 0 THEN 'derived_rounds_and_standings'
    WHEN (SELECT count(*) FROM core_standings t
           WHERE t.competition_id = m.competition_id AND t.season = m.season
             AND t.club_id = 'aalesunds-fk') > 0 THEN 'rounds_and_standings'
    WHEN s.expected_matches IS NOT NULL THEN 'rounds_and_declared_count'
    ELSE 'rounds_only'
  END                                                       AS coverage_evidence,

  -- Høyeste runde vi har. For en komplett sesong er dette antall serierunder.
  max(m."round")                                  AS last_round,

  -- Kamper igjen på terminlista. Egen spørring fordi raden over bare ser spilte
  -- kamper, og uten dette står inneværende sesong som «delvis» hele året — som
  -- om noe manglet, ikke som om den pågår.
  (SELECT count(*)
     FROM core_matches u
    WHERE u.season = m.season
      AND u.competition_id = m.competition_id
      AND u.status = 'scheduled')                           AS scheduled,

  '/sesong/' || m.season                                    AS url
FROM core_played m
JOIN core_competitions c ON c.id = m.competition_id
LEFT JOIN core_seasons s
  ON s.year = m.season
 AND s.competition_id = m.competition_id
-- Kvalifiseringskamper hører til sesongen, men ikke til serietabellen. Tas de
-- med her, blir en komplett sesong «delvis» fordi kampantallet overstiger
-- siste runde.
WHERE (c.type <> 'league' OR m.stage = 'regular_season')
GROUP BY m.season, m.competition_id

UNION ALL

-- Serien som har fått terminliste, men der ingen kamp er spilt.
--
-- Spørringen over går fra de spilte kampene, så 2027-sesongen fantes ikke før
-- første serierunde: kampene lå i arkivet, men sesongsida svarte 404 og årstallet
-- manglet i oversikten hele vinteren. Raden har null i alle tall og et eget
-- merke. «Pågår» ville vært feil, og hver bruker av viewet som regner på
-- spilte sesonger må kunne skille de to.
--
-- Bare serien. En oppsatt cup- eller treningskamp er ikke en sesong.
SELECT
  m.season,
  m.competition_id,
  m.competition_name,
  c.type,
  c.tier,
  s.final_position,
  s.teams_in_league,
  s.head_coach,
  coalesce(s.promoted, 0),
  coalesce(s.relegated, 0),
  coalesce(s.sources, '[]'),
  s.note,
  0, 0, 0, 0,
  0, 0, 0,
  NULL,
  s.reported_avg_home_attendance,
  s.expected_matches,
  'not_started',
  'season_not_started',
  NULL,
  count(m.id),
  '/sesong/' || m.season
FROM core_matches m
JOIN core_competitions c ON c.id = m.competition_id
LEFT JOIN core_seasons s
  ON s.year = m.season
 AND s.competition_id = m.competition_id
WHERE c.type = 'league'
  AND m.stage = 'regular_season'
  AND m.status = 'scheduled'
  AND NOT EXISTS (
    SELECT 1 FROM core_played p
     WHERE p.season = m.season
       AND p.competition_id = m.competition_id
       AND p.stage = 'regular_season')
GROUP BY m.season, m.competition_id;

-- Er hele sesongen kanonisert?
--
-- `seasons.coverage` svarer per konkurranse, og bare serien får et svar: cup og
-- treningskamper står som 'not_applicable' fordi de ikke har serierunder. En
-- leser som ser «Komplett» på et sesongkort leser det som året, ikke som
-- serietabellen, og 2019 sto slik — hele serien inne, mens cupkvartfinalen mot
-- Viking ligger i arkivet som 1–1 uten straffesparkkonkurranse. Sesongen var
-- merket komplett med et cupresultat arkivet ikke kjenner.
--
-- Dette viewet svarer for året: serien komplett, cupen spilt ferdig, og et
-- eventuelt europacupeventyr spilt ferdig.
--
-- ## Hvordan vi vet at en cupsesong er ferdig
--
-- En cup har ikke et forventet antall kamper — den slutter når laget ryker ut,
-- og hvilken runde AaFK gikk inn i varierer med år og divisjon. Sluttpunktet er
-- derimot entydig, og det er nok: den siste kampen i turneringen er enten et tap
-- (laget røk ut der), en finale (uansett hvordan den gikk), eller en uavgjort
-- som ble avgjort på straffer. Slutter rekka på en seier som ikke er en finale,
-- mangler arkivet minst én kamp — laget gikk videre til noe vi ikke har.
--
-- Regelen kan bare ta feil i én retning, og det er den vi vil ta feil i: den
-- sier aldri «ferdig» om en rekke som fortsetter. At vi ikke kan se om de
-- første rundene mangler, er en begrensning i dataene, ikke i regelen — ingen
-- kilde i arkivet sier hvilken runde laget gikk inn i.
--
-- Treningskamper holdes utenfor. Det finnes ikke noe fasitsvar på hvor mange
-- treningskamper et lag spilte i 1963, så et krav om dem ville gjort hver
-- eneste sesong ufullstendig for alltid.
CREATE VIEW season_coverage AS
WITH league AS (
  SELECT season,
         count(*)                                                  AS competitions,
         sum(CASE WHEN coverage = 'complete' THEN 1 ELSE 0 END)    AS complete,
         sum(CASE WHEN coverage <> 'not_started' THEN 1 ELSE 0 END) AS started
    FROM seasons
   WHERE competition_type = 'league'
   GROUP BY season
),
-- Siste spilte kamp i cupen og i europacupen, hver for seg. Avlyste kamper og
-- terminlistekamper er ikke sluttpunkter: en avlyst kamp avgjorde ingenting.
knockout AS (
  SELECT m.season,
         c.type                                                    AS type,
         m.stage,
         m.result,
         m.decided_on_pens,
         count(*) OVER (PARTITION BY m.season, c.type)             AS matches,
         row_number() OVER (
           PARTITION BY m.season, c.type
           ORDER BY m.match_date DESC, m.id DESC
         )                                                         AS rn
    FROM core_matches m
    JOIN core_competitions c ON c.id = m.competition_id
   WHERE c.type IN ('national_cup', 'european')
     AND m.status IN ('played', 'awarded')
),
knockout_end AS (
  SELECT season,
         type,
         matches,
         CASE
           WHEN stage = 'final' THEN 1
           WHEN result = 'T' THEN 1
           WHEN result = 'U' AND decided_on_pens = 1 THEN 1
           ELSE 0
         END                                                       AS closed
    FROM knockout
   WHERE rn = 1
),
pending AS (
  SELECT season, count(*) AS n FROM core_matches WHERE status = 'scheduled' GROUP BY season
)
SELECT
  y.season                                                         AS season,

  -- Året sett under ett.
  CASE
    -- Terminlista er satt, men verken serien, cupen eller europacupen er i gang.
    -- Treningskamper teller ikke her heller: en kamp i januar starter ikke sesongen.
    WHEN l.started = 0 AND cup.season IS NULL AND eu.season IS NULL THEN 'not_started'
    WHEN coalesce(p.n, 0) > 0 THEN 'in_progress'
    -- Uten en seriesesong i arkivet vet vi ikke om det ble spilt en serie det
    -- året. Da er «komplett» en påstand om noe vi ikke har sett etter.
    WHEN l.season IS NULL THEN 'unknown'
    WHEN l.complete < l.competitions THEN 'partial'
    WHEN coalesce(cup.closed, 1) = 0 THEN 'partial'
    WHEN coalesce(eu.closed, 1) = 0 THEN 'partial'
    ELSE 'complete'
  END                                                              AS status,

  -- Hva som står igjen, i den rekkefølgen det bør rettes.
  CASE
    WHEN l.started = 0 AND cup.season IS NULL AND eu.season IS NULL THEN 'season_not_started'
    WHEN coalesce(p.n, 0) > 0 THEN 'season_in_progress'
    WHEN l.season IS NULL THEN 'no_league_season'
    WHEN l.complete < l.competitions THEN 'league_incomplete'
    WHEN coalesce(cup.closed, 1) = 0 THEN 'cup_unfinished'
    WHEN coalesce(eu.closed, 1) = 0 THEN 'european_unfinished'
    ELSE 'none'
  END                                                              AS blocker,

  coalesce(l.competitions, 0)                                      AS league_competitions,
  coalesce(l.complete, 0)                                          AS league_complete,
  coalesce(cup.matches, 0)                                         AS cup_matches,
  cup.closed                                                       AS cup_closed,
  coalesce(eu.matches, 0)                                          AS european_matches,
  eu.closed                                                        AS european_closed,
  -- Sluttabellen er det sterkeste belegget for at serien er hel, men ikke det
  -- eneste: sesongfila kan oppgi omfanget med en note om hvor tallet kommer fra.
  -- Kolonnen skiller de to, slik at «komplett uten tabell» kan sies som det.
  CASE WHEN t.season IS NULL THEN 0 ELSE 1 END                     AS has_standings,
  coalesce(p.n, 0)                                                 AS scheduled
FROM (SELECT DISTINCT season FROM core_matches) y
LEFT JOIN league l ON l.season = y.season
LEFT JOIN knockout_end cup ON cup.season = y.season AND cup.type = 'national_cup'
LEFT JOIN knockout_end eu ON eu.season = y.season AND eu.type = 'european'
LEFT JOIN pending p ON p.season = y.season
LEFT JOIN (SELECT DISTINCT season FROM core_standings) t ON t.season = y.season;

-- Innbyrdes statistikk mot hver motstander, hele arkivet og alle konkurranser.
--
-- Kampantallet og seierstatistikken kommer fra det samme radsettet, `core_played`.
-- Tidligere telte `played` bare status 'played' mens seirene telte enhver rad med
-- et resultat, så en kamp avgjort på grønt bord kunne gi en seier uten en kamp.
-- `first_meeting` ser med vilje alle kamper: en motstander vi har på terminlista
-- uten å ha møtt ennå hører hjemme i lista med null spilte kamper.
CREATE VIEW opponents AS
SELECT
  c.id                                              AS opponent_club_id,
  c.name                                            AS opponent,
  c.city,
  coalesce(p.played, 0)                             AS played,
  coalesce(p.wins, 0)                               AS wins,
  coalesce(p.draws, 0)                              AS draws,
  coalesce(p.losses, 0)                             AS losses,
  coalesce(p.goals_for, 0)                          AS goals_for,
  coalesce(p.goals_against, 0)                      AS goals_against,
  min(m.match_date)                                 AS first_meeting,
  p.last_meeting                                    AS last_meeting,
  '/motstander/' || c.id                            AS url
FROM core_matches m
JOIN core_clubs c ON c.id = m.opponent_club_id
LEFT JOIN (
  SELECT
    opponent_club_id,
    count(*)                                        AS played,
    sum(CASE WHEN result = 'S' THEN 1 ELSE 0 END)   AS wins,
    sum(CASE WHEN result = 'U' THEN 1 ELSE 0 END)   AS draws,
    sum(CASE WHEN result = 'T' THEN 1 ELSE 0 END)   AS losses,
    coalesce(sum(aafk_score), 0)                    AS goals_for,
    coalesce(sum(opponent_score), 0)                AS goals_against,
    max(match_date)                                 AS last_meeting
  FROM core_played
  GROUP BY opponent_club_id
) p ON p.opponent_club_id = c.id
GROUP BY c.id;

-- Sluttabellen, ett lag per rad. Lagnavnet er kildens eget; club_id er satt for
-- de lagene arkivet kjenner fra før, og NULL for resten.
CREATE VIEW standings AS
SELECT
  t.competition_id,
  cm.name                                           AS competition,
  t.season,
  t.position,
  t.team,
  t.club_id,
  t.played, t.wins, t.draws, t.losses,
  t.goals_for, t.goals_against,
  t.goals_for - t.goals_against                     AS goal_difference,
  t.points,
  t.outcome,
  t.note,
  t.sources,
  CASE WHEN t.club_id IS NULL THEN NULL
       ELSE '/motstander/' || t.club_id END          AS url
FROM core_standings t
JOIN core_competitions cm ON cm.id = t.competition_id;

-- AaFKs plassering etter hver runde. Utregnet ved innhøsting, ikke lagret som
-- kamper — se packages/schema/src/standings.ts for hvorfor.
CREATE VIEW standings_progression AS
SELECT
  p.competition_id,
  p.season,
  p.round,
  p.position,
  p.points,
  p.played,
  p.goal_difference
FROM core_standings_progression p;

-- Stallen per sesong: hvem som var med, og hvor mye.
--
-- Bygget på oppstillingene, som i praksis finnes fra 1980. Eldre sesonger har ingen rader
-- her, og det er en manglende kilde, ikke en tom stall.
CREATE VIEW squad AS
SELECT
  a.season,
  a.person_key,
  -- Navnet slik det vises. Samme person kan stå med to skrivemåter i kildene, og
  -- min() gir et stabilt svar; byggesteget har allerede valgt den beste.
  min(a.name)                                       AS name,
  -- Registeret når personen står der. Draktnummer er per sesong; posisjon og
  -- nasjonalitet gjelder personen.
  -- person_id er avgjort per sesong i byggesteget, så navnebrødre i hver sin
  -- epoke havner på hver sin person.
  a.person_id,
  (SELECT p.position FROM core_people p WHERE p.id = a.person_id)    AS position,
  (SELECT p.nationality FROM core_people p WHERE p.id = a.person_id) AS nationality,
  (SELECT p.wikidata FROM core_people p WHERE p.id = a.person_id)    AS wikidata,
  (SELECT s.number FROM core_squad_numbers s
    WHERE s.person_id = a.person_id AND s.season = a.season)         AS number,
  count(*)                                          AS appearances,
  sum(CASE WHEN a.role = 'start' THEN 1 ELSE 0 END) AS starts,
  min(m.match_date)                                 AS first_match,
  max(m.match_date)                                 AS last_match,
  -- Mål i sesongen, talt fra hendelsene. Bare AaFKs egne mål.
  (SELECT count(*) FROM core_played gm, json_each(gm.events) e
    WHERE gm.season = a.season
      AND json_extract(e.value, '$.player') = a.name
      AND json_extract(e.value, '$.type') IN ('goal','penalty_goal')
      AND (json_extract(e.value, '$.team') = 'home') = (gm.is_home = 1))
                                                    AS goals
FROM core_appearances a
JOIN core_played m ON m.id = a.match_id
GROUP BY a.season, a.person_key, a.person_id;

-- Trenerperioder: én rad per sammenhengende periode en trener hadde laget.
--
-- Utledet av kampene, ikke av ansettelsesdatoer vi ikke har. En periode brytes
-- når en annen trener står oppført på neste kamp, så et trenerbytte midt i
-- sesongen gir to rader det året. 2023 gir tre.
CREATE VIEW coach_spells AS
WITH ordered AS (
  SELECT
    c.person_key, c.person_id, c.name, c.season, c.match_date,
    row_number() OVER (ORDER BY c.match_date) AS seq,
    row_number() OVER (PARTITION BY c.person_key ORDER BY c.match_date) AS own_seq
  FROM core_coach_matches c
  JOIN core_played m ON m.id = c.match_id
)
SELECT
  person_key,
  min(person_id)           AS person_id,
  min(name)                AS name,
  min(match_date)          AS from_date,
  max(match_date)          AS to_date,
  min(season)              AS from_season,
  max(season)              AS to_season,
  count(*)                 AS matches
FROM ordered
-- Differansen mellom løpenummeret i hele rekka og løpenummeret innenfor
-- treneren er konstant så lenge treneren er den samme. Skifter den, er det en
-- ny periode. Det er den klassiske gaps-and-islands-løsningen, og den er her
-- fordi en trener kan komme tilbake: Rekdal hadde laget både 2010 og 2024.
GROUP BY person_key, seq - own_seq
ORDER BY from_date;

-- Trenerperioder oppgitt av en kilde, for årene kampdataene ikke rekker.
-- Holdes atskilt fra coach_spells med vilje: der er periodene utledet av hvem som
-- sto oppført på hver kamp, og de har eksakte datoer og har med vikarene. Disse
-- har bare årstall, men rekker til 2001.
CREATE VIEW declared_coach_spells AS
SELECT
  d.person_id,
  p.name,
  d.from_season,
  d.to_season,
  d.from_date,
  d.to_date
FROM core_declared_coach_spells d
JOIN core_people p ON p.id = d.person_id
ORDER BY d.from_season;

-- Hovedtreneren i hver spilte kamp, med grunnlaget for svaret. Se
-- core_match_coaches for reglene.
--
-- Én rad per kamp, også kampene uten kjent trener, slik at dekningen kan telles
-- rett i viewet. name er navnet i laguttaket der det finnes, ellers personfilas.
CREATE VIEW match_coaches AS
SELECT
  m.id                        AS match_id,
  m.match_date                AS date,
  m.season,
  mc.coach_season,
  m.competition_id,
  c.type                      AS competition_type,
  mc.basis,
  mc.person_id,
  coalesce(mc.name, p.name)   AS name,
  mc.candidates
FROM core_match_coaches mc
JOIN core_played m ON m.id = mc.match_id
JOIN core_competitions c ON c.id = m.competition_id
LEFT JOIN core_people p ON p.id = mc.person_id
ORDER BY m.match_date, m.id;

-- Overganger inn og ut, slik en kilde dokumenterer dem.
--
-- Dekningen er ujevn: et år uten rader betyr at ingen kilde er ført inn ennå,
-- ikke at ingen skiftet klubb. Og en overgang er ikke bevis for en kampsesong —
-- en spiller kan være hentet og aldri ha spilt.
-- Fravær med navnet på personen. Personlige grunner står som 'other' uten at
-- viewet sier mer, og sykdom uten diagnose: det er hele poenget med feltene.
CREATE VIEW absences AS
SELECT
  a.person_id,
  p.name,
  a.absence_id,
  a.reason,
  a.from_date,
  a.until_date,
  a.expected_return,
  a.doubtful,
  a.onset_match_id,
  a.onset_minute,
  a.body_part,
  a.injury_kind,
  a.surgery,
  a.sources,
  a.providers,
  '/personer/' || p.id AS url
FROM core_absences a
JOIN core_people p ON p.id = a.person_id
ORDER BY a.from_date, p.name;

CREATE VIEW transfers AS
SELECT
  t.person_id,
  p.name,
  t.direction,
  t.kind,
  t.season,
  t.date,
  t.club_id,
  -- Kildens egen skrivemåte går foran klubbens registrerte navn: «Volda T. &
  -- I.L.» er hva medlemsbladet sa, og det er den opplysningen raden bevarer.
  coalesce(t.club, c.name)             AS club,
  t.sources,
  t.providers,
  t.note,
  '/personer/' || p.id                 AS url
FROM core_transfers t
JOIN core_people p ON p.id = t.person_id
LEFT JOIN core_clubs c ON c.id = t.club_id
ORDER BY t.season, t.direction, p.name;

-- Alle eksplisitt kildeførte roller. Spillerstatistikk fra kampoppstillinger
-- ligger fortsatt i squad; dette viewet handler om verv og tilknytninger kilder
-- faktisk navngir med periode.
CREATE VIEW person_roles AS
SELECT
  r.person_id,
  p.name,
  r.role_id,
  r.category,
  r.title,
  r.organization_id,
  o.name AS organization_name,
  r.body,
  r.from_date,
  r.to_date,
  r.sources,
  r.note,
  '/personer/' || p.id AS url
FROM core_person_roles r
JOIN core_people p ON p.id = r.person_id
LEFT JOIN core_organizations o ON o.id = r.organization_id
ORDER BY r.from_date, p.name;

CREATE VIEW organizations AS
SELECT id, name, organization_number, kind, note
FROM core_organizations
ORDER BY name;

CREATE VIEW organization_snapshots AS
SELECT
  s.snapshot_date,
  s.organization_id,
  o.name AS organization_name,
  s.person_id,
  p.name,
  s.observed_title,
  s.category,
  s.body,
  s.sources,
  s.note,
  '/personer/' || p.id AS url
FROM core_organization_snapshot_people s
JOIN core_organizations o ON o.id = s.organization_id
JOIN core_people p ON p.id = s.person_id
ORDER BY s.snapshot_date, o.name, p.name;

-- Én rad per verdi i en uenighet om en personrolle. Formen speiler
-- match_conflicts, slik at AI-søket kan forklare uenigheten uten å velge side.
CREATE VIEW person_conflicts AS
SELECT
  p.id                                               AS person_id,
  p.name,
  json_extract(c.value, '$.field')                   AS field,
  json_extract(v.value, '$.providerId')              AS provider_id,
  json_extract(v.value, '$.value')                   AS value,
  json_extract(v.value, '$.note')                    AS value_note,
  CASE WHEN json_type(c.value, '$.chosen') IS NOT NULL
        AND json_extract(c.value, '$.chosenProviderId') = json_extract(v.value, '$.providerId')
        AND (
          json_extract(c.value, '$.chosen') = json_extract(v.value, '$.value')
          OR (
            json_type(c.value, '$.chosen') = 'null'
            AND json_type(v.value, '$.value') = 'null'
          )
        )
       THEN 1 ELSE 0 END                             AS is_chosen,
  coalesce(json_extract(c.value, '$.decision'), 'unresolved') AS decision,
  json_extract(c.value, '$.decidedAt')               AS decided_at,
  json_extract(c.value, '$.reason')                  AS reason,
  CASE WHEN json_extract(c.value, '$.locked') THEN 1 ELSE 0 END AS locked,
  json_extract(c.value, '$.note')                    AS conflict_note,
  '/personer/' || p.id                               AS url
FROM core_people p,
     json_each(p.conflicts) c,
     json_each(json_extract(c.value, '$.values')) v;

-- Personregisteret som offentlig kontrakt. Det samler identitet, kampavledet
-- aktivitet og eksplisitte organisasjonsroller uten å gjøre personfila til en
-- biografi eller kopiere kildetekst.
CREATE VIEW people AS
SELECT
  p.id,
  p.name,
  p.nationality,
  p.birth_date,
  p.birth_place,
  p.position,
  p.wikidata,
  p.sources,
  p.conflicts,
  p.note,
  CASE WHEN json_array_length(p.conflicts) > 0 THEN 1 ELSE 0 END AS has_conflicts,
  (SELECT min(a.season) FROM core_appearances a WHERE a.person_id = p.id) AS first_season,
  (SELECT max(a.season) FROM core_appearances a WHERE a.person_id = p.id) AS last_season,
  (SELECT count(*) FROM core_appearances a WHERE a.person_id = p.id)      AS appearances,
  (SELECT count(*) FROM core_appearances a
    WHERE a.role = 'start' AND a.person_id = p.id)                        AS starts,
  -- Fra hendelsene, så mål fra før oppstillingene også teller.
  (SELECT count(*) FROM core_event_people ep
    JOIN core_played m ON m.id = ep.match_id
    JOIN json_each(m.events) e ON CAST(e.key AS INTEGER) = ep.event_index
    WHERE ep.person_id = p.id AND ep.field = 'player'
      AND json_extract(e.value, '$.type') IN ('goal','penalty_goal'))    AS goals,
  (SELECT count(*) FROM core_person_roles r WHERE r.person_id = p.id)
    + (SELECT count(*) FROM core_declared_coach_spells d WHERE d.person_id = p.id) AS role_count,
  (SELECT min(year) FROM (
     SELECT substr(r.from_date, 1, 4) AS year FROM core_person_roles r WHERE r.person_id = p.id
     UNION ALL
     SELECT printf('%04d', d.from_season) FROM core_declared_coach_spells d WHERE d.person_id = p.id
   )) AS first_role_year,
  (SELECT max(year) FROM (
     SELECT substr(coalesce(r.to_date, r.from_date), 1, 4) AS year FROM core_person_roles r WHERE r.person_id = p.id
     UNION ALL
     SELECT printf('%04d', coalesce(d.to_season, d.from_season)) FROM core_declared_coach_spells d WHERE d.person_id = p.id
   )) AS last_role_year,
  (SELECT json_group_array(category) FROM (
     SELECT DISTINCT r.category FROM core_person_roles r WHERE r.person_id = p.id
     UNION
     SELECT 'coach' WHERE EXISTS (SELECT 1 FROM core_declared_coach_spells d WHERE d.person_id = p.id)
   )) AS role_categories,
  '/personer/' || p.id AS url
FROM core_people p
ORDER BY p.name;

-- Én rad per kamphendelse. team er 'aafk' eller 'opponent', ikke hjemme/borte.
CREATE VIEW match_events AS
SELECT
  m.id                                    AS match_id,
  m.match_date                            AS date,
  m.season,
  -- Plassen i kampfilas liste. Mål uten minutt står i kildens rekkefølge, så det er
  -- denne og ikke minuttet som ordner hendelsene i en slik kamp.
  CAST(e.key AS INTEGER)                  AS event_index,
  json_extract(e.value, '$.minute')       AS minute,
  json_extract(e.value, '$.stoppage')     AS stoppage,
  json_extract(e.value, '$.type')         AS event_type,
  CASE WHEN (json_extract(e.value, '$.team') = 'home') = (m.is_home = 1)
       THEN 'aafk' ELSE 'opponent' END    AS team,
  json_extract(e.value, '$.player')       AS player,
  json_extract(e.value, '$.assist')       AS assist,
  json_extract(e.value, '$.playerOff')    AS player_off,
  -- 'coach', 'assistant_coach' eller 'team_official' når player er i
  -- støtteapparatet og ikke spiller (kort til treneren). Da er raden ikke koblet
  -- til noen person og gir ingen spilt kamp. NULL for spillere.
  json_extract(e.value, '$.staff')        AS staff,
  -- Personkoblingen fra byggesteget. Bare AaFKs spillere kobles; NULL betyr
  -- motstanderens spiller eller et navn uten personfil. person_key er satt også
  -- uten personfil, og er den samme nøkkelen som i squad.
  ep.person_key                           AS person_key,
  ep.person_id                            AS person_id,
  ea.person_id                            AS assist_person_id,
  eo.person_id                            AS player_off_person_id,
  '/kamp/' || m.id                        AS url
FROM core_matches m
JOIN json_each(m.events) e
LEFT JOIN core_event_people ep
  ON ep.match_id = m.id AND ep.event_index = CAST(e.key AS INTEGER) AND ep.field = 'player'
LEFT JOIN core_event_people ea
  ON ea.match_id = m.id AND ea.event_index = CAST(e.key AS INTEGER) AND ea.field = 'assist'
LEFT JOIN core_event_people eo
  ON eo.match_id = m.id AND eo.event_index = CAST(e.key AS INTEGER) AND eo.field = 'player_off';

-- Én rad per spark i en straffesparkkonkurranse. team er 'aafk' eller
-- 'opponent'. Sparkene er ikke mål og telles ikke i goalscorers eller
-- match_events.
CREATE VIEW shootout_kicks AS
SELECT
  k.match_id,
  m.match_date                            AS date,
  k.season,
  k.kick_index + 1                        AS kick_number,
  CASE WHEN k.is_aafk = 1 THEN 'aafk' ELSE 'opponent' END AS team,
  k.player,
  k.person_key,
  k.person_id,
  k.outcome,
  k.note,
  '/kamp/' || k.match_id                  AS url
FROM core_shootout_kicks k
JOIN core_matches m ON m.id = k.match_id;

-- AaFKs målscorere per sesong, talt fra hendelsene og ikke fra oppstillingene.
--
-- squad.goals teller bare mål for spillere som står i en oppstilling, og
-- oppstillinger finnes i praksis fra 1980. Dette viewet teller hvert mål der
-- målscoreren er navngitt, også fra 1950- til 1970-tallet. Mål uten navn i
-- kilden, og mål der kilden bare gir et etternavn som ikke er koblet, står
-- under sin egen nøkkel eller mangler; de er ikke fordelt på noen.
CREATE VIEW goalscorers AS
SELECT
  ep.season,
  ep.person_key,
  min(ep.name)                                                      AS name,
  ep.person_id,
  count(*)                                                          AS goals,
  sum(CASE WHEN json_extract(e.value, '$.type') = 'penalty_goal' THEN 1 ELSE 0 END) AS penalty_goals,
  sum(CASE WHEN c.type = 'league' THEN 1 ELSE 0 END)                AS league_goals,
  sum(CASE WHEN c.type = 'friendly' THEN 1 ELSE 0 END)              AS friendly_goals,
  count(DISTINCT ep.match_id)                                       AS matches_scored_in,
  min(m.match_date)                                                 AS first_goal_date,
  max(m.match_date)                                                 AS last_goal_date
FROM core_event_people ep
JOIN core_played m ON m.id = ep.match_id
JOIN json_each(m.events) e ON CAST(e.key AS INTEGER) = ep.event_index
LEFT JOIN core_competitions c ON c.id = m.competition_id
WHERE ep.field = 'player'
  AND json_extract(e.value, '$.type') IN ('goal','penalty_goal')
GROUP BY ep.season, ep.person_key, ep.person_id;

-- Én rad per spiller per kamp, med rollen spillersidene bruker.
--
-- squad teller kamptropper per sesong, med benken, og vet ikke hvilken
-- konkurranse kampene var i. Spørrefunksjonen ble spurt om «flest kamper på
-- øverste nivå» og hadde ingen ærlig vei til svaret: den prøvde en kryssjoin
-- mot matches og endte med et sitat fra en bok. Her står hver kamp for seg med
-- nivå og konkurransetype, og `played` følger samme regel som
-- collectPlayers/wasOnPitch i packages/query/src/services/player-index.ts:
-- startet, byttet inn, mål, selvmål, målgivende eller kort fra benken, eller
-- bare nevnt i en hendelse. player-index.test.ts sjekker at tallene stemmer.
CREATE VIEW player_matches AS
WITH links AS (
  SELECT a.match_id, a.person_id, a.person_key, a.name,
         a.role AS lineup_role, 0 AS goals, 0 AS assists, 0 AS involved, 0 AS came_on
    FROM core_appearances a
    JOIN core_played m ON m.id = a.match_id
  UNION ALL
  SELECT ep.match_id, ep.person_id, ep.person_key, ep.name, NULL,
         CASE WHEN ep.field = 'player' AND json_extract(e.value, '$.type') IN ('goal','penalty_goal') THEN 1 ELSE 0 END,
         CASE WHEN ep.field = 'assist' AND e.value IS NOT NULL THEN 1 ELSE 0 END,
         CASE WHEN (ep.field = 'assist' AND e.value IS NOT NULL)
                OR (ep.field = 'player' AND json_extract(e.value, '$.type') IN ('goal','penalty_goal','own_goal','yellow_card','red_card'))
              THEN 1 ELSE 0 END,
         CASE WHEN ep.field = 'player' AND json_extract(e.value, '$.type') = 'substitution' THEN 1 ELSE 0 END
    FROM core_event_people ep
    JOIN core_played m ON m.id = ep.match_id
    LEFT JOIN json_each(m.events) e ON CAST(e.key AS INTEGER) = ep.event_index
),
per_match AS (
  SELECT match_id, person_id, min(person_key) AS person_key, min(name) AS name,
         max(lineup_role) AS lineup_role, sum(goals) AS goals, sum(assists) AS assists,
         max(involved) AS involved, max(came_on) AS came_on
    FROM links
   GROUP BY match_id, CASE WHEN person_id IS NOT NULL THEN 'id:' || person_id ELSE 'key:' || person_key END
)
SELECT
  p.match_id,
  m.match_date                                    AS date,
  m.season,
  m.competition_name                              AS competition,
  c.type                                          AS competition_type,
  c.tier                                          AS competition_tier,
  p.person_id,
  p.person_key,
  coalesce((SELECT pe.name FROM core_people pe WHERE pe.id = p.person_id), p.name) AS name,
  CASE
    WHEN p.lineup_role = 'start' THEN 'start'
    WHEN p.lineup_role IS NULL THEN 'unlisted'
    WHEN p.came_on = 1 OR p.involved = 1 THEN 'sub'
    ELSE 'bench'
  END                                             AS role,
  CASE WHEN p.lineup_role = 'start' OR p.lineup_role IS NULL OR p.came_on = 1 OR p.involved = 1
       THEN 1 ELSE 0 END                          AS played,
  p.goals,
  p.assists
FROM per_match p
JOIN core_played m ON m.id = p.match_id
LEFT JOIN core_competitions c ON c.id = m.competition_id;

-- Én rad per verdi i en uenighet mellom kilder.
--
-- Den offentlige modellen hadde bare `has_conflicts`, et null eller ett. Det er
-- nok til å si «kildene er uenige» og ingenting mer, så både leseren og
-- spørrefunksjonen måtte enten tie eller dikte. Her står hva uenigheten gjelder,
-- hvilke verdier som finnes, hvor de kommer fra, og hva arkivet bruker.
--
-- Formen er én rad per verdi framfor én rad per konflikt, fordi det er den
-- formen en spørring kan filtrere og sammenligne på. To kilder som er uenige om
-- ett felt gir to rader med samme field og ulik value.
CREATE VIEW match_conflicts AS
SELECT
  m.id                                              AS match_id,
  m.match_date                                      AS date,
  m.season,
  m.opponent_name                                   AS opponent,
  json_extract(c.value, '$.field')                  AS field,
  json_extract(v.value, '$.providerId')             AS provider_id,
  json_extract(v.value, '$.value')                  AS value,
  json_extract(v.value, '$.note')                   AS value_note,
  -- Verdien arkivet faktisk bruker. Null i alle kolonnene under betyr at ingen
  -- har tatt stilling, og det er en ærlig tilstand, ikke et hull.
  CASE WHEN json_type(c.value, '$.chosen') IS NOT NULL
        AND json_extract(c.value, '$.chosenProviderId') = json_extract(v.value, '$.providerId')
        AND (
          json_extract(c.value, '$.chosen') = json_extract(v.value, '$.value')
          OR (
            json_type(c.value, '$.chosen') = 'null'
            AND json_type(v.value, '$.value') = 'null'
          )
        )
       THEN 1 ELSE 0 END                            AS is_chosen,
  coalesce(json_extract(c.value, '$.decision'), 'unresolved') AS decision,
  json_extract(c.value, '$.decidedAt')              AS decided_at,
  json_extract(c.value, '$.reason')                 AS reason,
  CASE WHEN json_extract(c.value, '$.locked') THEN 1 ELSE 0 END AS locked,
  json_extract(c.value, '$.note')                   AS conflict_note,
  '/kamp/' || m.id                                  AS url
FROM core_matches m,
     json_each(m.conflicts) c,
     json_each(json_extract(c.value, '$.values')) v;

-- Kildekatalogen, så svar kan forklare hvor dataene kommer fra.
CREATE VIEW providers AS
SELECT
  id AS provider_id, name, url, priority, license,
  automated_access, public_redistribution, attribution_required,
  permission_status, ingest_decision, permission_requested_at,
  risk_accepted_at, risk_accepted_by,
  terms_checked_at, robots_checked_at, permission_note,
  note
FROM core_providers;

-- Referat, som en FTS5-tabell.
--
-- Ett objekt som dekker begge bruksmåtene: `WHERE reports MATCH 'ord'` for
-- fritekstsøk, og `WHERE match_id = '…'` for oppslag. Kolonnene merket UNINDEXED
-- er ikke søkbare, men leses ut som vanlig — kun summary og body indekseres.
CREATE VIRTUAL TABLE reports USING fts5(
  match_id UNINDEXED,
  date     UNINDEXED,
  season   UNINDEXED,
  opponent UNINDEXED,
  is_home  UNINDEXED,
  result   UNINDEXED,
  summary,
  body,
  byline   UNINDEXED,
  url      UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 0'
);

-- Bidrag/observasjoner innsendt av brukere via innboksen
CREATE TABLE core_contributions (
  id           TEXT PRIMARY KEY,
  scope        TEXT NOT NULL CHECK (scope IN ('match', 'season', 'person')),
  target_id    TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('memory', 'context', 'trivia', 'event_detail')),
  text         TEXT NOT NULL,
  contributor  TEXT,
  submitted_at TEXT NOT NULL,
  verification TEXT NOT NULL CHECK (verification IN ('unverified', 'corroborated', 'verified')),
  source_url   TEXT
);

CREATE TABLE core_sources (
  id            TEXT PRIMARY KEY,
  parent_source_id TEXT REFERENCES core_sources(id) ON DELETE SET NULL,
  title         TEXT NOT NULL,
  source_type   TEXT NOT NULL CHECK (source_type IN ('book','anniversary_book','member_magazine','annual_report','match_program','supporter_publication','local_history_book','newspaper_supplement','series','other')),
  issue         TEXT,
  volume        TEXT,
  publisher     TEXT,
  year          INTEGER,
  -- Bibliografien. Valgfri, fordi katalogpostene sjelden har alt.
  urn           TEXT,
  author        TEXT,
  description   TEXT,
  cover_url     TEXT,
  access_url    TEXT,
  providers     TEXT NOT NULL DEFAULT '[]'
);

-- Redaksjonelt kvalifiserte, atomiske JA/NEI-saker. Community-svar ligger i
-- GitHub-innboksen; denne tabellen er den publiserte og versjonerte oppgaven.
CREATE TABLE core_verification_cases (
  id                TEXT PRIMARY KEY,
  status            TEXT NOT NULL CHECK (status IN ('draft','open','paused','resolved','rejected','superseded')),
  category          TEXT NOT NULL CHECK (category IN ('role','identity','match','source_reading','club')),
  claim             TEXT NOT NULL,
  question          TEXT NOT NULL,
  context           TEXT NOT NULL,
  why_it_matters    TEXT NOT NULL,
  yes_meaning       TEXT NOT NULL,
  no_meaning        TEXT NOT NULL,
  inconclusive_meaning TEXT,
  instructions      TEXT NOT NULL DEFAULT '[]',
  target_type       TEXT NOT NULL CHECK (target_type IN ('person','match','season','club','source')),
  target_id         TEXT NOT NULL,
  target_field      TEXT NOT NULL,
  sources           TEXT NOT NULL DEFAULT '[]',
  search_hint       TEXT,
  newspaper         TEXT,
  research_task     TEXT,
  estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes BETWEEN 1 AND 60),
  priority          INTEGER NOT NULL CHECK (priority BETWEEN 0 AND 100),
  revision          TEXT NOT NULL,
  published_at      TEXT,
  resolution        TEXT,
  source_file       TEXT NOT NULL
);

CREATE INDEX idx_verification_cases_queue
ON core_verification_cases(status, priority DESC, published_at, id);

CREATE TABLE core_publication_extractions (
  source_id       TEXT PRIMARY KEY REFERENCES core_sources(id) ON DELETE CASCADE,
  provider_id     TEXT NOT NULL REFERENCES core_providers(id),
  adapter         TEXT NOT NULL,
  retrieved_at    TEXT NOT NULL,
  ocr_access      TEXT NOT NULL CHECK (ocr_access IN ('alto','search_only','unavailable')),
  pages_expected  INTEGER NOT NULL,
  pages_processed INTEGER NOT NULL,
  pages_failed    TEXT NOT NULL DEFAULT '[]',
  content_hash    TEXT
);

-- Resultater en historisk kilde dokumenterer uten nok opplysninger til å bli
-- kanoniske kamper. De holdes utenfor all kamp- og sesongstatistikk.
CREATE TABLE core_source_results (
  claim_id        TEXT NOT NULL UNIQUE,
  source_id       TEXT NOT NULL REFERENCES core_sources(id) ON DELETE CASCADE,
  id              TEXT NOT NULL,
  season          INTEGER NOT NULL,
  source_order    INTEGER NOT NULL,
  page            INTEGER NOT NULL,
  date            TEXT,
  opponent        TEXT,
  opponent_club_id TEXT REFERENCES core_clubs(id),
  aafk_score      INTEGER,
  opponent_score  INTEGER,
  competition_id  TEXT REFERENCES core_competitions(id),
  status          TEXT NOT NULL CHECK (status IN ('played','walkover')),
  replay          INTEGER NOT NULL CHECK (replay IN (0,1)),
  after_extra_time INTEGER NOT NULL CHECK (after_extra_time IN (0,1)),
  round           INTEGER,
  result_group_id TEXT,
  match_id        TEXT REFERENCES core_matches(id),
  note            TEXT,
  PRIMARY KEY (source_id, id)
);

CREATE INDEX source_results_claim_id_idx ON core_source_results(claim_id);
CREATE INDEX source_results_season_idx ON core_source_results(season, source_order);
CREATE INDEX source_results_result_group_idx ON core_source_results(result_group_id);
CREATE INDEX source_results_match_idx ON core_source_results(match_id);

CREATE TABLE core_fact_candidates (
  source_id  TEXT NOT NULL REFERENCES core_publication_extractions(source_id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('person_mention','person_role','match_result','lineup_or_squad','organization','season_fact','fixture_list')),
  page       TEXT NOT NULL,
  confidence TEXT NOT NULL CHECK (confidence IN ('high','medium','low')),
  keywords   TEXT NOT NULL DEFAULT '[]',
  names      TEXT NOT NULL DEFAULT '[]',
  years      TEXT NOT NULL DEFAULT '[]',
  scores     TEXT NOT NULL DEFAULT '[]',
  person_ids TEXT NOT NULL DEFAULT '[]',
  match_ids  TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (source_id, id)
);

CREATE INDEX idx_fact_candidates_kind_confidence ON core_fact_candidates(kind, confidence);

-- Sideregisteret: hva som står på hver side i en publikasjon, og hva sida er
-- lest for. Bare egne korte beskrivelser, aldri avskrift av sida.
CREATE TABLE core_source_pages (
  source_id     TEXT NOT NULL REFERENCES core_sources(id) ON DELETE CASCADE,
  page          TEXT NOT NULL,
  page_no       INTEGER NOT NULL,
  printed_page  TEXT,
  kinds         TEXT NOT NULL DEFAULT '[]',
  heading       TEXT,
  year_from     INTEGER,
  year_to       INTEGER,
  summary       TEXT NOT NULL,
  PRIMARY KEY (source_id, page)
);

CREATE TABLE core_source_page_readings (
  source_id  TEXT NOT NULL,
  page       TEXT NOT NULL,
  reading_no INTEGER NOT NULL,
  purposes   TEXT NOT NULL DEFAULT '[]',
  method     TEXT NOT NULL CHECK (method IN ('machine_ocr','visual')),
  read_by    TEXT NOT NULL,
  read_at    TEXT NOT NULL,
  outcome    TEXT NOT NULL CHECK (outcome IN ('indexed','extracted','nothing_new','needs_visual')),
  note       TEXT,
  PRIMARY KEY (source_id, page, reading_no),
  FOREIGN KEY (source_id, page) REFERENCES core_source_pages(source_id, page) ON DELETE CASCADE
);

-- Andre gjennomgang av kandidatene. Disse radene er mer presise enn
-- core_fact_candidates, men fortsatt maskinelt løste funn og ikke kanoniske
-- personroller eller kampoppstillinger.
CREATE TABLE core_resolved_roles (
  source_id   TEXT NOT NULL REFERENCES core_publication_extractions(source_id) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  page        TEXT NOT NULL,
  column_no   INTEGER,
  person_name TEXT NOT NULL,
  person_id   TEXT,
  category    TEXT NOT NULL CHECK (category IN
                ('player','coach','sporting_staff','board','administration','honorary','founder','project')),
  title       TEXT NOT NULL,
  body        TEXT,
  from_date   TEXT,
  to_date     TEXT,
  confidence  TEXT NOT NULL CHECK (confidence IN ('high','medium','low')),
  rule        TEXT NOT NULL CHECK (rule IN ('role_then_name','name_then_role','year_row','name_then_year')),
  PRIMARY KEY (source_id, id)
);

CREATE INDEX idx_resolved_roles_person_dates
ON core_resolved_roles(person_id, from_date, to_date);

CREATE INDEX idx_resolved_roles_title_confidence
ON core_resolved_roles(title, confidence);

CREATE TABLE core_resolved_lineups (
  source_id  TEXT NOT NULL REFERENCES core_publication_extractions(source_id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  page       TEXT NOT NULL,
  column_no  INTEGER,
  season     INTEGER,
  names      TEXT NOT NULL,
  person_ids TEXT NOT NULL DEFAULT '[]',
  confidence TEXT NOT NULL CHECK (confidence IN ('high','medium','low')),
  PRIMARY KEY (source_id, id)
);

CREATE INDEX idx_resolved_lineups_season_confidence
ON core_resolved_lineups(season, confidence);

CREATE VIEW contributions AS
SELECT
  id,
  scope,
  target_id,
  category,
  text,
  contributor,
  submitted_at,
  verification,
  source_url
FROM core_contributions
ORDER BY submitted_at DESC;

CREATE VIEW sources AS
SELECT
  id,
  parent_source_id,
  title,
  source_type,
  issue,
  volume,
  publisher,
  year,
  urn,
  author,
  description,
  cover_url,
  access_url,
  '/kilder/' || id AS url
FROM core_sources
ORDER BY coalesce(year, 0) DESC, title ASC;

CREATE VIEW historical_observations AS
SELECT o.id, o.title, o.text, o.date, o.note, o.sources,
       coalesce((SELECT json_group_array(person_id) FROM observation_people WHERE observation_id = o.id), '[]') AS person_ids,
       coalesce((SELECT json_group_array(season) FROM observation_seasons WHERE observation_id = o.id), '[]') AS season_years,
       coalesce((SELECT json_group_array(match_id) FROM observation_matches WHERE observation_id = o.id), '[]') AS match_ids,
       coalesce((SELECT json_group_array(competition_id) FROM observation_competitions WHERE observation_id = o.id), '[]') AS competition_ids,
       coalesce((SELECT json_group_array(venue_id) FROM observation_venues WHERE observation_id = o.id), '[]') AS venue_ids,
       -- Kjeden dekker alle relasjonene som har en side å vise på, og skjemaet
       -- krever minst én av dem. Sto bare person og sesong her, ville en
       -- observasjon knyttet til en kamp eller en bane fått url = NULL og blitt
       -- filtrert stille bort av søket.
       coalesce(
         (SELECT '/personer/' || person_id || '#observasjon-' || o.id FROM observation_people WHERE observation_id = o.id ORDER BY person_id LIMIT 1),
         (SELECT '/sesong/' || season || '#observasjon-' || o.id FROM observation_seasons WHERE observation_id = o.id ORDER BY season LIMIT 1),
         (SELECT '/kamp/' || match_id || '#observasjon-' || o.id FROM observation_matches WHERE observation_id = o.id ORDER BY match_id LIMIT 1),
         (SELECT '/hjemmebaner#observasjon-' || o.id FROM observation_venues WHERE observation_id = o.id ORDER BY venue_id LIMIT 1)
       ) AS url
FROM core_historical_observations o
ORDER BY coalesce(o.date, '') DESC, o.id;

CREATE VIEW verification_cases AS
SELECT id, status, category, claim, question, context, why_it_matters,
       yes_meaning, no_meaning, inconclusive_meaning, instructions, target_type, target_id,
       target_field, sources, search_hint, newspaper, research_task, estimated_minutes, priority,
       revision, published_at, resolution, source_file,
       '/mangler/' || id AS url
FROM core_verification_cases
ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,
         priority DESC, published_at, id;

CREATE VIEW publication_extractions AS
SELECT source_id, provider_id, adapter, retrieved_at, ocr_access,
       pages_expected, pages_processed, pages_failed, content_hash
FROM core_publication_extractions
ORDER BY source_id;

-- Én rad per kartlagt side. Siste lesing og om sida noen gang er lest i faksimile
-- står på raden, så en kildeside kan vise lest og ulest uten egen spørring.
CREATE VIEW source_pages AS
SELECT p.source_id, s.title AS source_title, p.page, p.printed_page, p.kinds, p.heading,
       p.year_from, p.year_to, p.summary,
       (SELECT json_group_array(json_object('purposes', json(r.purposes), 'method', r.method,
               'by', r.read_by, 'date', r.read_at, 'outcome', r.outcome, 'note', r.note))
          FROM (SELECT * FROM core_source_page_readings r0
                 WHERE r0.source_id = p.source_id AND r0.page = p.page ORDER BY r0.reading_no) r) AS readings,
       (SELECT r.outcome FROM core_source_page_readings r
         WHERE r.source_id = p.source_id AND r.page = p.page ORDER BY r.reading_no DESC LIMIT 1) AS latest_outcome,
       EXISTS (SELECT 1 FROM core_source_page_readings r
         WHERE r.source_id = p.source_id AND r.page = p.page AND r.method = 'visual') AS read_visually,
       '/kilder/' || p.source_id AS url
FROM core_source_pages p
JOIN core_sources s ON s.id = p.source_id
ORDER BY p.source_id, p.page_no;

CREATE VIEW source_results AS
SELECT r.claim_id, r.source_id, s.title AS source_title, r.id, r.season, r.source_order, r.page,
       r.date,
       r.opponent, r.opponent_club_id, r.aafk_score, r.opponent_score,
       CASE
         WHEN r.status = 'walkover' THEN NULL
         WHEN r.aafk_score > r.opponent_score THEN 'S'
         WHEN r.aafk_score = r.opponent_score THEN 'U'
         ELSE 'T'
       END AS result,
       r.competition_id, r.status, r.replay, r.after_extra_time, r.round,
       r.result_group_id, r.match_id, r.note, s.access_url AS source_url, '/kilder/' || s.id AS url
FROM core_source_results r
JOIN core_sources s ON s.id = r.source_id
ORDER BY r.season DESC, r.source_order;

-- Én mulig historisk kamp per result_group_id. Originaltekst og kildevarianter
-- ligger i claims, slik at klienter ikke trenger å tolke samme gruppe som flere
-- kamper eller miste avvikene mellom kildene.
CREATE VIEW result_groups AS
WITH raw_claims AS (
  SELECT coalesce(result_group_id, claim_id) AS group_key, *
  FROM source_results
  WHERE match_id IS NULL AND result IS NOT NULL
), distinct_notes AS (
  -- Notatene kommer fra hver sin kilde og er hele setninger. Slås de sammen med
  -- group_concat(DISTINCT ...) blir de til «Ingen dato er oppgitt.,trykt «AFK—
  -- Langevåg 14—0».» — ett felt som ser ut som én kildes ordlyd, men ikke er det.
  -- Hvert notat holdes derfor som sitt eget element.
  SELECT DISTINCT group_key, trim(note) AS note
  FROM raw_claims
  WHERE note IS NOT NULL AND trim(note) <> ''
), group_notes AS (
  SELECT group_key,
         -- Notatene ble skrevet som fragmenter etter en innledning. Som selvstendige
         -- elementer starter de med stor forbokstav. Sitatet inne i « » røres ikke.
         json_group_array(upper(substr(note, 1, 1)) || substr(note, 2)) AS notes,
         group_concat(upper(substr(note, 1, 1)) || substr(note, 2), ' ') AS note
  FROM (SELECT group_key, note FROM distinct_notes ORDER BY group_key, note)
  GROUP BY group_key
), grouped AS (
  SELECT group_key,
         CASE WHEN count(DISTINCT date) <= 1 THEN max(date) END AS date,
         min(season) AS season,
         min(opponent COLLATE NOCASE) AS printed_opponent,
         lower(group_concat(DISTINCT coalesce(opponent, ''))) AS opponent_search,
         CASE WHEN count(DISTINCT opponent_club_id) <= 1
              THEN max(opponent_club_id) END AS opponent_club_id,
         CASE WHEN count(DISTINCT printf('%d:%d', aafk_score, opponent_score)) = 1
              THEN max(aafk_score) END AS aafk_score,
         CASE WHEN count(DISTINCT printf('%d:%d', aafk_score, opponent_score)) = 1
              THEN max(opponent_score) END AS opponent_score,
         CASE WHEN count(DISTINCT result) = 1 THEN max(result) END AS result,
         CASE WHEN count(DISTINCT competition_id) <= 1
              THEN max(competition_id) END AS competition_id,
         -- Hvor enige kildene er om hvert kjernefelt, slik at en klient slipper å
         -- sammenligne alle claims selv. Dette er intern enighet mellom kildene, ikke
         -- et sannhetsmål: tre kilder kan være enige og likevel gjengi samme feil.
         -- count(DISTINCT ...) ser bort fra NULL, så et felt kilden ikke oppgir teller
         -- ikke som uenighet.
         json_object(
           'claimCount', count(*),
           'sourceCount', count(DISTINCT source_id),
           'scoreConsistent',
             json(CASE WHEN count(DISTINCT printf('%d:%d', aafk_score, opponent_score)) <= 1
                       THEN 'true' ELSE 'false' END),
           'dateConsistent',
             json(CASE WHEN count(DISTINCT date) <= 1 THEN 'true' ELSE 'false' END),
           'opponentIdentityConsistent',
             json(CASE WHEN count(DISTINCT opponent_club_id) <= 1 THEN 'true' ELSE 'false' END),
           'competitionConsistent',
             json(CASE WHEN count(DISTINCT competition_id) <= 1 THEN 'true' ELSE 'false' END)
         ) AS claim_summary,
         CASE WHEN count(DISTINCT date) > 1
                    OR count(DISTINCT opponent_club_id) > 1
                    OR count(DISTINCT printf('%d:%d', aafk_score, opponent_score)) > 1
                    OR count(DISTINCT result) > 1
                    OR count(DISTINCT competition_id) > 1
              THEN 1 ELSE 0 END AS has_conflicts,
         max(result_group_id) AS result_group_id,
         count(DISTINCT source_id) AS source_count,
         json_group_array(DISTINCT json_object(
           'sourceId', source_id, 'title', source_title, 'page', page,
           'sourceUrl', source_url, 'url', url
         )) AS sources,
         json_group_array(json_object(
           'claimId', claim_id, 'opponentAsPrinted', opponent,
           'opponentClubId', opponent_club_id, 'date', date, 'season', season,
           'aafkScore', aafk_score, 'opponentScore', opponent_score,
           'competitionId', competition_id, 'sourceId', source_id,
           'page', page, 'note', note
         )) AS claims,
         min(url) AS url
  FROM raw_claims
  GROUP BY group_key
)
SELECT g.group_key AS record_id, g.date,
       CASE WHEN g.date IS NULL THEN 'season_only' ELSE 'exact' END AS date_precision,
       g.season, coalesce(o.opponent, g.printed_opponent) AS opponent,
       g.opponent_search, g.opponent_club_id, g.aafk_score, g.opponent_score,
       g.aafk_score - g.opponent_score AS goal_difference,
       g.result, g.competition_id,
       -- Visningsnavn når konkurransen er kjent. En kilde kan oppgi en konkurranse-ID
       -- arkivet ikke fører; da står competition som NULL og competition_id står igjen
       -- som det kilden faktisk sa.
       comp.name AS competition,
       g.has_conflicts, g.result_group_id,
       n.note, coalesce(n.notes, '[]') AS notes,
       g.claim_summary,
       '["canonical_match","home_away"' ||
         CASE WHEN g.date IS NULL THEN ',"date"' ELSE '' END ||
         CASE WHEN g.competition_id IS NULL THEN ',"competition"' ELSE '' END ||
         CASE WHEN g.opponent_club_id IS NULL THEN ',"opponent_identity"' ELSE '' END ||
         CASE WHEN g.has_conflicts = 1 THEN ',"conflicting_claims"' ELSE '' END ||
         ']' AS missing_fields,
       g.source_count, g.sources, g.claims, g.url
FROM grouped g
LEFT JOIN opponents o ON o.opponent_club_id = g.opponent_club_id
LEFT JOIN group_notes n ON n.group_key = g.group_key
LEFT JOIN core_competitions comp ON comp.id = g.competition_id;

CREATE VIEW fact_candidates AS
SELECT source_id, id, kind, page, confidence, keywords, names, years, scores,
       person_ids, match_ids
FROM core_fact_candidates
ORDER BY source_id, CAST(page AS INTEGER), kind, id;

CREATE VIEW resolved_roles AS
SELECT r.source_id, s.title AS source_title, r.id, r.page, r.column_no,
       r.person_name, r.person_id, r.category, r.title, r.body,
       r.from_date, r.to_date, r.confidence, r.rule,
       s.access_url AS source_url, '/kilder/' || s.id AS url
FROM core_resolved_roles r
JOIN core_sources s ON s.id = r.source_id
ORDER BY r.source_id, CAST(r.page AS INTEGER), r.person_name, r.id;

CREATE VIEW resolved_lineups AS
SELECT l.source_id, s.title AS source_title, l.id, l.page, l.column_no,
       l.season, l.names, l.person_ids, l.confidence,
       s.access_url AS source_url, '/kilder/' || s.id AS url
FROM core_resolved_lineups l
JOIN core_sources s ON s.id = l.source_id
ORDER BY l.source_id, CAST(l.page AS INTEGER), l.id;

-- Kildens egne summer for en person. archive_value er arkivets egen telling for
-- samme omfang og periode: bare kamper arkivet har, og bare bytter det kjenner,
-- så forskjellen er et mål på hullene, ikke en feil i kilden.
CREATE VIEW person_reported_totals AS
SELECT
  t.person_id,
  p.name,
  t.metric,
  t.value,
  t.scope,
  t.year_from,
  t.year_to,
  CASE t.metric
    WHEN 'goals' THEN (
      SELECT count(*) FROM core_event_people e
        JOIN core_matches m ON m.id = e.match_id
       WHERE e.person_id = t.person_id AND e.field = 'player'
         AND json_extract(m.events, '$[' || e.event_index || '].type') IN ('goal','penalty_goal')
         AND m.status IN ('played','awarded')
         AND (t.year_from IS NULL OR m.season >= t.year_from)
         AND (t.year_to IS NULL OR m.season <= t.year_to)
         AND (t.scope = 'all_matches' OR m.competition_id = 'eliteserien'))
    WHEN 'appearances' THEN (
      (SELECT count(*) FROM core_appearances a
         JOIN core_matches m ON m.id = a.match_id
        WHERE a.person_id = t.person_id AND a.role = 'start'
          AND m.status IN ('played','awarded')
          AND (t.year_from IS NULL OR m.season >= t.year_from)
          AND (t.year_to IS NULL OR m.season <= t.year_to)
          AND (t.scope = 'all_matches' OR m.competition_id = 'eliteserien'))
      + (SELECT count(*) FROM core_event_people e
           JOIN core_matches m ON m.id = e.match_id
          WHERE e.person_id = t.person_id AND e.field = 'player'
            AND json_extract(m.events, '$[' || e.event_index || '].type') = 'substitution'
            AND m.status IN ('played','awarded')
            AND (t.year_from IS NULL OR m.season >= t.year_from)
            AND (t.year_to IS NULL OR m.season <= t.year_to)
            AND (t.scope = 'all_matches' OR m.competition_id = 'eliteserien')))
  END                                  AS archive_value,
  t.sources,
  t.note,
  '/personer/' || p.id                 AS url
FROM core_person_reported_totals t
JOIN core_people p ON p.id = t.person_id
ORDER BY p.name, t.total_no;

-- Stallister fra kildene, én rad per spiller per liste. Rekkefølgen er kildens.
CREATE VIEW declared_squads AS
SELECT
  d.squad_id,
  d.season,
  d.squad_date,
  d.title,
  d.player_no,
  d.name,
  d.person_id,
  d.number,
  d.position,
  d.player_note,
  d.sources,
  d.note,
  CASE WHEN d.person_id IS NOT NULL THEN '/personer/' || d.person_id END AS url
FROM core_declared_squad_players d
ORDER BY d.season, d.squad_id, d.player_no;
