import type { Metadata } from "next";
import { pageMetadata } from "@/lib/metadata";
import Link from "next/link";
import { getOrganizationSnapshots, getPersonRoles, getSourceTitles, mergeRoleSpells, type OrganizationSnapshotPerson, type PersonRole } from "@/lib/people";
import { ArchiveTabs } from "@/components/ArchiveTabs";
import { SectionIndex } from "@/components/SectionIndex";
import { SourceChips } from "@/components/SourceChips";
import { contributionIssueUrl } from "@/lib/contribution-links";
import styles from "./Organization.module.css";

export const metadata: Metadata = pageMetadata(
  "Organisasjon",
  "Kildeført oversikt over styrer, ledere, administrasjon og hedersroller i Aalesunds Fotballklubb.",
  "/organisasjon",
  "website",
);

/**
 * Er tittelen klubbens øverste verv?
 *
 * Ordet har skiftet: kildene fra 1914 og framover sier «Formann», klubbens egne
 * sider i dag sier «Styreleder», og bøkene bruker begge om hverandre — Asbjørn
 * Korsnes står som styreleder i 1979 og Peder Puck like ens. Lista het «Formenn»
 * og spurte etter det ene ordet, så de tre falt ut av klubbens egen lederrekke.
 */
function isChair(title: string): boolean {
  const value = title.toLowerCase();
  return value === "formann" || value === "styreleder";
}

const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

/**
 * Perioden i årstall.
 *
 * Lista er årstallsordnet og tidsspalta er åtte tegn bred, så «4. september
 * 2008 – 26. november 2012» hører hjemme på persondetaljsida, ikke her. Den
 * eksakte datoen ligger i `title` for den som holder musa i ro.
 */
function range(role: PersonRole): string {
  const from = role.from_date.slice(0, 4);
  const to = role.to_date?.slice(0, 4);
  return to && to !== from ? `${from}–${to}` : from;
}

function day(value: string): string {
  const [year, month, date] = value.split("-");
  return month && date ? `${Number(date)}. ${MONTHS[Number(month) - 1]} ${year}` : year!;
}

/** Den eksakte perioden, når kilden oppgir en dag og ikke bare et år. */
function exact(role: PersonRole): string | undefined {
  if (role.from_date.length === 4 && (role.to_date ?? "").length <= 4) return undefined;
  // Stiftelsesdagen er én dag, ikke en periode: «25. juni 1914», ikke
  // «25. juni 1914 – 25. juni 1914».
  if (!role.to_date || role.to_date === role.from_date) return day(role.from_date);
  return `${day(role.from_date)} – ${day(role.to_date)}`;
}

/**
 * En liste med verv.
 *
 * `showTitle` er av i seksjoner der tittelen alt står i overskriften: under
 * «Formenn» sto «Formann · Hovedstyret» på hver eneste rad, 41 ganger, uten å
 * skille en rad fra en annen.
 */
