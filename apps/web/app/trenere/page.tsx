import type { Metadata } from "next";
import Link from "next/link";
import { ContributionButton } from "@/components/ContributionButton";
import { getCoachOverview } from "@aafkstats/query/services/coach-matches";
import type { CoachSpell } from "@aafkstats/query/services/coach-matches";
import { ArchiveTabs } from "@/components/ArchiveTabs";
import { pageMetadata } from "@/lib/metadata";
import styles from "./Coaches.module.css";

export const metadata: Metadata = pageMetadata(
  "Hovedtrenere",
  "Alle som har ledet Aalesunds Fotballklubbs A-lag siden 1950, med kamper, seire og tap, og om tallene er registrert per kamp eller regnet ut fra perioden.",
  "/trenere",
  "website",
);

const TIERS: Record<number, string> = { 1: "1. nivå", 2: "2. nivå", 3: "3. nivå" };
const nf = new Intl.NumberFormat("nb-NO");

/**
 * Sesongene skrives slik kampene er nummerert. Før 1962 gikk serien fra høst
 * til vår, og sesongen 1955 er 1954/55. Står det «1955» alene, leser alle det
 * som kalenderåret.
 */
function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} og ${names.at(-1)}`;
}

function seasonLabel(season: number): string {
  return season <= 1962 && season >= 1949 ? `${season - 1}/${String(season).slice(2)}` : String(season);
}

function seasons(spell: CoachSpell): string {
  return spell.fromSeason === spell.toSeason
    ? seasonLabel(spell.fromSeason)
    : `${seasonLabel(spell.fromSeason)}–${seasonLabel(spell.toSeason)}`;
}

function basisText(spell: CoachSpell): { text: string; period: boolean } {
  const { registered, adjacent, period } = spell.basis;
  if (period === spell.matches) return { text: "Fra perioden", period: true };
  if (registered + adjacent === spell.matches) {
    return { text: adjacent > 0 ? `Per kamp (${adjacent} fra kampene rundt)` : "Per kamp", period: false };
  }
  return { text: `${registered + adjacent} per kamp, ${period} fra perioden`, period: false };
}

/**
 * Alle hovedtrenerne, én rad per sammenhengende periode.
 *
 * Grunnlaget står på hver rad, fordi tallene før 2010 er regnet ut fra når
 * treneren hadde jobben og ikke registrert på kampene. Sesongene arkivet ikke
 * kan fordele, står som egne rader i stedet for å forsvinne.
 */
export default function CoachesPage() {
  const { spells, basis } = getCoachOverview();
  const total = basis.registered + basis.adjacent + basis.period + basis.unresolved + basis.unknown;
  const share = (n: number) => `${(100 * n) / Math.max(1, total)}%`;
  const shared = spells.filter((spell) => spell.candidates.length > 0);
  // Én knapp per sesong, med navnene arkivet nøler mellom. Knappen åpner
  // skjemaet med spørsmålet ferdig stilt, så svaret havner på riktig år.
  const namesBySeason = new Map<number, Set<string>>();
  for (const spell of shared) {
    const names = namesBySeason.get(spell.fromSeason) ?? new Set<string>();
    for (const candidate of spell.candidates) names.add(candidate.name);
    namesBySeason.set(spell.fromSeason, names);
  }
  const askSeasons = [...namesBySeason].map(([season, names]) => ({ season, label: seasonLabel(season), names: [...names] }));
  const coaches = new Set(spells.flatMap((spell) => (spell.personId ? [spell.personId] : [])));

  return (
    <article>
      <header className={`page-header ${styles.header}`}>
        <div>
          <p className="eyebrow">Klubben</p>
          <h1>Hovedtrenere</h1>
          <p className={styles.lead}>
            Alle som har ledet A-laget siden {seasonLabel(spells[0]?.fromSeason ?? 1950)}, med kampene arkivet kan knytte
            til dem. Fra 2010 står treneren i laguttaket. For årene før er kampene fordelt etter når
            treneren hadde jobben.
          </p>
        </div>
        <div className={styles.coverage}>
          <span>Trenere med kamper</span>
          <strong>{coaches.size}</strong>
          <p>{nf.format(total)} tellende kamper</p>
        </div>
      </header>

      <ArchiveTabs current="/trenere" />

      <section className={styles.basisBox} aria-labelledby="grunnlag">
        <h2 id="grunnlag">Hvor tallene kommer fra</h2>
        <div
          className={styles.basisBar}
          role="img"
          aria-label={`${basis.registered} registrert på kampen, ${basis.adjacent} fra kampene rundt, ${basis.period} fra perioden, ${basis.unresolved} uavklart, ${basis.unknown} uten kjent trener`}
        >
          <span className={styles.registered} style={{ width: share(basis.registered) }} />
          <span className={styles.adjacent} style={{ width: share(basis.adjacent) }} />
          <span className={styles.period} style={{ width: share(basis.period) }} />
          <span className={styles.unresolved} style={{ width: share(basis.unresolved) }} />
          <span className={styles.unknown} style={{ width: share(basis.unknown) }} />
        </div>
        <ul className={styles.basisList}>
          <li><i className={styles.registered} aria-hidden="true" /><span><b>{nf.format(basis.registered)}</b> registrert på kampen</span></li>
          <li><i className={styles.adjacent} aria-hidden="true" /><span><b>{nf.format(basis.adjacent)}</b> fra kampene rundt: samme trener på kampen før og etter</span></li>
          <li><i className={styles.period} aria-hidden="true" /><span><b>{nf.format(basis.period)}</b> fra perioden: bare én trener hadde jobben da</span></li>
          <li><i className={styles.unresolved} aria-hidden="true" /><span><b>{nf.format(basis.unresolved)}</b> uavklart: to trenere samme år uten dato for skiftet</span></li>
          {basis.unknown > 0 ? (
            <li><i className={styles.unknown} aria-hidden="true" /><span><b>{nf.format(basis.unknown)}</b> uten kjent trener</span></li>
          ) : null}
        </ul>
      </section>

      <div className={`table-scroll ${styles.tableWrap}`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Trener</th>
              <th scope="col" className={styles.wide}>Sesonger</th>
              <th scope="col" className="num">Kamper</th>
              <th scope="col" className="num">S–U–T</th>
              <th scope="col" className="num">Seire</th>
              <th scope="col" className={styles.wide}>Nivå</th>
              <th scope="col" className={styles.wide}>Grunnlag</th>
            </tr>
          </thead>
          <tbody>
            {spells.map((spell) => {
              const b = basisText(spell);
              const unresolved = spell.candidates.length > 0;
              return (
                <tr key={`${spell.fromDate}-${spell.name}`} className={unresolved ? styles.unresolvedRow : undefined}>
                  <th scope="row">
                    {unresolved ? (
                      <>Uavklart: {spell.candidates.map((c, i) => (
                        <span key={c.id}>{i > 0 ? " eller " : ""}<Link href={`/personer/${c.id}`}>{c.name}</Link></span>
                      ))}</>
                    ) : spell.personId ? (
                      <Link href={`/personer/${spell.personId}`}>{spell.name}</Link>
                    ) : spell.name}
                    {/* På telefon står årene under navnet. Som egen kolonne
                        skjøv de seier og tap ut av skjermen uten at det syntes. */}
                    <span className={styles.seasonsBelow}>{seasons(spell)}</span>
                  </th>
                  <td className={styles.wide}>{seasons(spell)}</td>
                  <td className="num">{spell.matches}</td>
                  <td className="num">{spell.wins}–{spell.draws}–{spell.losses}</td>
                  <td className="num">{unresolved ? "–" : `${Math.round((100 * spell.wins) / spell.matches)} %`}</td>
                  <td className={styles.wide}>{spell.tiers.map((t) => TIERS[t] ?? `${t}. nivå`).join(", ") || "–"}</td>
                  <td className={styles.wide}>
                    <span className={unresolved ? styles.tagUnresolved : b.period ? styles.tagPeriod : styles.tag}>
                      {unresolved ? "Ikke fordelt" : b.text}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        Bare tellende kamper: serie, kvalifisering, cup og europacup. Seiersprosenten sier lite på tvers
        av nivåer, så nivået står ved siden av. Før 1962 gikk serien fra høst til vår.
      </p>

      {askSeasons.length > 0 ? (
        <section className={styles.ask}>
          <h2>Vet du når trenerne byttet?</h2>
          <p>
            I {askSeasons.length === 1 ? "sesongen" : `${askSeasons.length} sesonger`} har arkivet to eller tre trenere
            samme år uten dato for skiftet. Kampene der står ikke på noen. En dato fra en avis, et kampprogram eller et
            medlemsblad er nok til å fordele dem. Trykk på sesongen du vet noe om.
          </p>
          <ul className={styles.askSeasons}>
            {askSeasons.map((ask) => (
              <li key={ask.season}>
                <ContributionButton
                  scope="season"
                  targetId={String(ask.season)}
                  title={`Sesongen ${ask.label}`}
                  kind="missing"
                  variant="inline"
                  prompt={`Når byttet AaFK trener i ${ask.label}? Arkivet har ${joinNames(ask.names)} samme år, uten dato for skiftet.`}
                  label={ask.label}
                />
                <span className="small muted"> {joinNames(ask.names)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
