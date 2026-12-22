import type { Metadata } from "next";
import { trackDetails } from "@/lib/analytics-attrs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPersonById, getPersonIds, getPersonReportedTotals, getPersonRoles, getPersonSeasons, getPersonAbsences, getPersonTransfers, getSourceTitles, mergeRoleSpells } from "@/lib/people";
import type { PersonConflict, PersonMention, PersonReportedTotal, PersonRole, PersonSummary, PersonTransfer, PersonAbsence } from "@/lib/people";
import {
  getDerivedPlayerById,
  getDerivedPlayerNameForms,
  getDerivedPlayers,
} from "@/lib/derived-players";
import type { DerivedPlayer } from "@/lib/derived-players";
import { loadContributions } from "@/lib/archive";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd, personJsonLd } from "@/lib/jsonld";
import { pageMetadata, personTitle } from "@/lib/metadata";
import { contributionIssueUrl } from "@/lib/contribution-links";
import { ContributionButton } from "@/components/ContributionButton";
import { Contributions } from "@/components/Contributions";
import { SourceChips, collapseSources, pageList } from "@/components/SourceChips";
import styles from "../People.module.css";
import { HistoricalObservations } from "@/components/HistoricalObservations";
import { getPersonObservations } from "@/lib/historical-observations";
import { formatDate } from "@/lib/date";
import { getPlayerMatches } from "@aafkstats/query/services/player-matches";
import { playedSeasonSpan, totals } from "@/lib/player-career";
import type { PlayerMatch } from "@/lib/player-career";
import { PlayerCareer } from "@/components/people/PlayerCareer";
import { PlayerPartners } from "@/components/people/PlayerPartners";
import { getGoalPartners, getTeammates } from "@aafkstats/query/services/partners";
import { CoachSection } from "@/components/people/CoachSection";
import {
  getCoachMatches,
  getCoachOverview,
  getCoachPlayers,
  getLeagueSeasons,
  getSharedSeasons,
  isCurrentCoach,
} from "@aafkstats/query/services/coach-matches";
import { ShareButton } from "@/components/ShareButton";
import { getPlayerIntro } from "@/lib/player-register";
import { RecordMentions } from "@/components/RecordMentions";
import { StoryMentions } from "@/components/StoryMentions";
import { publicSourceNote } from "@/lib/source-note";
import { SourceDisagreement } from "@/components/SourceDisagreement";
import { getAgainstAafk } from "@aafkstats/query/services/against-aafk";
import { AgainstAafk } from "@/components/people/AgainstAafk";

const POSITION_LABELS: Record<string, string> = { keeper: "Keeper", forsvar: "Forsvar", midtbane: "Midtbane", angrep: "Angrep" };

const PROVIDER_LABELS: Record<string, string> = {
  "aafk-no": "aafk.no",
  nasjonalbiblioteket: "Nasjonalbiblioteket",
  wikipedia: "Wikipedia",
  contribution: "Bidrag",
};

const MONTHS = [
  "januar", "februar", "mars", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "desember",
];

/**
 * Datoer slik kildene oppgir dem, skrevet ut.
 *
 * Rollene har ulik oppløsning med vilje: styreåret 1962 er alt kilden sier om
 * de fleste verv, mens æresmedlemskapet har en eksakt dato. Skrevet som
 * `1915-12-11` ved siden av `1914–1915` ser det ut som en inkonsekvens i
 * arkivet i stedet for i kildene.
 */
function when(from: string, to: string | null): string {
  const day = (value: string): string => {
    const [year, month, date] = value.split("-");
    if (!month || !date) return year!;
    return `${Number(date)}. ${MONTHS[Number(month) - 1]} ${year}`;
  };
  if (to === null || to === from) return day(from);
  if (from.length === 4 && to.length === 4) return `${from}–${to}`;
  return `${day(from)} – ${day(to)}`;
}

/**
 * Beskrivelsen av en person, til søkemotorer og delingskort.
 *
 * Sto som «Roller og registrert kamphistorikk for X» på alle sidene, også de
 * hundrevis som bare har ett styreverv og ingen kamper. Den lovet kamphistorikk
 * arkivet ikke har, og gjorde alle personsidene like å se på utenfra. Her sier
 * teksten hva arkivet faktisk vet om nettopp denne personen.
 */
function personDescription(person: PersonSummary, matches: PlayerMatch[]): string {
  const facts: string[] = [];
  const career = totals(matches);
  if (career.played > 0) {
    const seasons = playedSeasonSpan(matches);
    const span = seasons ? (seasons.first === seasons.last ? ` i ${seasons.first}` : ` ${seasons.first}–${seasons.last}`) : "";
    const goals = career.goals > 0 ? ` og ${career.goals} mål` : "";
    facts.push(`${career.played} ${career.played === 1 ? "kamp" : "kamper"}${goals} for AaFK${span}`);
  }
  if (person.role_count > 0) {
    const span = person.first_role_year && person.last_role_year && person.first_role_year !== person.last_role_year
      ? ` ${person.first_role_year}–${person.last_role_year}`
      : person.first_role_year ? ` fra ${person.first_role_year}` : "";
    facts.push(`${person.role_count} ${person.role_count === 1 ? "verv" : "verv"} i klubben${span}`);
  }

  if (facts.length === 0) return `${person.name} i AaFK-arkivet: kildeført oversikt over det arkivet har registrert.`;
  return `${person.name}: ${facts.join(", ")}. Kildeført i AaFK-arkivet.`;
}

