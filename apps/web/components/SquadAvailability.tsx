import Link from "next/link";
import type { AbsenceReason, AvailabilityState, RotationComparison, SeasonAvailability } from "@aafkstats/query";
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

const REASON_CLASS: Record<AbsenceReason, string> = {
  injury: styles.injury!,
  illness: styles.illness!,
  suspension: styles.suspension!,
  international: styles.otherReason!,
  other: styles.otherReason!,
};

const REASON_LEGEND: { reason: AbsenceReason; text: string }[] = [
  { reason: "injury", text: "Skadet" },
  { reason: "illness", text: "Syk" },
  { reason: "suspension", text: "Karantene" },
  { reason: "international", text: "Landslag" },
  { reason: "other", text: "Andre grunner" },
];

/** «12 kamper med skade, 3 med karantene og 1 med sykdom». */
function missedSentence(missed: Record<AbsenceReason, number>): string | null {
  const parts = ([
    ["injury", "skade"], ["illness", "sykdom"], ["suspension", "karantene"], ["international", "landslag"], ["other", "andre grunner"],
  ] as const).filter(([reason]) => missed[reason] > 0).map(([reason, word], index) => {
    const n = missed[reason];
    return index === 0 ? `${n} ${n === 1 ? "kamp" : "kamper"} borte med ${word}` : `${n} med ${word}`;
  });
  if (parts.length === 0) return null;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} og ${parts.at(-1)}`;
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

/** «Nr. 6 av 42 sesonger … Høyere: 2020 (4,0), 1993 (3,5).» */
function rotationSentence(comparison: RotationComparison | null): string | null {
  if (!comparison) return null;
  const base = `${comparison.of} sesonger med kjente lagoppstillinger fra ${comparison.firstSeason}`;
  if (comparison.higher.length === 0) return `Ingen av de ${base} har et høyere tall.`;
  const listed = comparison.higher.slice(0, 5).map((entry) => `${entry.season} (${decimal(entry.value)})`).join(", ");
  if (comparison.higher.length > 5) return `Tallet er nr. ${comparison.higher.length + 1} av de ${base}.`;
  return `Tallet er nr. ${comparison.higher.length + 1} av de ${base}. Høyere: ${listed}.`;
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
  const usedReasons = new Set(players.flatMap((player) => player.reasons));
  const anyInjuredIn = players.some((player) => player.injuredIn.length > 0);
  const missed = missedSentence(data.missedBy);
  const missing = data.countingMatches - matches.length;
  const compared = rotationSentence(comparison);

  return (
    <section className="content-section" id="troppen">
      <h2 className="section-heading">
        <span className="section-heading-title">Troppen kamp for kamp</span>
        <span className="muted section-count">{matches.length} kamper · {players.length} spillere</span>
      </h2>
      <div className="prose">
        <p>
          {data.distinctStarters} ulike spillere startet, og {data.playersUsed} var på banen.
          {data.rotation > 0 ? (
            <>
              {" "}I snitt sto {decimal(data.rotation)} av de elleve mest brukte utenfor startelleveren i seriekampene,
              regnet bare i kamper der de var i klubben.{compared ? ` ${compared}` : null}
            </>
          ) : null}
        </p>
        {missed || data.injuriesInMatch > 0 ? (
          <p>
            {missed ? `Kildene forklarer ${missed}.` : null}
            {data.injuriesInMatch > 0
              ? ` ${data.injuriesInMatch} ${data.injuriesInMatch === 1 ? "spiller ble" : "spillere ble"} skadet i kamp, ifølge kildene.`
              : null}
          </p>
        ) : null}
        <p className="small muted">
          Et tomt felt betyr at spilleren ikke var i troppen. Oppstillingen sier ikke hvorfor: det kan være skade,
          sykdom, karantene eller uttak. Årsaken vises bare der klubben eller pressen har oppgitt den, og
          kilden står på spillerens side. «Ikke i klubben» bygger på kildeførte overganger og lån.
          {missing > 0 ? ` ${missing} ${missing === 1 ? "kamp" : "kamper"} uten kjent oppstilling er utelatt.` : null}
          {" "}Treningskamper er ikke med.
        </p>
      </div>
      <div className={styles.legend} aria-hidden="true">
        {LEGEND.filter((entry) => used.has(entry.state)).map((entry) => (
          <span key={entry.state}><i className={CLASS[entry.state]} />{entry.text}</span>
        ))}
        {REASON_LEGEND.filter((entry) => usedReasons.has(entry.reason)).map((entry) => (
          <span key={entry.reason}><i className={REASON_CLASS[entry.reason]} />{entry.text}</span>
        ))}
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
                  const className = [styles.cell, reason ? REASON_CLASS[reason] : CLASS[cell], hurt ? styles.hurt : ""].join(" ");
                  return (
                    <td key={match.matchId} aria-hidden="true">
                      <span className={className} title={`${dayMonth(match.date)} ${fixture}: ${label}${hurt ? ", skadet i kampen" : ""}`} />
                    </td>
                  );
                })}
                <td className={styles.count}>{player.played}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