function RoleList({ roles, sourceTitles, showTitle = true }: {
  roles: PersonRole[];
  sourceTitles: Map<string, string>;
  showTitle?: boolean;
}) {
  return (
    <ol className={styles.roleList}>
      {roles.map((role) => (
        <li key={`${role.person_id}-${role.role_id}`}>
          <time title={exact(role)}>{range(role)}</time>
          <div>
            <h3><Link href={`/personer/${role.person_id}`}>{role.name}</Link></h3>
            {showTitle || role.body ? (
              <p>{[showTitle ? role.title : null, role.organization_name, role.body].filter(Boolean).join(" · ")}</p>
            ) : null}
            <SourceChips refs={role.sources} titles={sourceTitles} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function SnapshotList({ snapshots, sourceTitles }: {
  snapshots: OrganizationSnapshotPerson[];
  sourceTitles: Map<string, string>;
}) {
  const groups = new Map<string, OrganizationSnapshotPerson[]>();
  for (const entry of snapshots) {
    const key = `${entry.snapshot_date}|${entry.organization_name}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  // Samlet per tiår. Over sytti lister etter hverandre fylte 65 skjermer på en
  // telefon, og det meste av siden var da mellom formennene og stifterne.
  const decades = new Map<number, [string, OrganizationSnapshotPerson[]][]>();
  for (const group of groups) {
    const decade = Math.floor(Number(group[1][0]!.snapshot_date.slice(0, 4)) / 10) * 10;
    decades.set(decade, [...(decades.get(decade) ?? []), group]);
  }
  return (
    <div className={styles.snapshotDecades}>
      {[...decades].sort(([a], [b]) => b - a).map(([decade, inDecade]) => (
        <details className={styles.roleDisclosure} key={decade}>
          <summary>{decade}-tallet · {inDecade.length} {inDecade.length === 1 ? "liste" : "lister"}</summary>
          <SnapshotCards groups={inDecade} sourceTitles={sourceTitles} />
        </details>
      ))}
    </div>
  );
}

function SnapshotCards({ groups, sourceTitles }: {
  groups: [string, OrganizationSnapshotPerson[]][];
  sourceTitles: Map<string, string>;
}) {
  return (
    <div className={styles.snapshotGrid}>
      {groups.map(([key, entries]) => {
        const first = entries[0]!;
        return (
          <section className={styles.snapshotCard} key={key}>
            <p className="eyebrow">{day(first.snapshot_date)}</p>
            <h3>{first.organization_name}</h3>
            <ol className={styles.snapshotPeople}>
              {entries.map((entry) => (
                <li key={`${entry.person_id}-${entry.observed_title}`}>
                  <Link href={`/personer/${entry.person_id}`}>{entry.name}</Link>
                  <span>{[entry.observed_title, entry.body].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ol>
            <SourceChips refs={first.sources} titles={sourceTitles} />
          </section>
        );
      })}
    </div>
  );
}

export default function OrganizationPage() {
  const registered = getPersonRoles();
  const snapshots = getOrganizationSnapshots();
  // Sammenslåingen gjelder visningen. Kildedekninga teller fortsatt registrerte
  // roller, ikke rader på skjermen — det er arkivets størrelse, ikke sidas.
  const roles = mergeRoleSpells(registered);
  const sourceTitles = getSourceTitles();
  const chairs = roles.filter((role) => role.category === "board" && isChair(role.title));
  const board = roles.filter((role) => role.category === "board" && !isChair(role.title));
  const administration = roles.filter((role) => ["administration", "project"].includes(role.category));
  const sporting = roles.filter((role) => ["coach", "sporting_staff"].includes(role.category));
  const honorary = roles.filter((role) => role.category === "honorary");
  const founders = roles.filter((role) => role.category === "founder");
  const firstYear = chairs[0]?.from_date.slice(0, 4) ?? "–";
  const lastYear = chairs.at(-1)?.to_date?.slice(0, 4) ?? chairs.at(-1)?.from_date.slice(0, 4) ?? "–";
  const snapshotMoments = new Set(snapshots.map((entry) => `${entry.snapshot_date}|${entry.organization_name}`)).size;

  return (
    <article>
      <header className={`page-header ${styles.header}`}>
        <div>
          <p className="eyebrow">Klubben</p>
          <h1>Organisasjon</h1>
          <p className={styles.lead}>
            Formenn, styrer, trenere og hederstegn gjennom klubbens historie. Titlene står slik
            kilden skrev dem.
          </p>
        </div>
        <div className={styles.coverage}>
          <span>Kildedekning</span>
          <strong>{firstYear}–{lastYear}</strong>
          <p>{registered.length} kildeførte roller · {new Set(registered.map((role) => role.person_id)).size} personer</p>
        </div>
      </header>

      <ArchiveTabs current="/organisasjon" />

      <SectionIndex
        label="Seksjoner på organisasjonssida"
        sections={[
          { id: "ledere", label: "Øverste ledere", count: chairs.length },
          { id: "styreverv", label: "Øvrige styreverv", count: board.length },
          { id: "organisasjonsbilder", label: "Hvem satt når", count: snapshotMoments },
          { id: "drift", label: "Drift og utvikling", count: administration.length },
          { id: "sportslig", label: "Sportslig apparat", count: sporting.length },
          { id: "stifterne", label: "Stifterne", count: founders.length },
          { id: "heder", label: "Heder", count: honorary.length },
        ]}
      />

      <section className={styles.introGrid} id="ledere">
        <div>
          
          <h2>Klubbens øverste ledere</h2>
          <p>Formenn og styreledere, år for år, fra jubileumsskrifter og klubbens egne historiske oversikter.</p>
        </div>
        <div className={styles.legend}>
          <span><i className={styles.confirmed} /> Kildeført periode</span>
          <span><i className={styles.gap} /> Ikke ferdig kartlagt</span>
        </div>
      </section>

      <section className={styles.timelineSection}>
        <RoleList roles={chairs} sourceTitles={sourceTitles} showTitle={false} />
      </section>

      {board.length > 0 ? (
        <section className={styles.sportSection} id="styreverv">
          
          <h2>Øvrige styreverv</h2>
          <p className={styles.sectionLead}>Nestformenn, styremedlemmer, sekretærer, kasserere og varamedlemmer som er navngitt i kildene.</p>
          <details className={styles.roleDisclosure}>
            <summary>Vis {board.length} kildeførte styreverv</summary>
            <RoleList roles={board} sourceTitles={sourceTitles} />
          </details>
        </section>
      ) : null}

      {snapshots.length > 0 ? (
        <section className={styles.sportSection} id="organisasjonsbilder">
          
          <h2>Hvem satt når?</h2>
          <p className={styles.sectionLead}>Lister fra kildene over hvem som hadde et verv på én bestemt dato. De sier ikke når vervet begynte eller sluttet.</p>
          <SnapshotList snapshots={snapshots} sourceTitles={sourceTitles} />
        </section>
      ) : null}

      <div className={styles.columns}>
        <section id="drift">
          
          <h2>Drift, anlegg og utvikling</h2>
          <p className={styles.sectionLead}>Administrasjon, økonomi, arrangement, arkivarbeid og tidsavgrensede prosjekter.</p>
          {administration.length > 0 ? <details className={styles.roleDisclosure}><summary>Vis {administration.length} kildeførte verv</summary><RoleList roles={administration} sourceTitles={sourceTitles} /></details> : <p className="muted">Ingen roller registrert ennå.</p>}
        </section>
        <section id="sportslig">
          
          <h2>Trenere og sportslig apparat</h2>
          <p className={styles.sectionLead}>Trenere, oppmenn, sportslig ledelse, utviklingsroller og støtteapparat.</p>
          {sporting.length > 0 ? <details className={styles.roleDisclosure}><summary>Vis {sporting.length} kildeførte verv</summary><RoleList roles={sporting} sourceTitles={sourceTitles} /></details> : <p className="muted">Ingen roller registrert ennå.</p>}
        </section>
      </div>

      <div className={styles.columns}>
        {founders.length > 0 ? (
          <section id="stifterne">
            <p className="eyebrow">25. juni 1914</p>
            <h2>Stifterne</h2>
            <p className={styles.sectionLead}>Personene som undertegnet protokollen ved klubbens konstituerende generalforsamling.</p>
            <RoleList roles={founders} sourceTitles={sourceTitles} />
          </section>
        ) : <section />}
        <section id="heder">
          
          <h2>Heder og utmerkelser</h2>
          <p className={styles.sectionLead}>Æresmedlemskap, merker, statuetter og andre dokumenterte utmerkelser.</p>
          {honorary.length > 0 ? <details className={styles.roleDisclosure}><summary>Vis {honorary.length} utmerkelser</summary><RoleList roles={honorary} sourceTitles={sourceTitles} /></details> : <p className="muted">Ingen roller registrert ennå.</p>}
        </section>
      </div>

      <aside className={styles.pilotNote}>
        <div><h2>Om kildene</h2></div>
        <p>
          Oversikten kombinerer jubileumsskrifter med AaFKs egne historiske sider.
          Roller og årstall lagres som fakta med kilde, mens den opprinnelige brødteksten
          blir hos utgiveren. Uenige perioder beholdes som kildeavvik.
        </p>
        <a className="button-link" href={contributionIssueUrl("datafeil", "Organisasjon", { sted: "Organisasjon — /organisasjon" })}>
          Meld feil eller manglende verv
        </a>
      </aside>
    </article>
  );
}
