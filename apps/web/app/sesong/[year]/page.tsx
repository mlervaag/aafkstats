import { publicSourceNote } from "@/lib/source-note";
import Link from "next/link";
import { trackOnward } from "@/lib/analytics-attrs";
import type { Metadata } from "next";
import { ERAS, eraOf } from "@/lib/club-history";
import { RecordMentions } from "@/components/RecordMentions";
import { StoryCards } from "@/components/StoryCards";
import { WantedQuestion } from "@/components/WantedQuestion";
import { getStoryMentions } from "@/lib/story-mentions";
import { getStory } from "@/lib/stories";
import { askForSeason } from "@/lib/wanted";
import { notFound } from "next/navigation";
import { CoverageTag, SeasonCoverageTag, SeasonMeasure } from "@/components/Coverage";
import { Contributions } from "@/components/Contributions";
import { CalendarLinks } from "@/components/CalendarLinks";
import { SeasonGaps } from "@/components/SeasonGaps";
import { SeasonCoaches, SquadList } from "@/components/Squad";
import { StandingsTable } from "@/components/Standings";
import {
  loadDeclaredCoaches,
  loadNeighbourSeasons,
  loadSeason,
  loadSeasonGaps,
  loadSeasonCoaches,
  loadSeasonDetailLevel,
  loadSeasonCoverage,
  loadSeasonYears,
  loadSquad,
  loadTransfers,
  loadStandings,
  loadContributions,
  loadCompetitionTitles,
  loadOpponentIds,
} from "@/lib/archive";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import type { SeasonSummary } from "@/lib/archive";
import { pageMetadata, seasonDescription, seasonTitle } from "@/lib/metadata";
import { SeasonSources } from "@/components/SeasonSources";
import { HistoricalObservations } from "@/components/HistoricalObservations";
import { UnlinkedResults } from "@/components/UnlinkedResults";
import { getSeasonObservations, getSeasonSources } from "@/lib/historical-observations";
import { getSourceTitles } from "@/lib/people";
import { getDeclaredSquads, getReportedAverageAttendance } from "@/lib/declared-squads";
import type { DeclaredSquad } from "@/lib/declared-squads";
import { SourceChips, shortTitle } from "@/components/SourceChips";
import { MatchFlow } from "@/components/MatchFlow";
import { availabilityKnown, compareRotation, getAvailability, getSeasonMatchFlow } from "@aafkstats/query";
import { SquadAvailability } from "@/components/SquadAvailability";
import { ShareButton } from "@/components/ShareButton";
import { loadSeasonOverview, type CompetitionGroup, type KeyFacts, type SeasonMatchRow, type SeasonOverview } from "@/lib/season-overview";
import { PositionChart } from "./PositionChart";
import { SeasonMatches, type MatchFilter, type MatchLine } from "./SeasonMatches";
import { formatDayMonth, formatMonthYear, formatWeekdayShort } from "@/lib/date";
import { readableScore, shootoutFrom } from "@/lib/score";
import { CollapsibleTable } from "./CollapsibleTable";
import styles from "./Season.module.css";

export function generateStaticParams(): { year: string }[] {
  return loadSeasonYears().map((entry) => ({ year: String(entry.year) }));
}

