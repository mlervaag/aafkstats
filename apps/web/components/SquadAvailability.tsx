import Link from "next/link";
import type { AvailabilityState, SeasonAvailability, StarterComparison } from "@aafkstats/query";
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

/** «Bare 2024 har like mange eller flere» — eller ingenting når sammenligningen ikke sier noe. */
function comparisonSentence(comparison: StarterComparison | null): string | null {
  if (!comparison) return null;
  const base = `${comparison.of} sesonger med kjente lagoppstillinger fra ${comparison.firstSeason}`;
  if (comparison.atLeast.length === 0) return `Ingen av de ${base} har flere.`;
  if (comparison.atLeast.length === 1) return `Bare ${comparison.atLeast[0]} har like mange eller flere av de ${base}.`;
  if (comparison.atLeast.length <= 3) {
    const years = comparison.atLeast.join(", ").replace(/, (\d+)$/, " og $1");
    return `Bare ${years} har like mange eller flere av de ${base}.`;
  }
  return null;
}

/**
 * Troppen kamp for kamp: én rad per spiller, én rute per tellende kamp.
 *
 * Stripa viser det oppstillingene sier og ikke mer. Et tomt felt er «ikke i
 * troppen», aldri «skadet»: hvorfor spilleren manglet, må en kilde si. Se
 * `availability.ts` for reglene.
 */
export function SquadAvailability({ data, comparison }: { data: SeasonAvailability; comparison: StarterComparison | null }) {
  const { matches, players } = data;
  const months: { label: string; span: number }[] = [];
  for (const match of matches) {
    const label = MONTHS_SHORT[Number(match.date.slice(5, 7)) - 1]!;
    const last = months.at(-1);
    if (last?.label === label) last.span++;
    else months.push({ label, span: 1 });
  }
  const used = new Set(players.flatMap((player) => player.cells));
  const missing = data.countingMatches - matches.length;
  const compared = comparisonSentence(comparison);

  return (
    <section className="content-section" id="troppen">
      <h2 className="section-heading">
        <span className="section-heading-title">Troppen kamp for kamp</span>
        <span className="muted section-count">{matches.length} kamper · {players.length} spillere</span>
      </h2>
      <div className="prose">
        <p>
          {data.distinctStarters} ulike spillere startet, og {data.playersUsed} var på banen.
          {compared ? ` ${compared}` : null}
        </p>
        <p className="small muted">
          Et tomt felt betyr at spilleren ikke var i troppen. Oppstillingen sier ikke hvorfor: det kan være skade,
          sykdom, suspensjon eller uttak. «Ikke i klubben» bygger på kildeførte overganger og lån.
          {missing > 0 ? ` ${missing} ${missing === 1 ? "kamp" : "kamper"} uten kjent oppstilling er utelatt.` : null}
          {" "}Treningskamper er ikke med.
        </p>
      </div>
      <div className={styles.legend} aria-hidden="true">
        {LEGEND.filter((entry) => used.has(entry.state)).map((entry) => (
          <span key={entry.state}><i className={CLASS[entry.state]} />{entry.text}</span>
        ))}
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
                  return (
                    <td key={match.matchId} aria-hidden="true">
                      <span className={`${styles.cell} ${CLASS[cell]}`} title={`${dayMonth(match.date)} ${fixture}: ${LABEL[cell]}`} />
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
