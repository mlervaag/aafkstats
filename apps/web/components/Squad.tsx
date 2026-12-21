import Link from "next/link";
import type { ReactNode } from "react";
import type { CoachSpell, SeasonTransfer, SquadPlayer } from "@/lib/archive";
import { formatDayMonth } from "@/lib/date";
import { withDeclared, type DeclaredSquad } from "@/lib/declared-squads";
import { SourceChips, shortTitle } from "./SourceChips";
import { SquadViews } from "./SquadViews";

/**
 * Trenerne som hadde laget i løpet av sesongen.
 *
 * Trenerdataene har ligget i `lineups.coach` på 498 kamper uten å bli vist noe
 * sted. Perioden er utledet av kampene, ikke av ansettelsesdatoer vi ikke har,
 * så et trenerbytte midt i sesongen kommer fram av seg selv: 2023 har tre.
 */
/** Navnet lenker til personsiden, der trenerkarrieren står. Før var det en blindvei. */
function CoachName({ name, personId }: { name: string; personId: string | null }) {
  return personId ? <a href={`/personer/${personId}`}><strong>{name}</strong></a> : <strong>{name}</strong>;
}

export function SeasonCoaches({
  coaches,
  declared,
  season,
}: {
  coaches: CoachSpell[];
  declared: { name: string; personId: string | null; fromSeason: number; toSeason: number | null }[];
  season: number;
}) {
  // Faller tilbake på det kilden oppgir når kampene ikke rekker. Den er grovere
  // — bare årstall, og uten vikarene — så den brukes bare når det ikke finnes
  // noe utledet for året.
  if (coaches.length === 0 && declared.length > 0) {
    return (
      <p className="season-coach small muted">
        {declared.length === 1 ? "Trener" : "Trenere"}:{" "}
        {declared.map((spell, index) => (
          <span key={spell.name}>
            {index > 0 && ", "}
            <CoachName name={spell.name} personId={spell.personId} />
          </span>
        ))}{" "}
        <span className="coach-declared">oppgitt, ikke utledet av kampene</span>
      </p>
    );
  }
  if (coaches.length === 0) return null;

  const inSeason = (spell: CoachSpell) => {
    // Bare kampene i denne sesongen teller i teksten. En periode som strekker
    // seg over tre år ville ellers stått med 92 kamper på et enkelt år.
    const startsHere = spell.fromSeason === season;
    const endsHere = spell.toSeason === season;
    if (startsHere && endsHere) return `${spell.matches} ${spell.matches === 1 ? "kamp" : "kamper"}`;
    if (startsHere) return `fra ${formatDayMonth(spell.fromDate)}`;
    if (endsHere) return `til ${formatDayMonth(spell.toDate)}`;
    return "hele sesongen";
  };

  return (
    <p className="season-coach small muted">
      {coaches.length === 1 ? "Trener" : "Trenere"}:{" "}
      {coaches.map((spell, index) => (
        <span key={`${spell.name}-${spell.fromDate}`}>
          {index > 0 && ", "}
          <CoachName name={spell.name} personId={spell.personId} />
          {coaches.length > 1 && <> ({inSeason(spell)})</>}
        </span>
      ))}
    </p>
  );
}

/**
 * Stallen for sesongen.
 *
 * Sortert på antall kamper, ikke alfabetisk: den som spilte mest er den som
 * bar sesongen, og det er den opplysningen lista finnes for.
 *
 * «Ny» betyr at spilleren ikke var med sesongen før. Det er ikke det samme som
 * hentet — en som var skadet hele fjoråret ser like ny ut — og merkelappen sier
 * derfor det den vet, ikke det den kunne gjettet.
 */