type Props = { params: Promise<{ year: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await params;
  const data = loadSeason(Number(year));
  // Et år arkivet ikke har: 404-siden vises, og skal ikke få en kanonisk
  // adresse og en beskrivelse med «0 resultater».
  if (!data) return { title: "Fant ikke siden" };
  const lead = data.summaries[0];
  if (!lead) return pageMetadata(`Sesongen ${year}`, `${data.sourceResults.length} AaFK-resultater fra ${year} i historiske kilder.`, `/sesong/${year}`);
  return pageMetadata(
    seasonTitle({ ...lead, year: lead.season }),
    seasonDescription({ ...lead, year: lead.season }),
    `/sesong/${year}`,
  );
}

export default async function SeasonPage({ params }: Props) {
  const { year: rawYear } = await params;
  const year = Number(rawYear);
  if (!Number.isInteger(year)) notFound();
  const data = loadSeason(year);
  if (!data) notFound();
  const { summaries, sourceResults } = data;
  const lead = summaries[0] ?? null;
  const overview = loadSeasonOverview(year);
  const { previous, next } = loadNeighbourSeasons(year);
  const coaches = loadSeasonCoaches(year);
  const declaredCoaches = loadDeclaredCoaches(year);
  const gaps = loadSeasonGaps(year);
  const ask = askForSeason(year);
  const stories = getStoryMentions(`/sesong/${year}`).flatMap((mention) => getStory(mention.slug) ?? []);
  const seasonCoverage = loadSeasonCoverage(year);
  const squad = loadSquad(year);
  const transfers = loadTransfers(year);
  const contributions = loadContributions(year.toString(), "season");
  const observations = getSeasonObservations(year);
  const seasonSources = getSeasonSources(year);
  const sourceTitles = getSourceTitles();
  // Kamp for kamp er den andre visningen av stallen, og vises bare når de fleste
  // kampene har kjent oppstilling. Ellers ville hullene vært hull i kildene.
  const allAvailability = getAvailability();
  const availability = allAvailability.get(year);
  const availabilityView = availability && availabilityKnown(availability)
    ? <SquadAvailability data={availability} comparison={compareRotation(allAvailability, year)} />
    : undefined;
  const competitionNames = loadCompetitionTitles();
  const standings = lead ? loadStandings(lead.competitionId, year) : { table: [], progression: [] };

  const { outcome, facts, groups } = overview;
  const eraId = eraOf(year);
  const era = ERAS.find((e) => e.id === eraId) ?? null;
  const scorers = showScorers(overview) ? overview.topScorers.slice(0, 10) : [];
  const hasPlayers = scorers.length > 0 || squad.length > 0 || transfers.length > 0;
  const hasSources = seasonSources.length > 0 || sourceResults.length > 0 || (lead !== null && gaps.played > 0) || contributions.length > 0;
  const ours = standings.table.find((row) => row.clubId === "aalesunds-fk")?.position ?? null;
  const farRows = ours === null ? 0 : standings.table.filter((row) => Math.abs(row.position - ours) > 2).length;

  const jump = [
    { id: "oversikt", label: "Oversikt", show: true },
    { id: "kamper", label: "Kamper", show: overview.matches.length > 0 },
    { id: "tabell", label: "Tabell", show: standings.table.length > 0 },
    { id: "spillere", label: "Spillere", show: hasPlayers },
    { id: "fra-kildene", label: "Fra kildene", show: observations.length > 0 },
    { id: "kilder", label: "Kilder", show: hasSources },
  ].filter((entry) => entry.show);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Sesonger", path: "/sesonger" },
          { name: String(year), path: `/sesong/${year}` },
        ])}
      />
      <p className="breadcrumb"><a href="/sesonger">Sesonger</a> / {year}</p>
      <header className="page-intro compact" id="oversikt">
        <p className="eyebrow">
          {lead ? lead.competition : "Historisk resultatliste"}
          {lead?.competitionTier ? ` · nivå ${lead.competitionTier}` : ""}
        </p>
        <h1>Sesongen {year}</h1>
        {/* Hvordan det gikk, i én setning. Det er det de fleste kommer for, og
            før sto svaret spredt på plass-tallet, en tabellrad og neste års
            divisjon. */}
        {outcome.sentence ? (
          <p className={styles.outcome}>
            {outcome.move ? (
              <span className={outcome.move === "up" ? styles.up : styles.down} aria-hidden="true">
                {outcome.move === "up" ? "↑ " : "↓ "}
              </span>
            ) : null}
            {keepScores(outcome.sentence)}
          </p>
        ) : null}
        {/* Hvor året hører hjemme i klubbens historie, og hvilke rekorder det
            har. Sesongsiden var det eneste stedet en leser så året, og ingen av
            de to sidene ble nevnt der. */}
        {era ? (
          <p className="small muted record-mentions">
            Kapittel i klubbens historie: <Link href={`/historie#${era.id}`} {...trackOnward("history-chapter")}>{era.title}</Link>
          </p>
        ) : null}
        <RecordMentions path={`/sesong/${year}`} />
        <div className={styles.headerMeta}>
          {/* Merket for året står ved årstallet. Merket ved hver konkurranse
              under sier hva den ene konkurransen har. */}
          <SeasonCoverageTag coverage={seasonCoverage} />
          <SeasonCoaches coaches={coaches} declared={declaredCoaches} season={year} />
        </div>
        <div className="share-row"><ShareButton path={`/sesong/${year}`} title={`AaFK ${year}`} /></div>
      </header>

      {jump.length > 2 ? (
        <nav className={styles.jump} aria-label="Hopp til">
          {jump.map((entry) => (
            <a key={entry.id} className={styles.chip} href={`#${entry.id}`}>{entry.label}</a>
          ))}
        </nav>
      ) : null}

      {(() => {
        const reported = getReportedAverageAttendance(year);
        const sourceId = reported?.sources[0]?.sourceId;
        const label = sourceId ? shortTitle(sourceTitles.get(sourceId) ?? sourceId) : "kilden";
        return <Facts facts={facts} scorers={scorers} reportedAttendance={reported ? { value: reported.value, label } : null} />;
      })()}

      {stories.length > 0 ? (
        <section className="content-section" aria-labelledby="historien">
          <div className="section-heading"><div><h2 id="historien">{stories.length === 1 ? "Historien" : "Historiene"} fra {year}</h2></div></div>
          <StoryCards stories={stories} />
        </section>
      ) : null}

      <section className="content-section">
        <h2 className="sr-only">Sesongen i tall</h2>
        {/* Før første kamp er turneringstabellen en rad med nuller. */}
        {overview.groups.some((group) => group.played > 0)
          ? <SeasonShape overview={overview} standings={standings} year={year} summaries={summaries} />
          : null}

        {summaries.map((summary) => (
          <SeasonMeasure
            key={summary.competitionId}
            season={summary}
            detail={loadSeasonDetailLevel(year, summary.competitionId)}
            detailed={summary === lead}
          />
        ))}
        {summaries.filter((summary) => summary.note).map((summary) => (
          <div className="notice prose" style={{ marginTop: "1rem" }} key={`note-${summary.competitionId}`}>
            <strong>Forbehold{summaries.length > 1 ? ` om ${summary.competition}` : ""}:</strong> {publicSourceNote(summary.note!)}
          </div>
        ))}
      </section>

      {overview.matches.length > 0 ? (
        <section className="content-section" id="kamper">
          <h2 className="section-heading">
            <span className="section-heading-title">Kampene</span>
            <span className="muted section-count">{matchCount(overview)}</span>
          </h2>
          {overview.matches.some(awaitsKickoff) ? (
            <p className="small muted">
              Kamper uten klokkeslett står på rundens hoveddato. Endelig dag og avspark settes senere.
            </p>
          ) : null}
          {overview.matches.some((match) => match.status === "scheduled") ? <CalendarLinks /> : null}
          <SeasonMatches
            matches={matchLines(overview)}
            filters={matchFilters(overview)}
            initial={groups.some((group) => group.kind === "friendly") && groups.some((group) => group.kind !== "friendly") ? "tellende" : "alle"}
          />
        </section>
      ) : null}

      {(() => {
        // Kampforløpet vises bare når det meste av sesongen har kjent
        // målrekkefølge. Ellers ville noen få kamper stått for et helt år.
        const flow = getSeasonMatchFlow(year);
        if (flow.analysed < 8 || flow.analysed < flow.played * 0.6) return null;
        return (
          <section className="content-section" aria-labelledby="kampforlop">
            <h2 id="kampforlop">Kampforløp {year}</h2>
            <MatchFlow flow={flow} />
          </section>
        );
      })()}

      {standings.table.length > 0 && lead ? (
        <section className="content-section" id="tabell">
          <h2 className="section-heading">
            <span className="section-heading-title">
              {standings.progression.length > 0 || lead.scheduled > 0 ? "Tabellen" : "Sluttabellen"}
              {" "}
              <span className="muted">{lead.competition}</span>
            </span>
          </h2>
          <CollapsibleTable total={standings.table.length} hidden={farRows}>
            <StandingsTable rows={standings.table} season={year} />
          </CollapsibleTable>
        </section>
      ) : null}

      {hasPlayers ? (
        <div id="spillere">
          {scorers.length > 0 ? <TopScorers overview={overview} scorers={scorers} /> : null}
          <SquadList
            players={squad}
            transfers={transfers}
            season={year}
            playedMatches={gaps.played}
            lineupMatches={gaps.played - (gaps.gaps.find((gap) => gap.field === "lineups")?.matches ?? 0)}
            declared={getDeclaredSquads(year)}
            titles={sourceTitles}
            matches={availabilityView}
          />
        </div>
      ) : null}


      {(() => {
        const declared = getDeclaredSquads(year);
        // Stallistene står i stallen over. Bare et år uten lagoppstillinger
        // trenger dem som egen seksjon.
        return declared.length > 0 && squad.length === 0 ? <DeclaredSquads squads={declared} titles={sourceTitles} /> : null;
      })()}

      <HistoricalObservations observations={observations} titles={sourceTitles} heading="Fra kildene" id="fra-kildene" shortened />

      <div id="kilder">
        {seasonSources.length > 0 ? (
          <section className="content-section">
            <SeasonSources refs={seasonSources} titles={sourceTitles} />
          </section>
        ) : null}

        {/* Resultatene som ikke er koblet til en kamp står bak en knapp. De er
            kildemateriale, ikke sesongens kamper, og for 1965 var de 16 kort
            som fylte fire skjermer på telefon mellom stallen og bunnen. */}
        {sourceResults.length > 0 ? (
          // Et år uten kamper i arkivet har bare disse, og da står de åpne.
          <details className={styles.details} open={overview.matches.length === 0}>
            <summary>
              {sourceResults.length === 1
                ? "Ett resultat fra kildene som ikke er koblet til en kamp"
                : `${sourceResults.length} resultater fra kildene som ikke er koblet til en kamp`}
            </summary>
            <UnlinkedResults
              results={sourceResults}
              year={year}
              titles={sourceTitles}
              competitionNames={competitionNames}
              validOpponentIds={loadOpponentIds()}
            />
          </details>
        ) : null}

        {/* En sesong uten spilte kamper mangler ikke noe leseren kan ha liggende. */}
        {lead && gaps.played > 0 ? (
          <section className="content-section season-help">
            <h2>Kan du hjelpe oss å dokumentere {year} bedre?</h2>
            {ask ? <div className={styles.seasonAsk}><WantedQuestion ask={ask} /></div> : null}
            <SeasonGaps year={year} gaps={gaps} />
          </section>
        ) : null}

        <Contributions contributions={contributions} />
      </div>

      <nav className={styles.seasonNav} aria-label="Andre sesonger">
        {previous ? (
          <a href={`/sesong/${previous}`}>
            ← {previous}
            {previous === year - 1 && outcome.previousLeague ? <span className={styles.navTier}>{outcome.previousLeague}</span> : null}
          </a>
        ) : <span />}
        <a className={styles.all} href="/sesonger">Alle sesonger</a>
        {next ? (
          <a href={`/sesong/${next}`}>
            {next} →
            {next === year + 1 && outcome.nextLeague ? <span className={styles.navTier}>{outcome.nextLeague}</span> : null}
          </a>
        ) : <span />}
      </nav>
    </>
  );
}

