import Link from "next/link";
import type { AbsenceReason, AvailabilityMove, AvailabilityState, RotationComparison, SeasonAvailability } from "@aafkstats/query";
import styles from "./SquadAvailability.module.css";

const MONTHS_SHORT = ["jan.", "feb.", "mars", "april", "mai", "juni", "juli", "aug.", "sep.", "okt.", "nov.", "des."];

const LABEL: Record<AvailabilityState, string> = {
  start: "startet",
  sub: "kom inn",
  bench: "på benken, ikke brukt",
  squad: "på benken (bytter ikke registrert)",
  out: "ikke i troppen",
  away: "ikke i klubben",
};

const CLASS: Record<AvailabilityState, string> = {
  start: styles.start!,
  sub: styles.sub!,
  bench: styles.bench!,
  squad: styles.squad!,
  out: styles.out!,
  away: styles.away!,
};

const REASON_LABEL: Record<AbsenceReason, string> = {
  injury: "skadet",
  illness: "syk",
  suspension: "karantene",
  international: "landslag",
  other: "borte av andre grunner",
};

const LOAN_KINDS = new Set(["loan", "loan_return"]);

/** «Kom fra Molde 1. aug.» / «Lånt ut til Hødd 2. sep.» */
function moveLabel(move: AvailabilityMove): string {
  const club = move.club ? (move.direction === "in" ? ` fra ${move.club}` : ` til ${move.club}`) : "";
  const when = ` ${dayMonth(move.date)}`;
  if (move.kind === "loan") return move.direction === "in" ? `lånt inn${club}${when}` : `lånt ut${club}${when}`;
  if (move.kind === "loan_return") return move.direction === "in" ? `tilbake fra lån${club}${when}` : `lånet over, tilbake${club}${when}`;
  if (move.kind === "retired") return `la opp${when}`;
  return move.direction === "in" ? `kom${club}${when}` : `gikk${club}${when}`;
}

const LEGEND: { state: AvailabilityState; text: string }[] = [
  { state: "start", text: "Startet" },
  { state: "sub", text: "Kom inn" },
  { state: "bench", text: "Benken" },
  { state: "squad", text: "Benken, bytter ikke registrert" },
  { state: "out", text: "Ikke i troppen" },
  { state: "away", text: "Ikke i klubben" },
];

function dayMonth(iso: string): string {
  const [, month, day] = iso.split("-").map(Number);
  return `${day}. ${MONTHS_SHORT[(month ?? 1) - 1]}`;
}

const decimal = (value: number) => value.toFixed(1).replace(".", ",");

/** «Bare 2020 var høyere» / «nr. 6 av 42 sesonger». */
function rotationSentence(comparison: RotationComparison | null): string | null {
  if (!comparison) return null;
  const { higher, of, firstSeason } = comparison;
  if (higher.length === 0) return `Det er det høyeste av ${of} sesonger med kjente lagoppstillinger fra ${firstSeason}.`;
  if (higher.length === 1) return `Bare ${higher[0]!.season} var høyere av ${of} sesonger med kjente lagoppstillinger fra ${firstSeason}.`;
  return `Det er nr. ${higher.length + 1} av ${of} sesonger med kjente lagoppstillinger fra ${firstSeason}.`;
}

/**
 * Troppen kamp for kamp: én rad per spiller, én rute per tellende kamp.
 *
 * Stripa viser det oppstillingene sier og ikke mer. Et tomt felt er «ikke i
 * troppen», aldri «skadet»: hvorfor spilleren manglet, må en kilde si. Se
 * `availability.ts` for reglene.
 */