export function generateStaticParams(): { id: string }[] {
  // Begge slag: de med personfil, og de arkivet bare kjenner fra
  // lagoppstillingene. Uten den andre halvparten hadde klubbens toppscorer
  // gjennom 2010-tallet ingen adresse i det hele tatt.
  return [...getPersonIds(), ...getDerivedPlayers().map((player) => player.id)].map((id) => ({ id }));
}

/** Beskrivelsen av en spiller arkivet bare kjenner fra lagoppstillingene. */
function derivedDescription(player: DerivedPlayer, matches: PlayerMatch[]): string {
  const career = totals(matches);
  const span = player.firstSeason === player.lastSeason
    ? ` i ${player.firstSeason}`
    : ` ${player.firstSeason}–${player.lastSeason}`;
  const goals = career.goals > 0 ? `, ${career.goals} mål` : "";
  return `${player.name}: ${career.played} ${career.played === 1 ? "kamp" : "kamper"} for AaFK${span}${goals}. `
    + (player.fromEventsOnly ? "Kjent fra målene i kampreferatene." : "Utledet av lagoppstillingene i AaFK-arkivet.");
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const person = getPersonById(id);
  if (person) {
    const matches = getPlayerMatches({ personId: id });
    const title = personTitle({ name: person.name, appearances: totals(matches).played, roleCount: person.role_count });
    return pageMetadata(title, personDescription(person, matches), `/personer/${id}`);
  }
  const derived = getDerivedPlayerById(id);
  if (derived) {
    const matches = getPlayerMatches({ personKey: derived.personKey });
    return pageMetadata(
      personTitle({ name: derived.name, appearances: totals(matches).played }),
      derivedDescription(derived, matches),
      `/personer/${id}`,
    );
  }
  return { title: "Person ikke funnet" };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const person = getPersonById(id);
  if (!person) {
    const derived = getDerivedPlayerById(id);
    if (derived) return <DerivedPlayerPage player={derived} />;
    notFound();
  }

  const roles = mergeRoleSpells(getPersonRoles(id)).reverse();
  const seasons = getPersonSeasons(id);
  const transfers = getPersonTransfers(id);
  const absences = getPersonAbsences(id);
  const against = getAgainstAafk(id);
  const reportedTotals = getPersonReportedTotals(id);
  const sourceTitles = getSourceTitles();
  const contributions = loadContributions(id, "person");
  const observations = getPersonObservations(id);
  const matches = getPlayerMatches({ personId: id });
  const career = totals(matches);
  const matchSpan = playedSeasonSpan(matches);
  const squadNumbers = Object.fromEntries(seasons.map((season) => [season.season, season.number]));
  const coach = coachData(id);
  const initials = person.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
  // Kampene, ikke lagoppstillingene alene: en målscorer fra 1950-tallet har
  // ingen oppstilling, men har spilt.
  const played = career.played > 0;
  const missingMatchLinks = person.position !== null && !played;
  const squadSpan = seasons.length > 0
    ? ` i stallister fra ${seasons.at(-1)!.season} til ${seasons[0]!.season}`
    : "";
  const noLinkedContent = roles.length === 0 && seasons.length === 0 && transfers.length === 0 &&
    person.mentions.length === 0 && person.conflicts.length === 0 && observations.length === 0;
  const unresolvedConflicts = person.conflicts.filter((c) => !c.resolved);
  const resolvedConflicts = person.conflicts.filter((c) => c.resolved);

  return (
    <article>
      <JsonLd
        data={[
          personJsonLd({
            id,
            name: person.name,
            nationality: person.nationality,
            description: personDescription(person, matches),
            wikidata: person.wikidata,
            // De viste rolletitlene, uten gjentakelser. Ti år i styret er ett verv
            // å beskrive utad, ikke ti.
            roles: [...new Set(roles.map((role) => role.title))],
            played,
          }),
          breadcrumbJsonLd([
            played ? { name: "Spillerne", path: "/spillere" } : { name: "Personer", path: "/personer" },
            { name: person.name, path: `/personer/${id}` },
          ]),
        ]}
      />
      {played
        ? <Link href="/spillere" className={styles.backLink}>← Alle spillerne</Link>
        : <Link href="/personer" className={styles.backLink}>← Tilbake til personer</Link>}
      <header className={`page-header ${styles.detailHeader}`}>
        <div className={styles.detailMonogram} aria-hidden="true">{initials}</div>
        <div>
          <p className="eyebrow">Person i AaFK-arkivet</p>
          <h1>{person.name}</h1>
          <div className={styles.detailMeta}>
            {person.position ? <span>{POSITION_LABELS[person.position] ?? person.position}</span> : null}
            {person.nationality ? <span>{person.nationality}</span> : null}
            {person.birth_date ? (
              <span>Født {person.birth_date.length === 4 ? person.birth_date : formatDate(person.birth_date)}{person.birth_place ? ` i ${person.birth_place}` : ""}</span>
            ) : null}
            {matchSpan ? <span>Kamper {matchSpan.first === matchSpan.last ? matchSpan.first : `${matchSpan.first}–${matchSpan.last}`}</span> : null}
            {person.first_role_year ? <span>Roller {person.first_role_year}–{person.last_role_year}</span> : null}
          </div>
          <div className="share-row"><ShareButton path={`/personer/${id}`} title={person.name} /></div>
        </div>
      </header>
      <PlayerIntro sentences={getPlayerIntro(id, person.position)} />
      <RecordMentions path={`/personer/${id}`} />
      <StoryMentions path={`/personer/${id}`} />

      {matches.length > 0 ? (
        <>
          <PlayerCareer name={person.name} matches={matches} squadNumbers={squadNumbers} personPath={`/personer/${id}`} />
          <PlayerPartners
            name={person.name}
            teammates={getTeammates({ personId: id })}
            goalPartners={getGoalPartners({ personId: id })}
          />
        </>
      ) : null}
      {coach ? <CoachSection name={person.name} alsoPlayer={matches.length > 0} {...coach} /> : null}

      <div className={styles.detailGrid}>
        <div>
          {missingMatchLinks ? (
            <section className={styles.dataGap}>
              <h2>Kampkoblinger mangler</h2>
              <p>
                Arkivet har registrert {person.name} som spiller{squadSpan}, men har
                foreløpig ikke koblet kamptropper og lagoppstillinger til denne
                personoppføringen. Derfor vises ikke kampantall eller starter ennå.
              </p>
            </section>
          ) : noLinkedContent ? (
            <section className={styles.dataGap}>
              <h2>Ingen koblede oppføringer ennå</h2>
              <p>
                Personen er registrert i arkivet, men ingen kamper, roller eller historiske
                publikasjoner er koblet til oppføringen ennå. Det er et dokumentert hull i
                arkivet, ikke en påstand om personens tilknytning til klubben.
              </p>
            </section>
          ) : null}

          {roles.length > 0 ? (
            <section className={styles.section}>
              <h2>Roller og verv</h2>
              <ol className={styles.timeline}>
                {roles.map((role) => <Role key={role.role_id} role={role} titles={sourceTitles} />)}
              </ol>
            </section>
          ) : null}

          {/* Uenige kilder om vervene står under rollene som én sammenfoldet linje.
              De åpne først, så de avgjorte, som bare er kildehistorikk. */}
          {person.conflicts.length > 0 ? (
            <div className={styles.conflicts}>
              {unresolvedConflicts.length > 0 ? (
                <Conflicts conflicts={unresolvedConflicts} titles={sourceTitles} personName={person.name} personId={id} />
              ) : null}
              {resolvedConflicts.length > 0 ? <ResolvedConflictNotes conflicts={resolvedConflicts} titles={sourceTitles} /> : null}
            </div>
          ) : null}

          {against ? <AgainstAafk name={person.name} data={against} /> : null}

          {transfers.length > 0 ? (
            <section className={styles.section}>
              <div className={styles.sectionHeading}>
                <h2>Overganger</h2>
                <span>{transfers.length}</span>
              </div>
              <ol className={styles.transferList}>
                {transfers.map((entry) => (
                  <Transfer key={entry.date + entry.direction + (entry.club ?? "")} transfer={entry} titles={sourceTitles} />
                ))}
              </ol>
              <p className={`small muted ${styles.transferCaveat}`}>
                Kildeført enkeltvis · lista er ikke fullstendig.
              </p>
            </section>
          ) : null}

          {reportedTotals.length > 0 ? (
            <ReportedTotals totals={reportedTotals} titles={sourceTitles} />
          ) : null}

          <HistoricalObservations observations={observations} titles={sourceTitles} className={styles.section} />

          {/* Fravær er fotnote: sammenfoldet nederst, i samme dempede uttrykk som
              kildeuenighet. Kildene er få og kan ta feil. */}
          {absences.length > 0 ? (
            <details className="source-disagreement" id="fravaer" {...trackDetails("absence")}>
              <summary>Kjent fravær: {absences.length} {absences.length === 1 ? "oppføring" : "oppføringer"}</summary>
              <div className="source-disagreement-body">
                <ul className={styles.absenceList}>
                  {absences.map((entry) => <Absence key={entry.absence_id} absence={entry} titles={sourceTitles} />)}
                </ul>
                <p className="small muted">
                  Bare det klubben eller pressen har offentliggjort, ikke mer detaljert enn kilden. Lista er ikke
                  fullstendig, og kildene kan ta feil. Kamper borte er tellende kamper utenfor troppen, regnet fra
                  oppstillingene.
                </p>
              </div>
            </details>
          ) : null}


          {/* Med kamper står sesongene i kamplista over, med draktnummer. Tabellen
              trengs bare for spillere arkivet kjenner fra stallister alene. */}
          {seasons.length > 0 && matches.length === 0 ? (
            <section className={styles.section}>
              <h2>Registrerte sesonger</h2>
              <div className="table-scroll">
                <table className={styles.seasonTable}>
                  <thead><tr><th>Sesong</th><th>Nr.</th><th>Kamptropper</th><th>Starter</th><th>Mål</th></tr></thead>
                  <tbody>
                    {seasons.map((season) => (
                      <tr key={season.season}>
                        <td><Link href={`/sesong/${season.season}`}>{season.season}</Link></td>
                        <td>{season.number ?? "–"}</td><td>{season.appearances}</td><td>{season.starts}</td><td>{season.goals}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {person.mentions.length > 0 ? <Mentions mentions={person.mentions} titles={sourceTitles} /> : null}
        </div>

        <aside className={styles.asideCard}>
          <h2>Dette vet arkivet</h2>
          <dl>
            {played ? (
              <>
                <div><dt>Kamper spilt</dt><dd>{career.played}</dd></div>
                <div><dt>Mål</dt><dd>{career.goals}</dd></div>
              </>
            ) : null}
            {seasons.length > 0 ? (
              <div><dt>Stallister</dt><dd>{seasons.length} {seasons.length === 1 ? "sesong" : "sesonger"}</dd></div>
            ) : null}
            {person.role_count > 0 ? <div><dt>Kildeførte roller</dt><dd>{person.role_count}</dd></div> : null}
            {transfers.length > 0 ? <div><dt>Overganger</dt><dd>{transfers.length}</dd></div> : null}
            {observations.length > 0 ? <div><dt>Funn i kildene</dt><dd>{observations.length}</dd></div> : null}
            {person.mentions.length > 0 ? (
              <div><dt>Omtalt i</dt><dd>{person.mentions.length} {person.mentions.length === 1 ? "publikasjon" : "publikasjoner"}</dd></div>
            ) : null}
          </dl>
          {person.wikidata ? <p className="small"><a href={`https://www.wikidata.org/wiki/${person.wikidata}`}>Åpne Wikidata →</a></p> : null}
          {person.note ? <p className="small muted">{publicSourceNote(person.note, sourceTitles)}</p> : null}
          <ContributionButton
            scope="person"
            targetId={id}
            title={person.name}
            label="Bidra om personen"
          />
        </aside>
      </div>

      <Contributions contributions={contributions} />
    </article>
  );
}

/**
 * Alt trenerdelen trenger, eller null for en person uten kamper som hovedtrener.
 *
 * Periodene og naboene kommer fra oversikten over alle trenere, slik at «etter
 * Åkeby, før Jönsson» på Rekdals side er de samme radene som trenerlista viser.
 */
function coachData(id: string) {
  const matches = getCoachMatches(id);
  const shared = getSharedSeasons(id);
  if (matches.length === 0 && shared.length === 0) return null;
  const all = getCoachOverview().spells;
  const indexes = all.flatMap((spell, i) => (spell.personId === id ? [i] : []));
  const spells = indexes.map((i) => all[i]!);
  const neighbours = indexes.map((i) => ({ before: all[i - 1] ?? null, after: all[i + 1] ?? null }));
  const seasons = [...new Set(matches.map((m) => m.season))];
  return {
    matches,
    spells,
    neighbours,
    leagueSeasons: getLeagueSeasons(seasons),
    players: getCoachPlayers(id),
    shared,
    current: isCurrentCoach(id),
  };
}

const ABSENCE_REASON: Record<string, string> = {
  injury: "Skadet",
  illness: "Syk",
  suspension: "Karantene",
  international: "Landslag",
  other: "Borte",
};
const BODY_PART: Record<string, string> = {
  head: "hode", neck: "nakke", shoulder: "skulder", back: "rygg", groin: "lyske", hip: "hofte",
  thigh: "lår", knee: "kne", calf: "legg", ankle: "ankel", foot: "fot",
};
const INJURY_KIND: Record<string, string> = {
  muscle: "muskelskade", ligament: "leddbånd", fracture: "brudd", concussion: "hjernerystelse",
};

/**
 * Én kildeført skade eller annet fravær. Bare det kilden sier: kroppsdel og art
 * der den oppgir dem, og aldri grunnen bak «borte av andre grunner».
 */
function Absence({ absence, titles }: { absence: PersonAbsence; titles: Map<string, string> }) {
  const detail = [
    absence.body_part ? BODY_PART[absence.body_part] : null,
    absence.injury_kind ? INJURY_KIND[absence.injury_kind] : null,
    absence.surgery === 1 ? "operert" : null,
    absence.doubtful === 1 ? "usikker før kamp" : null,
  ].filter(Boolean).join(", ");
  const sources = absence.providers.map((provider) => PROVIDER_LABELS[provider.providerId] ?? provider.providerId);
  return (
    <li>
      <span className={styles.absenceWhen}>{when(absence.from_date, absence.until_date)}</span>{" "}
      {ABSENCE_REASON[absence.reason]}
      {detail ? ` (${detail})` : null}
      {absence.onset ? (
        <>
          , i kampen <Link href={absence.onset.url}>{absence.onset.label}</Link>
          {absence.onset_minute ? `, ${absence.onset_minute}. minutt` : ""}
        </>
      ) : null}
      {absence.missed > 0 ? `. Borte i ${absence.missed} ${absence.missed === 1 ? "kamp" : "kamper"}` : null}
      {absence.expected_return ? `. Anslag da: ${absence.expected_return}` : null}.
      {absence.note ? ` ${publicSourceNote(absence.note, titles)}` : null}
      {absence.sources.length > 0 || absence.providers.length > 0 ? (
        <span className="muted">
          {" "}Kilde:{" "}
          {absence.providers.map((provider, index) => (
            <span key={`${provider.providerId}-${provider.url ?? index}`}>
              {index > 0 && ", "}
              {provider.url ? <a href={provider.url} rel="nofollow">{sources[index]}</a> : sources[index]}
            </span>
          ))}
          {absence.sources.length > 0 ? <SourceChips refs={absence.sources} titles={titles} /> : null}
        </span>
      ) : null}
    </li>
  );
}

/** En kompakt overgangsrad. Detaljert proveniens er tilgjengelig uten å dominere lista. */
function Transfer({ transfer, titles }: { transfer: PersonTransfer; titles: Map<string, string> }) {
  const KINDS: Record<string, string> = {
    loan: "lån",
    loan_return: "tilbake fra lån",
    free: "kontraktløs",
    academy: "egen ungdom",
    released: "kontrakt utløpt",
    retired: "la opp",
  };
  const fallback = KINDS[transfer.kind] ?? "Ukjent klubb";
  const club = transfer.club ?? fallback;
  const hasDetails = transfer.note !== null || transfer.sources.length > 0 || transfer.providers.length > 0;
  const clubName = transfer.club_id
    ? <Link href={`/motstander/${transfer.club_id}`}>{club}</Link>
    : club;

  return (
    <li>
      <time>{when(transfer.date, null)}</time>
      <div className={styles.transferBody}>
        <div className={styles.transferRoute}>
          <span className={styles.transferDirection}>{transfer.direction === "in" ? "Inn" : "Ut"}</span>
          <strong>
            {transfer.direction === "in" ? <>{clubName} <span aria-hidden="true">→</span> AaFK</> : <>AaFK <span aria-hidden="true">→</span> {clubName}</>}
          </strong>
          {transfer.club !== null && transfer.kind !== "transfer" && KINDS[transfer.kind]
            ? <span className={styles.transferKind}>{KINDS[transfer.kind]}</span>
            : null}
        </div>
        {hasDetails ? (
          <details className={styles.transferDetails} {...trackDetails("transfer-source")}>
            <summary>Kilde</summary>
            <div>
              {transfer.note ? <p>{publicSourceNote(transfer.note, titles)}</p> : null}
              <SourceChips refs={transfer.sources} titles={titles} />
              {transfer.providers.length > 0 ? (
                <p>
                  {transfer.providers.map((provider, index) => (
                    <span key={`${provider.providerId}-${provider.url ?? index}`}>
                      {index > 0 && " · "}
                      {provider.url
                        ? <a href={provider.url} rel="nofollow">{PROVIDER_LABELS[provider.providerId] ?? provider.providerId}</a>
                        : (PROVIDER_LABELS[provider.providerId] ?? provider.providerId)}
                      {provider.note ? <> · {publicSourceNote(provider.note, titles)}</> : null}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Organisasjonen vervet hørte til, når det er noe annet enn klubben selv.
 *
 * De aller fleste verv er i Aalesunds Fotballklubb, og å skrive det på hver rad
 * ville bare gjenta sidas emne. Men et styreverv i Ålesund Fotball AS eller en
 * jobb i stadionselskapet er noe annet, og står ved siden av et klubbverv for
 * de samme årene. Uten navnet ser to slike rader ut som samme verv to ganger.
 */
function roleOrganization(role: PersonRole): string | null {
  if (role.organization_names && role.organization_names.length > 1) return role.organization_name;
  if (!role.organization_id || role.organization_id === "aafk") return null;
  return role.organization_name;
}

function Role({ role, titles }: { role: PersonRole; titles: Map<string, string> }) {
  const where = [roleOrganization(role), role.body].filter(Boolean).join(" · ");
  return (
    <li>
      <time>{when(role.from_date, role.to_date)}</time>
      <div>
        <h3>{role.title}</h3>
        {where ? <p className={styles.roleBody}>{where}</p> : null}
        {role.note ? <p className="small muted">{publicSourceNote(role.note, titles)}</p> : null}
        <SourceChips refs={role.sources} titles={titles} />
      </div>
    </li>
  );
}

/** Vervnøklene i konfliktfeltene, slik de skrives i en setning. */
const CONFLICT_OFFICES: Record<string, string> = {
  aeresmedlem: "æresmedlemskapet",
  "formann-dameavdelingen": "formann i dameavdelingen",
};

/**
 * Feltet som det står i en setning: `formann.1968` blir «formann 1968», og
 * `aeresmedlem.from` blir «startåret for æresmedlemskapet».
 */
function conflictLabel(field: string): string {
  const [office, detail] = field.replace(/^roles\./, "").split(".");
  if (!office) return field;
  const name = CONFLICT_OFFICES[office] ?? office.replace(/-/g, " ");
  if (detail === "from") return `startåret for ${name}`;
  if (detail === "to") return `sluttåret for ${name}`;
  return detail ? `${name} ${detail}` : name;
}

/** Hva kildene er uenige om, kort nok til å stå på én linje. */
function conflictWhat(conflicts: PersonConflict[]): string {
  const labels = conflicts.map((conflict) => conflictLabel(conflict.field));
  if (labels.length > 3) return `${labels.length} verv`;
  return labels.length === 1 ? labels[0]! : `${labels.slice(0, -1).join(", ")} og ${labels.at(-1)}`;
}

/**
 * Verv der kildene oppgir ulike navn.
 *
 * Arkivet velger ikke mellom dem, og det skal leseren kunne se. Men det er en
 * opplysning om kildene, ikke om personen, og står derfor sammenfoldet.
 */
function Conflicts({ conflicts, titles, personName, personId }: {
  conflicts: PersonConflict[];
  titles: Map<string, string>;
  personName: string;
  /** Brukes til å peke rettelsesskjemaet på nøyaktig denne personsida. */
  personId: string;
}) {
  return (
    <SourceDisagreement summary={`Kildene er uenige om ${conflictWhat(conflicts)}`}>
      {conflicts.map((conflict) => {
        const label = conflictLabel(conflict.field);
        return (
          <div key={conflict.field} className="conflict">
            <p className="conflict-field">{label[0]!.toUpperCase() + label.slice(1)}</p>
            <ul className="conflict-values">
              {conflict.values.map((value) => (
                <li key={`${value.providerId}-${String(value.value)}`}>
                  <strong>{String(value.value)}</strong>
                  <span className="muted"> · {PROVIDER_LABELS[value.providerId] ?? value.providerId}</span>
                  {value.note ? <span className="small muted conflict-note">{publicSourceNote(value.note, titles)}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <p className="small muted">
        Arkivet velger ikke mellom dem. Vet du hvilken som stemmer,{" "}
        <ContributionButton
          scope="person"
          targetId={personId}
          title={personName}
          kind="correction"
          variant="inline"
          prompt={`Kildene er uenige om vervene til ${personName}. Hvilken stemmer, og hvor vet du det fra?`}
          label="si fra"
        />.
      </p>
    </SourceDisagreement>
  );
}

/**
 * Avgjorte uenigheter, som ren kildehistorikk: hvordan verdien ble fastslått.
 */
function ResolvedConflictNotes({ conflicts, titles }: { conflicts: PersonConflict[]; titles: Map<string, string> }) {
  return (
    <SourceDisagreement summary={`Kildene var uenige om ${conflictWhat(conflicts)}`}>
      {conflicts.map((conflict) => {
        const label = conflictLabel(conflict.field);
        return (
          <div key={conflict.field} className="conflict">
            <p className="conflict-field">{label[0]!.toUpperCase() + label.slice(1)}</p>
            <p className="small">
              Arkivet bruker <strong>{String(conflict.chosen)}</strong>.{" "}
              <span className="muted">
                {decisionText(conflict.decision)}{conflict.decidedAt ? `, ${formatDate(conflict.decidedAt)}` : ""}. {conflict.reason ? publicSourceNote(conflict.reason, titles) : null}
                {conflict.locked ? " Verdien er låst mot ny innhøsting." : ""}
              </span>
            </p>
          </div>
        );
      })}
    </SourceDisagreement>
  );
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

/**
 * Publikasjonene som omtaler personen.
 *
 * Ikke en påstand om hva de sier — bare at navnet står der, gjenkjent mot
 * registeret. For flere av de eldre er dette hele sporet arkivet har etter dem.
 */
function Mentions({ mentions, titles }: { mentions: PersonMention[]; titles: Map<string, string> }) {
  const shown = collapseSources(mentions, titles);
  return (
    <section className={styles.section}>
      <h2>Omtalt i</h2>
      <p className="small muted">
        {shown.length} {shown.length === 1 ? "publikasjon nevner" : "publikasjoner nevner"} navnet.
        Sidetallet er første treff i hver.
      </p>
      <ul className={styles.mentionList}>
        {[...shown]
          .sort((a, b) => a.title.localeCompare(b.title, "nb"))
          .map((mention) => (
            <li key={mention.title}>
              <Link href={`/kilder/${mention.sourceId}`}>
                {mention.title}<span className="num">{pageList(mention)}</span>
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}

/**
 * En spiller arkivet bare kjenner fra lagoppstillingene.
 *
 * Sida sier bare det oppstillingene viser: sesonger, kamper, starter og mål.
 * Ingen nasjonalitet, posisjon eller draktnummer — de kommer fra personfila, og
 * finnes den ikke, vet arkivet det ikke. En utledet side som gjettet på
 * nasjonalitet ville vært en påstand uten kilde, og det er hele grunnen til at
 * dette laget kan finnes uten å svekke resten av arkivet.
 *
 * Den er ikke en fattigere utgave av en personside. Den er en annen slags
 * oppføring, på samme måte som et kildedokumentert resultat er noe annet enn en
 * kanonisk kamp, og den sier tydelig hva den er.
 */
/**
 * To setninger om hvem spilleren var, før tallrekka. Lenken til /spillere står
 * her fordi plasseringen ellers ikke har noe å sammenlignes med.
 */
function PlayerIntro({ sentences }: { sentences: string[] }) {
  if (sentences.length === 0) return null;
  const [first, ...rest] = sentences;
  return (
    <p className={`lead ${styles.intro}`}>
      {first}
      {rest.length > 0 && <> {rest.join(" ")}</>}{" "}
      <Link href="/spillere#toppene" className={styles.introLink}>Se alle spillerne</Link>
    </p>
  );
}

function DerivedPlayerPage({ player }: { player: DerivedPlayer }) {
  const matches = getPlayerMatches({ personKey: player.personKey });
  const career = totals(matches);
  const nameForms = getDerivedPlayerNameForms(player.personKey);
  const initials = player.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
  // «Ingebrigtsen» og «E. Løvold» er ikke nok til å skille to personer.
  const surnameOnly = !/\s/.test(player.name.replace(/^(\S\.\s*)+/, ""));

  return (
    <article>
      <JsonLd
        data={[
          personJsonLd({
            id: player.id,
            name: player.name,
            nationality: null,
            description: derivedDescription(player, matches),
            wikidata: null,
            roles: [],
            played: true,
          }),
          breadcrumbJsonLd([
            { name: "Spillerne", path: "/spillere" },
            { name: player.name, path: `/personer/${player.id}` },
          ]),
        ]}
      />
      <Link href="/spillere" className={styles.backLink}>← Alle spillerne</Link>
      <header className={`page-header ${styles.detailHeader}`}>
        <div className={styles.detailMonogram} aria-hidden="true">{initials}</div>
        <div>
          <p className="eyebrow">Spiller i AaFK-arkivet</p>
          <h1>{player.name}</h1>
          <div className={styles.detailMeta}>
            <span>Kamper {player.lastSeason !== player.firstSeason ? `${player.firstSeason}–${player.lastSeason}` : player.firstSeason}</span>
            {career.goals > 0 ? <span>{career.goals} mål</span> : null}
          </div>
          <div className="share-row"><ShareButton path={`/personer/${player.id}`} title={player.name} /></div>
        </div>
      </header>
      <PlayerIntro sentences={getPlayerIntro(player.id)} />
      <RecordMentions path={`/personer/${player.id}`} />
      <StoryMentions path={`/personer/${player.id}`} />

      <PlayerCareer name={player.name} matches={matches} personPath={`/personer/${player.id}`} />
      <PlayerPartners
        name={player.name}
        teammates={getTeammates({ personKey: player.personKey })}
        goalPartners={getGoalPartners({ personKey: player.personKey })}
      />

      <div className={styles.derivedNote}>
        <section className={styles.dataGap}>
          <h2>{player.fromEventsOnly ? "Kjent bare fra målene" : "Kjent bare fra lagoppstillingene"}</h2>
          {player.fromEventsOnly ? (
            <p>
              Arkivet kjenner {player.name} fra kampreferatene og har ingen lagoppstilling
              {surnameOnly ? (
                <>. Kildene skriver bare etternavnet, så målene kan tilhøre flere spillere
                med samme navn. Vet du hvem det var, hører vi gjerne fra deg.</>
              ) : <> der navnet står. Kampene uten mål mangler derfor trolig.</>}
            </p>
          ) : (
            <p>
              Alt på denne sida er regnet ut fra lagoppstillingene i kampene. Derfor står det
              ingenting her om posisjon, nasjonalitet eller draktnummer. Vet du noe om{" "}
              {player.name}, hører vi gjerne fra deg.
            </p>
          )}
          {nameForms.length > 1 && (
            <p className="small muted">
              Kildene skriver navnet på {nameForms.length} måter: {nameForms.join(", ")}.
            </p>
          )}
          <p>
            <ContributionButton
              scope="person"
              targetId={player.id}
              title={player.name}
              kind="missing"
              prompt={`Vet du mer om ${player.name}? Fullt navn, fødselsår, posisjon eller hva hen gjorde i AaFK.`}
              label="Fortell om spilleren"
            />
          </p>
          <p className="small muted">
            Har du GitHub-konto, kan du også{" "}
            <a href={contributionIssueUrl("manglende-person", player.name, {
              navn: player.name,
              tilknytning: "Spiller",
              ...(nameForms.length > 1
                ? { rolle: `Kildene skriver navnet på ${nameForms.length} måter: ${nameForms.join(", ")}.` }
                : {}),
            })}>legge til en personfil der</a>.
          </p>
        </section>
      </div>
    </article>
  );
}

const METRIC_LABELS: Record<PersonReportedTotal["metric"], string> = { goals: "Mål", appearances: "Kamper" };

function totalLabel(total: PersonReportedTotal): string {
  const span = total.year_from && total.year_to
    ? ` ${total.year_from}–${total.year_to}`
    : total.year_from ? ` fra ${total.year_from}` : total.year_to ? ` til ${total.year_to}` : "";
  const scope = total.scope === "eliteserien" ? " i Eliteserien" : " for AaFK";
  return `${METRIC_LABELS[total.metric]}${scope}${span}`;
}

/**
 * Summer en bok eller et blad oppgir, med arkivets egen telling ved siden av.
 * Forskjellen er som regel kamper eller bytter arkivet mangler, og den skal synes.
 */
function ReportedTotals({ totals, titles }: { totals: PersonReportedTotal[]; titles: Map<string, string> }) {
  // Tall for én sesong (som klubbens årsstatistikk i medlemsbladet) samles i en
  // tabell; summer over flere år står hver for seg med forklaringen av avviket.
  const isSeason = (t: PersonReportedTotal) => t.year_from !== null && t.year_from === t.year_to && t.scope === "all_matches";
  const seasonal = totals.filter(isSeason);
  const spans = totals.filter((t) => !isSeason(t));
  return (
    <section className={styles.section}>
      <h2>Tall fra kildene</h2>
      {seasonal.length > 0 ? <SeasonTotals totals={seasonal} titles={titles} /> : null}
      <ul className={styles.reportedTotals}>
        {spans.map((total, index) => (
          <li key={index}>
            <strong>{totalLabel(total)}: {total.value}</strong>
            {total.archive_value === total.value
              ? <span className="small muted"> · arkivet har det samme</span>
              : <span className="small muted"> · arkivet har {total.archive_value}</span>}
            {total.note ? <p className="small muted">{publicSourceNote(total.note, titles)}</p> : null}
            {total.archive_value !== total.value ? (
              <SourceDisagreement summary="Hvorfor tallene er ulike">
                <GapExplanation total={total} />
              </SourceDisagreement>
            ) : null}
            <SourceChips refs={total.sources} titles={titles} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Sesongtall fra kildene ved siden av arkivets telling for samme sesong. Klubbens
 * egen statistikk talte også private kamper og treningskamper, som arkivet stort
 * sett mangler før 2011; derfor blir arkivets tall ofte lavere.
 */
function SeasonTotals({ totals, titles }: { totals: PersonReportedTotal[]; titles: Map<string, string> }) {
  const bySeason = new Map<number, { appearances?: PersonReportedTotal; goals?: PersonReportedTotal }>();
  for (const total of totals) {
    const row = bySeason.get(total.year_from!) ?? {};
    row[total.metric] = total;
    bySeason.set(total.year_from!, row);
  }
  const seasons = [...bySeason.keys()].sort((a, b) => a - b);
  const cell = (t?: PersonReportedTotal) => t
    ? <>{t.value}{t.archive_value !== t.value ? <span className="small muted"> ({t.archive_value})</span> : null}</>
    : "–";
  // Fellesteksten om hva klubben talte står under tabellen; resten av notatet
  // (skrivemåter, uenighet på siden) vises per sesong.
  const notes = totals
    .map((t) => ({ season: t.year_from!, text: (t.note ?? "").replace(/^Klubbens egen statistikk for A-laget[^)]*\)\.\s*/, "") }))
    .filter((n, i, all) => n.text.length > 0 && all.findIndex((m) => m.season === n.season && m.text === n.text) === i);
  const sources = totals.flatMap((t) => t.sources);
  return (
    <>
      <div className="table-scroll">
        <table className={styles.seasonTable}>
          <thead><tr><th>Sesong</th><th>Kamper</th><th>Mål</th></tr></thead>
          <tbody>
            {seasons.map((season) => {
              const row = bySeason.get(season)!;
              return (
                <tr key={season}>
                  <td><Link href={`/sesong/${season}`}>{season}</Link></td>
                  <td>{cell(row.appearances)}</td>
                  <td>{cell(row.goals)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        Kildens tall for hele sesongen, med arkivets i parentes der de er ulike. Klubbens egen statistikk
        talte også private kamper og treningskamper, og dem mangler arkivet for de fleste sesonger før 2011.
      </p>
      {notes.map((n, index) => (
        <p key={index} className="small muted">{n.season}: {n.text}</p>
      ))}
      <SourceChips refs={sources} titles={titles} />
    </>
  );
}

function seasonSpan(seasons: number[]): string {
  if (seasons.length === 0) return "";
  const first = seasons[0]!;
  const last = seasons.at(-1)!;
  return first === last ? `${first}` : `${first}–${last}`;
}

/**
 * Hva arkivet selv kan si om forskjellen. Hullene i kampene arkivet har, gir et
 * tak for hvor mye av den som kan ligge der; resten må ligge i kamper arkivet ikke
 * har, eller i at kilden teller annerledes. Avviket står åpent til en kilde lukker
 * det: siden velger aldri ett av tallene.
 */
function GapExplanation({ total }: { total: PersonReportedTotal }) {
  const { gap } = total;
  const span = seasonSpan(gap.seasons.map((s) => s.season));
  if (gap.gap < 0) {
    return (
      <p className="small muted">
        Arkivet har {-gap.gap} flere enn kilden. Kilden kan ha telt færre kamper, eller arkivet har noe for mye.
        Avviket er ikke avklart.
      </p>
    );
  }
  const goals = total.metric === "goals";
  const anonymous = gap.seasons.reduce((n, s) => n + s.anonymousGoals, 0);
  const noLineup = gap.seasons.reduce((n, s) => n + s.matchesWithoutLineup, 0);
  const bench = gap.seasons.reduce((n, s) => n + s.benchUnknown, 0);
  const holes: string[] = [];
  if (goals && anonymous > 0) holes.push(`${anonymous} AaFK-mål uten kjent målscorer`);
  if (!goals && noLineup > 0) holes.push(`${noLineup} kamper uten kjent oppstilling`);
  if (!goals && bench > 0) holes.push(`${bench} kamper med spilleren på benken der byttene ikke er registrert`);
  const holesText = holes.length > 0
    ? `I sesongene arkivet har spilleren${span ? ` (${span})` : ""} har kampene ${holes.join(" og ")}.`
    : `I sesongene arkivet har spilleren${span ? ` (${span})` : ""} er det ingen kjente hull i kampene.`;
  let verdict: string;
  if (gap.seasons.length === 0) {
    verdict = "Arkivet knytter ikke spilleren til noen kamper i perioden, så hele forskjellen er åpen.";
  } else if (gap.unexplained === 0) {
    verdict = "Det er nok til å forklare hele forskjellen, og den kan lukkes med flere referater fra de kampene.";
  } else if (gap.explainable === 0) {
    verdict = `Forskjellen på ${gap.gap} må derfor ligge i kamper arkivet ikke har, eller i at kilden teller annerledes.`;
  } else {
    verdict = `Det forklarer høyst ${gap.explainable} av forskjellen på ${gap.gap}. Minst ${gap.unexplained} må ligge i kamper arkivet ikke har, eller i at kilden teller annerledes.`;
  }
  const noFriendlies = gap.unexplained > 0 && gap.seasons.length > 0 &&
    gap.seasonsWithoutFriendlies.length === gap.seasons.length && total.scope === "all_matches"
    ? " Arkivet har ingen treningskamper fra disse sesongene."
    : "";
  return (
    <>
      <p className="small muted">{holesText} {verdict}{noFriendlies} Avviket er ikke avklart.</p>
      {gap.seasons.length > 1 ? (
        <details className="small muted">
          <summary>Per sesong</summary>
          <ul>
            {gap.seasons.map((s) => (
              <li key={s.season}>
                {s.season}: arkivet har {s.archive}
                {goals && s.anonymousGoals > 0 ? `, ${s.anonymousGoals} AaFK-mål uten målscorer` : ""}
                {!goals && s.matchesWithoutLineup > 0 ? `, ${s.matchesWithoutLineup} kamper uten oppstilling` : ""}
                {!goals && s.benchUnknown > 0 ? `, ${s.benchUnknown} på benken uten kjente bytter` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