const nb = new Intl.NumberFormat("nb-NO");

/** «1–2» skal ikke deles over to linjer. Ordskjøteren rundt streken hindrer det. */
function keepScores(text: string): string {
  return text.replace(/(\d)–(\d)/g, "$1\u2060–\u2060$2");
}

/**
 * Nøkkeltallene, som flis.
 *
 * Bare det arkivet faktisk vet står. En sesong med fem kamper og ingen tabell
 * får to fliser, ikke åtte med streker i: en tom flis sier «vi vet ikke», men
 * leseren må lese den for å finne det ut.
 */
function Facts({ facts, scorers, reportedAttendance }: {
  facts: KeyFacts;
  scorers: { name: string; goals: number; surnameOnly: boolean }[];
  reportedAttendance: { value: number; label: string } | null;
}) {
  const tiles: { label: string; value: string; note?: string }[] = [];
  // Plasseringen bærer seriens tall i notatet. Som egen flis ble de en sjuende
  // som brøt rekka, og «14–10–6» sier lite uten plassen ved siden av.
  const l = facts.league;
  const leagueLine = l ? `${l.wins}–${l.draws}–${l.losses}, mål ${l.goalsFor}–${l.goalsAgainst}` : null;
  if (facts.finalPosition !== null) {
    tiles.push({
      label: facts.ongoing ? "Plassering nå" : "Plassering",
      value: `${facts.finalPosition}.${facts.teams ? ` av ${facts.teams}` : ""}`,
      note: [facts.points !== null ? `${facts.points} poeng` : null, leagueLine].filter(Boolean).join(" · ") || undefined,
    });
  } else if (l) {
    tiles.push({ label: l.label, value: `${l.wins}–${l.draws}–${l.losses}`, note: `Seier, uavgjort, tap · mål ${l.goalsFor}–${l.goalsAgainst}` });
  }
  // Seire, uavgjorte og tap, ikke poeng: poengregelen var to for seier før
  // 1987, og et poengtall regnet etter dagens regel ville ikke stemt med tabellen.
  if (facts.home) {
    tiles.push({ label: "Hjemme", value: record(facts.home), note: "Seier, uavgjort, tap" });
  }
  if (facts.away) {
    tiles.push({ label: "Borte", value: record(facts.away), note: "Seier, uavgjort, tap" });
  }
  if (facts.attendance) {
    const a = facts.attendance;
    // Når arkivet mangler tall for mange kamper, er kildens snitt bedre enn
    // arkivets eget. Begge vises, og det står hvem som sier hva.
    const partial = a.counted < a.homeMatches;
    const reported = reportedAttendance;
    tiles.push({
      label: "Tilskuere i snitt",
      value: nb.format(partial && reported ? reported.value : a.average),
      note: [
        partial && reported
          ? `Ifølge ${reported.label} · arkivets ${a.counted} av ${a.homeMatches} hjemmekamper gir ${nb.format(a.average)}`
          : reported && reported.value !== a.average
            ? `${reported.label} oppgir ${nb.format(reported.value)}`
            : partial ? `${a.counted} av ${a.homeMatches} hjemmekamper har tall` : null,
        `Flest: ${nb.format(a.best.value)} mot ${a.best.opponent}`,
      ].filter(Boolean).join(" · "),
    });
  } else if (reportedAttendance) {
    tiles.push({
      label: "Tilskuere i snitt",
      value: nb.format(reportedAttendance.value),
      note: `Ifølge ${reportedAttendance.label} · arkivet har ingen tall for hjemmekampene`,
    });
  }
  if (facts.biggestWin) {
    const w = facts.biggestWin;
    // Én kamp får hjemme eller borte. Flere får bare navnene, ellers ble det
    // «hjemme mot Florø og hjemme mot Tromsdalen og 2 til».
    const names = w.matches.slice(0, 2).map((m) => m.opponent);
    const rest = w.matches.length - names.length;
    const only = w.matches.length === 1 ? w.matches[0]! : null;
    tiles.push({
      label: "Største seier",
      value: w.score,
      note: only
        ? `${only.isHome ? "Hjemme" : "Borte"} mot ${only.opponent}`
        : rest > 0 ? `Mot ${names.join(", ")} og ${rest} til` : `Mot ${joinAnd(names)}`,
    });
  }
  const top = scorers[0];
  if (top) {
    const shared = scorers.filter((s) => s.goals === top.goals);
    tiles.push({
      label: shared.length > 1 ? "Toppscorere" : "Toppscorer",
      value: `${top.goals} mål`,
      note: shared.length > 2 ? `${shared.slice(0, 2).map((s) => s.name).join(", ")} og ${shared.length - 2} til` : joinAnd(shared.map((s) => s.name)),
    });
  }
  if (tiles.length === 0) return null;
  return (
    <dl className={styles.facts}>
      {tiles.map((tile) => (
        <div className={styles.fact} key={tile.label}>
          <dt>{tile.label}</dt>
          <dd className={styles.factValue}>{tile.value}</dd>
          {tile.note ? <dd className={styles.factNote}>{tile.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function record(r: { wins: number; draws: number; losses: number }): string {
  return `${r.wins}–${r.draws}–${r.losses}`;
}

function joinAnd(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} og ${parts.at(-1)}`;
}

/**
 * Kurven, formen og turneringene, side om side på stor skjerm.
 *
 * Kurven og formen svarer på hvordan serien gikk. Turneringsoversikten svarer på
 * hva laget spilte, og samler cup og kvalifisering som før sto som egne
 * seksjoner langt nede, eller under «Ikke spilt ennå».
 */
function SeasonShape({ overview, standings, year, summaries }: {
  overview: SeasonOverview;
  summaries: SeasonSummary[];
  standings: ReturnType<typeof loadStandings>;
  year: number;
}) {
  const hasChart = standings.progression.length >= 3 && standings.table.length >= 2;
  const hasForm = overview.form.length >= 3;
  const left = hasChart || hasForm ? (
    <div>
      {hasChart ? (
        <>
          <h3 className={styles.subheading}>Plassering runde for runde</h3>
          <PositionChart points={standings.progression} rows={standings.table} season={year} />
        </>
      ) : null}
      {hasForm ? (
        <>
          <p className={styles.label} style={hasChart ? undefined : { marginTop: 0 }}>Form, runde for runde</p>
          <ol
            className={overview.form.length > 16 ? `${styles.form} ${styles.formLong}` : styles.form}
            style={{ "--count": overview.form.length, "--half": Math.ceil(overview.form.length / 2) } as React.CSSProperties}
          >
            {overview.form.map((entry, index) => (
              <li key={`${entry.url}-${index}`}>
                <a href={entry.url} className={`result-${entry.result}`} title={entry.label} aria-label={entry.label}>
                  {entry.result}
                </a>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  ) : null;

  const right = (
    <div>
      <h3 className={styles.subheading}>Turneringene</h3>
      <Competitions groups={overview.groups} summaries={summaries} />
    </div>
  );

  // Cupveien står under, i full bredde. I høyre kolonne ble kortene så smale
  // at «Hamarkameratene» gikk ut over kanten.
  // Én kamp er ingen vei: den står allerede i turneringstabellen over.
  const paths = overview.cupPaths.filter((path) => path.steps.length >= 2);
  const cups = paths.length > 0 ? (
    <div className={styles.cupPaths}>
      {paths.map((path) => (
        <div key={path.label}>
          <p className={styles.label}>{path.label}, runde for runde</p>
          <ol className={styles.cup}>
            {path.steps.map((step, index) => (
              <li key={`${step.url}-${index}`} className={step.advanced === true ? styles.cupS : step.advanced === false ? styles.cupT : undefined}>
                <a href={step.url}>
                  <span className={styles.cupRound}>{step.roundLabel} · {step.neutral ? "nøytral bane" : step.isHome ? "hjemme" : "borte"}</span>
                  <span>{step.opponent} <strong className="num">{step.score}</strong></span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  ) : null;

  return (
    <>
      {/* Side om side bare med kurven. Formstripa alene er én linje høy, og
          ved siden av tabellen ble resten av kolonnen et tomt felt. */}
      {hasChart ? <div className={styles.twoCol}>{left}{right}</div> : <>{left}{left ? <div className={styles.stacked}>{right}</div> : right}</>}
      {cups}
    </>
  );
}

function Competitions({ groups, summaries }: { groups: CompetitionGroup[]; summaries: SeasonSummary[] }) {
  if (groups.length === 0) return null;
  // Dekningsmerket står bare der turneringen er ufullstendig i arkivet. «Komplett»
  // står allerede ved årstallet, og gjentatt på hver rad ville det druknet de
  // radene der merket sier noe. Merket hører til konkurransen, så når NM er delt
  // i to utgaver, står det på den første.
  const tagged = new Set<string>();
  const tagFor = (group: CompetitionGroup) => {
    if (group.kind === "playoff" || group.kind === "friendly" || tagged.has(group.competitionId)) return null;
    const summary = summaries.find((entry) => entry.competitionId === group.competitionId);
    if (!summary || summary.scheduled > 0 || summary.coverage === "complete") return null;
    tagged.add(group.competitionId);
    return summary;
  };
  return (
    <div className="table-scroll">
      <table className={`data-table ${styles.competitions}`}>
        <thead>
          <tr>
            <th scope="col">Turnering</th>
            <th scope="col" className="num">K</th>
            <th scope="col" className={`num ${styles.hideNarrow}`}>S–U–T</th>
            <th scope="col" className={`num ${styles.hideNarrow}`}>Mål</th>
            <th scope="col">Endte</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <tr key={group.key} className={group.kind === "friendly" ? styles.quiet : undefined}>
              <th scope="row">
                {group.label}
                {(() => {
                  const summary = tagFor(group);
                  return summary ? <> <CoverageTag season={summary} /></> : null;
                })()}
              </th>
              <td className="num">{group.played}</td>
              <td className={`num ${styles.hideNarrow}`}>{group.wins}–{group.draws}–{group.losses}</td>
              <td className={`num ${styles.hideNarrow}`}>{group.goalsFor}–{group.goalsAgainst}</td>
              <td className={group.tone === "good" ? styles.good : group.tone === "bad" ? styles.bad : undefined}>
                {group.ended ? keepScores(group.ended) : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function matchLines(overview: SeasonOverview): MatchLine[] {
  const labels = new Map(overview.groups.map((group) => [group.key, group.label]));
  return overview.matches.map((match) => matchLine(match, labels.get(match.group) ?? "", overview.notStarted));
}

function matchLine(match: SeasonMatchRow, groupLabel: string, notStarted: boolean): MatchLine {
  const { score, qualifier, label } = readableScore(match);
  const upcoming = match.status === "scheduled";
  // Serierunden står ikke: «1. divisjon» er nok, og rundenummeret er tabellens.
  // Cuprunden er det man vil vite om en cupkamp.
  const round = match.roundLabel && !match.roundLabel.startsWith("Runde")
    ? ` ${match.roundLabel.charAt(0).toLowerCase()}${match.roundLabel.slice(1)}`
    : "";
  const context = [
    `${groupLabel}${round}`,
    match.neutralVenue ? "nøytral bane" : null,
    match.attendance !== null ? `${nb.format(match.attendance)} tilskuere` : null,
  ].filter(Boolean).join(" · ");
  return {
    matchId: match.matchId,
    group: match.group,
    month: match.date.slice(0, 7),
    monthLabel: formatMonthYear(`${match.date.slice(0, 7)}-01`),
    result: match.result,
    shootout: shootoutFrom(match),
    upcoming,
    isHome: match.isHome,
    opponent: match.opponent,
    scorers: match.scorers,
    // Når ingen av kampene er spilt, sier overskriften det for hele lista. Uten
    // avspark er datoen rundens hoveddato, og da er ukedagen ikke bestemt.
    dateLabel: `${match.exactDate && !awaitsKickoff(match) ? formatWeekdayShort(match.date) : formatDayMonth(match.date)}${upcoming && !notStarted ? " · ikke spilt" : ""}`,
    context,
    score,
    qualifier,
    scoreLabel: label,
    url: match.url,
  };
}

/** En kamp på terminlista som ikke har fått tidspunkt ennå. */
function awaitsKickoff(match: SeasonMatchRow): boolean {
  return match.status === "scheduled" && match.kickoff === null;
}

function matchCount(overview: SeasonOverview): string {
  const played = overview.matches.filter((m) => m.result !== null).length;
  const upcoming = overview.matches.filter((m) => m.status === "scheduled").length;
  if (played === 0 && upcoming > 0) return `${upcoming} på terminlista`;
  const parts = [`${played} ${played === 1 ? "kamp" : "kamper"}`];
  if (upcoming > 0) parts.push(`${upcoming} igjen`);
  return parts.join(", ");
}

/**
 * Knappene over kamplista: tellende kamper, alle, og hver turnering for seg.
 * En turnering med én kamp får ingen egen knapp: den er lett å finne i lista.
 */
function matchFilters(overview: SeasonOverview): MatchFilter[] {
  const count = (keys: string[]) => overview.matches.filter((m) => keys.includes(m.group)).length;
  const groups = overview.groups;
  const counting = groups.filter((g) => g.kind !== "friendly").map((g) => g.key);
  // Grupper med bare kamper som ikke er spilt ennå finnes ikke i `groups`.
  const extra = [...new Set(overview.matches.map((m) => m.group))].filter((key) => !groups.some((g) => g.key === key));
  const filters: MatchFilter[] = [];
  const hasFriendly = groups.some((g) => g.kind === "friendly");
  if (hasFriendly && counting.length > 0) {
    filters.push({ key: "tellende", label: "Tellende", groups: [...counting, ...extra], count: count([...counting, ...extra]) });
  }
  filters.push({ key: "alle", label: "Alle", groups: [], count: overview.matches.length });
  if (groups.length > 1) {
    for (const group of groups) {
      const n = count([group.key]);
      if (n > 1) filters.push({ key: group.key, label: group.label, groups: [group.key], count: n });
    }
  }
  return filters;
}

/**
 * Når toppscorerlista sier noe om sesongen.
 *
 * Målscorerne er kjent for rundt 60 prosent av målene på 1950-tallet og nesten
 * alle fra 1980. Ei liste over halvparten av målene ville gjort en spiller med
 * tre kjente mål til sesongens toppscorer uten at noen vet det. Under to av tre
 * kjente mål vises ingen liste.
 */
function showScorers(overview: SeasonOverview): boolean {
  const { known, total } = overview.scorerCoverage;
  return known > 0 && total > 0 && known / total >= 2 / 3 && overview.topScorers.length > 0;
}

function TopScorers({ overview, scorers }: { overview: SeasonOverview; scorers: SeasonOverview["topScorers"] }) {
  const max = Math.max(...scorers.map((s) => s.goals));
  const { known, total } = overview.scorerCoverage;
  const hasCup = scorers.some((s) => s.cup > 0);
  const hasPlayoff = scorers.some((s) => s.playoff > 0);
  const surnameOnly = scorers.some((s) => s.surnameOnly);
  return (
    <section className="content-section">
      <h2 className="section-heading">
        <span className="section-heading-title">Toppscorere</span>
        <span className="muted section-count">serie{hasCup ? ", cup" : ""}{hasPlayoff ? ", kvalik" : ""}</span>
      </h2>
      <ol className={styles.scorerList}>
        {scorers.map((s) => (
          <li key={`${s.name}-${s.url}`}>
            <span>
              {s.url ? <a href={s.url}>{s.name}</a> : s.name}
              {s.surnameOnly ? <span className={styles.surname}> bare etternavn i kilden</span> : null}
            </span>
            <span className={styles.bar} aria-hidden="true">
              <span className={styles.barLeague} style={{ width: `${(s.league / max) * 100}%` }} />
              <span className={styles.barCup} style={{ width: `${(s.cup / max) * 100}%` }} />
              <span className={styles.barPlayoff} style={{ width: `${(s.playoff / max) * 100}%` }} />
            </span>
            <span className={styles.scorerGoals} aria-label={scorerLabel(s)}>{s.goals}</span>
          </li>
        ))}
      </ol>
      {hasCup || hasPlayoff ? (
        <p className={styles.legend}>
          <span><i className={styles.barLeague} />Serie</span>
          {hasCup ? <span><i className={styles.barCup} />Cup</span> : null}
          {hasPlayoff ? <span><i className={styles.barPlayoff} />Kvalifisering</span> : null}
        </p>
      ) : null}
      <p className="small muted prose">
        Treningskamper og selvmål er ikke med.
        {known < total ? ` Målscoreren er kjent for ${known} av ${total} mål, så lista kan mangle mål.` : ""}
        {surnameOnly ? " Der kilden bare har etternavnet, kan målene høre til flere spillere med samme navn." : ""}
      </p>
    </section>
  );
}

function scorerLabel(s: { goals: number; league: number; cup: number; playoff: number }): string {
  const parts = [`${s.league} i serien`];
  if (s.cup) parts.push(`${s.cup} i cupen`);
  if (s.playoff) parts.push(`${s.playoff} i kvalifiseringen`);
  return `${s.goals} mål: ${parts.join(", ")}`;
}

const POSITION_ORDER = ["keeper", "forsvar", "midtbane", "angrep"];
const POSITION_NAMES: Record<string, string> = { keeper: "Keepere", forsvar: "Forsvar", midtbane: "Midtbane", angrep: "Angrep" };

/** Stallister slik samtidige kilder oppga dem. Ikke bevis for at noen spilte. */
function DeclaredSquads({ squads, titles }: { squads: DeclaredSquad[]; titles: Map<string, string> }) {
  return (
    <section className="content-section" id="stallister">
      {squads.map((squad) => {
        const groups = POSITION_ORDER.map((position) => ({
          position, players: squad.players.filter((player) => player.position === position),
        })).filter((group) => group.players.length > 0);
        const rest = squad.players.filter((player) => !player.position || !POSITION_ORDER.includes(player.position));
        if (rest.length > 0) groups.push({ position: "", players: rest });
        return (
          <div key={squad.squad_id}>
            <h2 className="section-heading">
              <span className="section-heading-title">{squad.title ?? "Stallen ifølge kilden"}</span>
              <span className="muted section-count">{squad.players.length}</span>
            </h2>
            {groups.map((group) => (
              <p key={group.position} className="prose">
                {group.position ? <strong>{POSITION_NAMES[group.position]}: </strong> : null}
                {group.players.map((player, index) => (
                  <span key={`${player.name}-${index}`}>
                    {index > 0 ? ", " : ""}
                    {player.number !== null ? `${player.number} ` : ""}
                    {player.person_id ? <a href={`/personer/${player.person_id}`}>{player.name}</a> : player.name}
                  </span>
                ))}
              </p>
            ))}
            {squad.note ? <p className="small muted">{publicSourceNote(squad.note)}</p> : null}
            <SourceChips refs={squad.sources} titles={titles} />
          </div>
        );
      })}
    </section>
  );
}
