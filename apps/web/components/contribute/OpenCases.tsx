import { Drawer } from "@/components/contribute/Drawer";
import type { VerificationCaseView } from "@/lib/verifications";
import styles from "./Contribute.module.css";

const DECIDED = new Set<VerificationCaseView["status"]>(["resolved", "rejected", "superseded"]);

function conclusion(item: VerificationCaseView): string {
  if (item.status === "superseded") return "Erstattet av en ny sak";
  if (item.resolution?.answer === "yes") return "Ja";
  if (item.resolution?.answer === "no") return "Nei";
  return "Kan ikke avgjøres";
}

const saker = (count: number) => `${count} ${count === 1 ? "sak" : "saker"}`;

function Cases({ cases }: { cases: VerificationCaseView[] }) {
  return (
    <ul className={styles.compact}>
      {cases.map((item) => (
        <li key={item.id}><a href={item.href}>{item.question}</a><span>ca. {item.estimatedMinutes} minutter</span></li>
      ))}
    </ul>
  );
}

/**
 * Sakene som krever at noen leser en kilde. Hver sak har egen side med kilden og
 * skjemaet. Lista skjuler ikke saker andre holder på med: saksiden sier fra og
 * finner en ny.
 */
export function OpenCases({ cases }: { cases: VerificationCaseView[] }) {
  const open = cases.filter((item) => item.status === "open");
  const groups = [
    { title: "Finn ut hva avisa sier", cases: open.filter((item) => item.researchTask) },
    { title: "Se om avissiden viser riktig kamp", cases: open.filter((item) => item.newspaper && !item.researchTask) },
    { title: "Avgjør hvilken kilde som har rett", cases: open.filter((item) => !item.newspaper && !item.researchTask) },
  ].filter((group) => group.cases.length > 0);
  const decided = cases.filter((item) => DECIDED.has(item.status));

  return (
    <section className={styles.section} id="saker" aria-labelledby="saker-tittel">
      <h2 id="saker-tittel">Saker fra gamle aviser og bøker</h2>
      <p className={styles.lead}>
        {open.length > 0
          ? "Hver sak har ett spørsmål, kilden som skal leses, og et skjema for svaret. Noen aviser krever innlogging hos Nasjonalbiblioteket."
          : "Akkurat nå er ingen saker åpne. Nye kommer når arkivet finner noe som må sjekkes."}
      </p>
      {groups.map((group) => (
        <Drawer key={group.title} title={group.title} count={saker(group.cases.length)}><Cases cases={group.cases} /></Drawer>
      ))}
      {decided.length > 0 && (
        <Drawer title="Avgjorte saker" count={saker(decided.length)}>
          <p className={styles.intro}>Hver sak har en konklusjon med begrunnelse og kilder.</p>
          <ul className={styles.compact}>
            {decided.map((item) => (
              <li key={item.id}>
                <a href={item.href}>{item.question}</a>
                <span>{conclusion(item)}</span>
              </li>
            ))}
          </ul>
        </Drawer>
      )}
    </section>
  );
}