export function SquadList({ players: fromLineups, transfers, season, lineupMatches, playedMatches, declared = [], titles, matches }: {
  players: SquadPlayer[];
  transfers: SeasonTransfer[];
  season: number;
  /** Spilte kamper i sesongen med lagoppstilling, og alle spilte kamper. */
  lineupMatches?: number;
  playedMatches?: number;
  /** Stallister fra samtidige kilder (aafk.no, Footballsquads, NFF). Flettes inn i tabellen. */
  declared?: DeclaredSquad[];
  titles?: Map<string, string>;
  /** Kamp for kamp-matrisen, når sesongen har nok oppstillinger. Vises som en andre visning. */
  matches?: ReactNode;
}) {
  const players = withDeclared(fromLineups, declared);
  // Mange sesonger mangler lagoppstillinger helt, men overgangene kan likevel være
  // kildeført: medlemsbladene dokumenterer overganger fra 1950. En sesong uten stall skal derfor fortsatt
  // vise bevegelsene, uten en tom tabell over dem.
  if (players.length === 0) {
    return transfers.length > 0
      ? (
        <section className="content-section">
          <h2 className="section-heading">
            <span className="section-heading-title">Inn og ut</span>
            <span className="muted section-count">{movementCount(transfers)}</span>
          </h2>
          <SquadMovements transfers={transfers} season={season} />
          <p className="small muted prose">
            Arkivet har ingen lagoppstillinger for {season}, så stallen er ikke
            kjent. Overgangene over er kildeført hver for seg, og er ikke en
            fullstendig liste over hvem som kom og gikk.
          </p>
        </section>
      )
      : null;
  }
  const newcomers = players.filter((player) => player.isNew).length;
  const withRegister = players.filter((player) => player.number !== null || player.position !== null).length;
  const listedOnly = players.filter((player) => player.listedOnly).length;
  const declaredSources = declared.flatMap((squad) => squad.sources);
  const declaredNotes = [...new Set(declared.flatMap((squad) => squad.note ? [squad.note] : []))];

  const numbers = (
    <>
      <div className="table-scroll">
        <table className="squad-table">
          <thead>
            <tr>
              <th scope="col" className="num col-number">#</th>
              <th scope="col">Spiller</th>
              <th scope="col" className="col-position">Posisjon</th>
              {/* Kamper spilt, ikke kamptropper. Kolonnen het «I kamptropp» og talte
                  benken med, mens spillersiden en lenke unna viser kamper
                  spilt. Nå er det samme tall begge steder. */}
              <th scope="col" className="num">Spilte</th>
              <th scope="col" className="num">Fra start</th>
              <th scope="col" className="num">Mål</th>
            </tr>
          </thead>
          <tbody>
            {players.map((player) => (
              <tr key={player.personKey}>
                {/* Draktnummer og posisjon kommer fra personregisteret, som
                    dekker en del av stallen. Tom celle er riktig svar for dem
                    som ikke står der. */}
                <td className="num col-number muted">{player.number ?? ""}</td>
                <th scope="row">
                  {player.url ? <Link href={player.url}>{player.name}</Link> : player.name}
                  {/* «Ny» sier bare at spilleren ikke var med i fjor. Finnes det
                      en kildeført overgang, vet arkivet mer enn det, og da skal
                      det stå. Uten overgang står merkelappen som før. */}
                  {player.listedOnly && <span className="squad-new"> på stallista</span>}
                  {player.isNew && (
                    player.arrivedFrom
                      ? <span className="squad-new"> hentet fra {player.arrivedFrom}</span>
                      : <span className="squad-new"> ny</span>
                  )}
                  {/* På telefon er posisjonskolonnen skjult, og posisjonen står
                      her i stedet. Bare én av de to vises om gangen. */}
                  {player.position && <span className="squad-position-inline">{player.position}</span>}
                  {player.note && <span className="squad-note">{player.note}</span>}
                </th>
                <td className="muted small col-position">{player.position ?? ""}</td>
                {/* Står spilleren bare på stallista, har oppstillingene ingenting
                    å telle. Streken sier at tallet mangler, ikke at det er null:
                    innbytterne fra 1999 til 2008 er for det meste ukjente. */}
                <td className="num">{player.listedOnly ? "–" : player.played}</td>
                <td className="num">{player.listedOnly ? "–" : player.starts}</td>
                {/* Null mål er en opplysning for en spiss og ingen for en
                    keeper. Streken sier «ingen», tallet sier «så mange». */}
                <td className="num">{player.goals > 0 ? player.goals : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="small muted prose">
        Tallene er talt opp fra lagoppstillingene arkivet har for {season}
        {lineupMatches !== undefined && playedMatches !== undefined && playedMatches > 0 && (
          <>, som dekker {lineupMatches === playedMatches ? `alle ${playedMatches}` : `${lineupMatches} av ${playedMatches}`} kampene</>
        )}. «Spilte» er kamper der spilleren startet eller kom inn, talt som på
        spillersidene. En innbytter teller når byttet eller en annen hendelse er
        registrert; fra 1999 til 2008 mangler de fleste byttene. «Ny» betyr at spilleren ikke var i troppen året
        før, ikke nødvendigvis at spilleren ble hentet.
        {withRegister > 0 && (
          <> Draktnummer eller posisjon er kjent for {withRegister} av dem.</>
        )}
        {transfers.length > 0 && (
          <> Der en kilde dokumenterer overgangen, står klubben i stedet for «ny».</>
        )}
      </p>
    </>
  );


  return (
    <section className="content-section">
      <h2 className="section-heading">
        <span className="section-heading-title">Stallen</span>
        <span className="muted section-count">
          {players.length} spillere
          {newcomers > 0 && `, ${newcomers} nye`}
        </span>
      </h2>

      {matches ? <SquadViews numbers={numbers} matches={matches} /> : numbers}

      <SquadMovements transfers={transfers} season={season} />
      {declared.length > 0 && (
        <div className="squad-declared small muted prose">
          <p>
            Draktnummer og posisjon for {season} er hentet fra{" "}
            {declared.length === 1 ? "stallista" : "stallistene"} til {joinTitles(declared, titles)}.
            {listedOnly > 0 && (
              <> {listedOnly === 1 ? "Spilleren" : `De ${listedOnly}`} merket «på stallista» står der, men ikke i noen lagoppstilling arkivet har for sesongen.</>
            )}
            {declaredNotes.length > 0 && <> {declaredNotes.join(" ")}</>}
          </p>
          <SourceChips refs={declaredSources} titles={titles ?? new Map()} />
        </div>
      )}
    </section>
  );
}

/** «Footballsquads» eller «aafk.no og Footballsquads»: kilden, ikke listas tittel. */
function joinTitles(declared: DeclaredSquad[], titles: Map<string, string> | undefined): string {
  const name = (squad: DeclaredSquad) => {
    const fromTitle = squad.title?.match(/ifølge (.+)$/)?.[1];
    if (fromTitle) return fromTitle;
    const sourceId = squad.sources[0]?.sourceId;
    return sourceId ? shortTitle(titles?.get(sourceId) ?? sourceId) : "kilden";
  };
  const names = [...new Set(declared.map(name))];
  return names.length <= 1 ? names[0] ?? "kilden" : `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
}

/** Merkelappene for overgangstypene. `transfer` er standard og trenger ingen. */
const TRANSFER_KIND_LABELS: Record<string, string> = {
  loan: "lån",
  loan_return: "tilbake fra lån",
  free: "kontraktløs",
  academy: "egen ungdom",
  released: "kontrakt utløpt",
  retired: "la opp",
};

/** «3 inn, 2 ut» — det leseren vil vite før seksjonen åpnes. */
function movementCount(transfers: SeasonTransfer[]): string {
  const inbound = transfers.filter((entry) => entry.direction === "in").length;
  const outbound = transfers.length - inbound;
  return [inbound > 0 ? `${inbound} inn` : null, outbound > 0 ? `${outbound} ut` : null]
    .filter(Boolean)
    .join(", ");
}

/**
 * Spillere inn og ut i løpet av sesongen.
 *
 * Står under stallen fordi det er samme spørsmål sett fra en annen kant: hvem
 * laget besto av, og hvordan det ble slik. Lista er kildeført én overgang om
 * gangen og er sjelden fullstendig — et tomt felt betyr manglende kilde, ikke
 * en sesong uten bevegelser. Derfor er det ingen totalsum her som kan leses som
 * «så mange kom og gikk det året».
 */
export function SquadMovements({ transfers, season }: { transfers: SeasonTransfer[]; season: number }) {
  if (transfers.length === 0) return null;
  const inbound = transfers.filter((entry) => entry.direction === "in");
  const outbound = transfers.filter((entry) => entry.direction === "out");

  return (
    <div className="squad-movements">
      <Movements title={`Inn i ${season}`} entries={inbound} empty="Ingen overganger inn er kildeført for sesongen." />
      <Movements title={`Ut av ${season}`} entries={outbound} empty="Ingen overganger ut er kildeført for sesongen." />
    </div>
  );
}

function Movements({ title, entries, empty }: { title: string; entries: SeasonTransfer[]; empty: string }) {
  return (
    <div>
      <h3 className="subsection-heading">{title}</h3>
      {entries.length === 0 ? (
        <p className="small muted">{empty}</p>
      ) : (
        <ul className="movement-list">
          {entries.map((entry) => (
            <li key={`${entry.personId}-${entry.kind}-${entry.date}-${entry.club ?? ""}`}>
              <Link href={`/personer/${entry.personId}`}>{entry.name}</Link>
              {/* Klubben lenkes bare når den finnes i arkivet. Klubbkatalogen er
                  motstandere, og de fleste overganger går til en klubb AaFK
                  aldri har møtt — da står kildens skrivemåte som ren tekst. */}
              {entry.club && (
                <span className="muted">
                  {" · "}
                  {entry.clubId
                    ? <Link href={`/motstander/${entry.clubId}`}>{entry.club}</Link>
                    : entry.club}
                </span>
              )}
              {entry.kind !== "transfer" && TRANSFER_KIND_LABELS[entry.kind] && (
                <span className="squad-new"> {TRANSFER_KIND_LABELS[entry.kind]}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