export function SquadAvailability({ data, comparison }: { data: SeasonAvailability; comparison: RotationComparison | null }) {
  const { matches, players } = data;
  const months: { label: string; span: number }[] = [];
  for (const match of matches) {
    const label = MONTHS_SHORT[Number(match.date.slice(5, 7)) - 1]!;
    const last = months.at(-1);
    if (last?.label === label) last.span++;
    else months.push({ label, span: 1 });
  }
  const used = new Set(players.flatMap((player) => player.cells));
  const anyReason = players.some((player) => player.reasons.some((reason) => reason !== null));
  const anyInjuredIn = players.some((player) => player.injuredIn.length > 0);
  const allMoves = players.flatMap((player) => player.moves);
  const anyTransfer = allMoves.some((move) => !LOAN_KINDS.has(move.kind));
  const anyLoan = allMoves.some((move) => LOAN_KINDS.has(move.kind));
  const missing = data.countingMatches - matches.length;
  const compared = rotationSentence(comparison);

  // Vises som den andre visningen av stallen (SquadViews). Årsakene er fotnote: oppstillingene sier hvem
  // som spilte, ikke hvorfor andre manglet, og kildene er få og ujevne. De får
  // én dempet farge og forklares bare i hjelpeteksten.
  return (
    <div id="troppen">
      <div>
        <p className="prose">
          {matches.length} kamper med kjent oppstilling. {data.distinctStarters} ulike spillere startet, og {data.playersUsed} var på banen.
          {data.rotation > 0 ? (
            <>
              {" "}I snitt sto {decimal(data.rotation)} av de elleve mest brukte utenfor startelleveren i seriekampene,
              regnet bare i kamper der de var i klubben.{compared ? ` ${compared}` : null} Tallet skiller ikke
              rotasjon fra fravær.
            </>
          ) : null}
        </p>
        <div className={styles.legend} aria-hidden="true">
          {LEGEND.filter((entry) => used.has(entry.state)).map((entry) => (
            <span key={entry.state}><i className={CLASS[entry.state]} />{entry.text}</span>
          ))}
          {anyTransfer ? <span><i className={styles.moveKey} />Overgang</span> : null}
          {anyLoan ? <span><i className={`${styles.moveKey} ${styles.loanKey}`} />Lån</span> : null}
          {anyReason ? <span><i className={styles.reason} />Borte, årsak oppgitt</span> : null}
          {anyInjuredIn ? <span><i className={`${styles.start} ${styles.hurt}`} />Skadet i kampen</span> : null}
        </div>
        <div className={styles.scroll}>
          <table className={styles.grid}>
            <caption className="sr-only">
              Hver spiller i {data.season}: startet, kom inn, satt på benken eller var ikke i troppen, kamp for kamp.
              Tallet til høyre er kamper spilt.
            </caption>
            <thead>
              <tr>
                <th scope="col" className={styles.nameHead}><span className="sr-only">Spiller</span></th>
                {months.map((month, index) => (
                  <th key={`${month.label}-${index}`} scope="colgroup" colSpan={month.span} className={styles.month}>
                    {month.label}
                  </th>
                ))}
                <th scope="col" className={styles.countHead}>Spilte</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player) => (
                <tr key={player.personId ?? player.personKey}>
                  <th scope="row" className={styles.name}>
                    {player.pageId ? <Link href={`/personer/${player.pageId}`}>{player.name}</Link> : player.name}
                  </th>
                  {player.cells.map((cell, index) => {
                    const match = matches[index]!;
                    const fixture = match.isHome ? `AaFK–${match.opponent}` : `${match.opponent}–AaFK`;
                    const reason = player.reasons[index] ?? null;
                    const hurt = player.injuredIn.includes(index);
                    const label = reason ? REASON_LABEL[reason] : LABEL[cell];
                    const className = [styles.cell, reason ? styles.reason : CLASS[cell], hurt ? styles.hurt : ""].join(" ");
                    const moved = player.moves.filter((move) => move.index === index);
                    const moveClass = moved.length === 0 ? undefined
                      : moved.every((move) => LOAN_KINDS.has(move.kind)) ? `${styles.move} ${styles.loan}` : styles.move;
                    const before = moved.map((move) => moveLabel(move)).join(", ");
                    return (
                      <td key={match.matchId} aria-hidden="true" className={moveClass}>
                        <span
                          className={className}
                          title={`${before ? `${before[0]!.toUpperCase()}${before.slice(1)}. ` : ""}${dayMonth(match.date)} ${fixture}: ${label}${hurt ? ", skadet i kampen" : ""}`}
                        />
                      </td>
                    );
                  })}
                  <td className={styles.count}>{player.played}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Et tomt felt betyr bare at spilleren ikke var i troppen. Årsaken vises der klubben eller pressen har
          oppgitt den, og står på spillerens side. De fleste hull har ingen kjent årsak, og kildene kan ta feil.
          «Ikke i klubben» bygger på kildeførte overganger og lån.
          {missing > 0 ? ` ${missing} ${missing === 1 ? "kamp" : "kamper"} uten kjent oppstilling er utelatt.` : null}
        </p>
      </div>
    </div>
  );
}
