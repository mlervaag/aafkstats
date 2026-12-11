import type { GoalPartners, Teammates } from "@aafkstats/query/services/partners";
import { partnerLists } from "@/lib/player-partners";
import styles from "./PlayerPartners.module.css";

/** Etternavnet holder i detaljlinja; fullt navn står rett over. */
function surname(name: string): string {
  return name.split(" ").at(-1) ?? name;
}

/**
 * Makkerpar og målpar på spillersida.
 *
 * Regnet over hele karrieren og bare på tellende kamper, som rekordene, ikke på
 * filtrene i kamplista over. Et makkerpar er noe man tar med seg om spilleren,
 * ikke et utvalg man leter i. Hver liste sier hvor mye den bygger på, fordi
 * oppstillinger finnes fra 1982 og målgivende fra 2013.
 */
export function PlayerPartners({ name, teammates, goalPartners }: {
  name: string;
  teammates: Teammates;
  goalPartners: GoalPartners;
}) {
  const { mates, partners } = partnerLists(teammates, goalPartners);
  if (mates.length === 0 && partners.length === 0) return null;
  const maxMatches = Math.max(1, ...mates.map((mate) => mate.matches));
  const maxPartner = Math.max(1, ...partners.map((partner) => partner.assistsTo + partner.assistsFrom));

  return (
    <section className={styles.partners} aria-labelledby="makkere">
      <h2 id="makkere">Makkere</h2>
      <div className={styles.grid}>
        {mates.length > 0 ? (
          <div className={styles.card}>
            <h3>Spilte oftest sammen med</h3>
            <ol className={styles.list}>
              {mates.map((mate) => (
                <li key={mate.personId ?? mate.name}>
                  <span className={styles.name}>{mate.url ? <a href={mate.url}>{mate.name}</a> : mate.name}</span>
                  <span className={styles.value}>{mate.matches} kamper</span>
                  <span className={styles.bar} aria-hidden="true">
                    <span style={{ width: `${(mate.matches / maxMatches) * 100}%` }} />
                  </span>
                  <span className={styles.detail}>
                    {mate.firstSeason === mate.lastSeason ? mate.firstSeason : `${mate.firstSeason}–${mate.lastSeason}`}
                    {" · "}{mate.starts} begge fra start
                  </span>
                </li>
              ))}
            </ol>
            <p className="small muted">
              Tellende kamper der begge spilte, av {teammates.matchesWithLineup} kamper
              med {name} i en kjent oppstilling. Oppstillinger finnes fra 1982.
            </p>
          </div>
        ) : null}

        {partners.length > 0 ? (
          <div className={styles.card}>
            <h3>Målpar</h3>
            <ol className={styles.list}>
              {partners.map((partner) => (
                <li key={partner.personId ?? partner.name}>
                  <span className={styles.name}>{partner.url ? <a href={partner.url}>{partner.name}</a> : partner.name}</span>
                  <span className={styles.value}>{partner.assistsTo + partner.assistsFrom} mål</span>
                  <span className={styles.bar} aria-hidden="true">
                    <span style={{ width: `${(partner.assistsTo / maxPartner) * 100}%` }} />
                    <span className={styles.barFrom} style={{ width: `${(partner.assistsFrom / maxPartner) * 100}%` }} />
                  </span>
                  <span className={styles.detail}>
                    {[
                      partner.assistsTo > 0 ? `${partner.assistsTo} målgivende til ${surname(partner.name)}` : null,
                      partner.assistsFrom > 0 ? `${partner.assistsFrom} mål på pasning fra ${surname(partner.name)}` : null,
                    ].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ol>
            <p className="small muted">
              {goalPartners.goalsWithAssist} av {goalPartners.goals} tellende mål har kjent målgivende,
              og {name} står med {goalPartners.assists} målgivende. Målgivende er registrert fra 2013.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
