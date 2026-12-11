import type { SeasonJourney as Journey, Spell, TierSummary } from "@aafkstats/query";
import { SeasonJourneyChart } from "./SeasonJourneyChart";
import { tierName } from "@/lib/tier";
import styles from "./SeasonJourney.module.css";

const count = (n: number) => n.toLocaleString("nb-NO");
const ENDED: Record<Spell["ended"], string> = { promoted: "↑ opp", relegated: "↓ ned", ongoing: "pågår" };
const ENDED_LABEL: Record<Spell["ended"], string> = { promoted: "Endte med opprykk", relegated: "Endte med nedrykk", ongoing: "Pågår" };

/** Tre små ruter, der nivået perioden var på, er fylt. Nedover lista blir de til en trapp. */
function TierSteps({ tier, maxTier }: { tier: number; maxTier: number }) {
  return (
    <span className={styles.steps} aria-label={tierName(tier)} role="img">
      {Array.from({ length: maxTier }, (_, i) => (
        <span key={i} className={i + 1 === tier ? styles.stepOn : styles.stepOff} />
      ))}
    </span>
  );
}

function years(spell: Spell) {
  return spell.from === spell.to ? `${spell.from}` : `${spell.from}–${spell.to}`;
}

function TierCard({ tier, names }: { tier: TierSummary; names: string[] }) {
  const pct = tier.played === 0 ? 0 : Math.round((100 * tier.wins) / tier.played);
  return (
    <div className={styles.tierCard}>
      <h3 className={styles.tierHeading}>{tierName(tier.tier)}</h3>
      <p className={styles.tierNames}>{names.join(", ")}</p>
      <dl className={styles.tierFacts}>
        <div><dt>Sesonger</dt><dd>{tier.seasons}</dd></div>
        <div><dt>Seiersprosent</dt><dd>{pct} %</dd></div>
        <div>
          <dt>Seriekamper</dt>
          <dd>{count(tier.played)} <span>{tier.wins}–{tier.draws}–{tier.losses}</span></dd>
        </div>
        <div><dt>Mål</dt><dd>{count(tier.goalsFor)}–{count(tier.goalsAgainst)}</dd></div>
        {tier.titles > 0 && <div><dt>Vant serien</dt><dd>{tier.titles} {tier.titles === 1 ? "gang" : "ganger"}</dd></div>}
        {tier.averageAttendance !== null && (
          <div>
            <dt>Publikum hjemme</dt>
            <dd>
              {count(tier.averageAttendance)}{" "}
              <span>snitt, kjent for {tier.attendanceMatches} av {tier.homeMatches}</span>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}

/**
 * Seriesesongene i sammenheng: grafen over nivå og plassering, periodene på
 * hvert nivå, og hvordan det har gått på hvert av dem.
 */
export function SeasonJourney({ journey }: { journey: Journey }) {
  const { seasons, spells, tiers } = journey;
  if (seasons.length < 2) return null;
  const first = seasons[0]!.season;
  const last = seasons.at(-1)!.season;
  const names = new Map<number, string[]>();
  for (const spell of spells) {
    const list = names.get(spell.tier) ?? [];
    for (const c of spell.competitions) if (!list.includes(c)) list.push(c);
    names.set(spell.tier, list);
  }
  const moves = spells.length - 1;
  return (
    <section className={`content-section ${styles.section}`} aria-labelledby="serieveien">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{first}–{last}</p>
          <h2 id="serieveien">Opp og ned i seriesystemet</h2>
        </div>
      </div>
      <p className={styles.lede}>
        {seasons.length} seriesesonger på rad, {journey.topTierSeasons} av dem på øverste nivå. AaFK har
        skiftet nivå {moves} ganger.
      </p>

      <SeasonJourneyChart seasons={seasons} spells={spells} maxTier={journey.maxTier} />

      <h3 className="subsection-heading">Periodene</h3>
      <div className="table-scroll">
        <table className={styles.register}>
          <thead>
            <tr>
              <th scope="col">År</th>
              <th scope="col"><span className="sr-only">Nivå</span></th>
              <th scope="col">Serie</th>
              <th scope="col" className={styles.num}><span className={styles.long}>Sesonger</span><span className={styles.short} aria-hidden="true">Ses.</span></th>
              <th scope="col" className={`${styles.num} ${styles.optional}`}>Best</th>
              <th scope="col" className={styles.endCol}>Slutt</th>
            </tr>
          </thead>
          <tbody>
            {[...spells].reverse().map((spell) => (
              <tr key={spell.from}>
                <th scope="row" className={styles.years}>
                  <a href={`/sesong/${spell.from}`}>{years(spell)}</a>
                </th>
                <td className={styles.stepsCell}><TierSteps tier={spell.tier} maxTier={journey.maxTier} /></td>
                <td className={styles.league}>
                  {spell.competitions.join(" / ")}
                  <span className={styles.tierNote}>{tierName(spell.tier)}</span>
                </td>
                <td className={styles.num}>{spell.seasons}</td>
                <td className={`${styles.num} ${styles.optional}`}>{spell.bestPosition}.</td>
                <td className={`${styles.endCol} ${styles[spell.ended]}`}>
                  <span aria-hidden="true">{ENDED[spell.ended]}</span>
                  <span className="sr-only">{ENDED_LABEL[spell.ended]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="subsection-heading">Nivå for nivå</h3>
      <p className={styles.scope}>
        Bare kampene i selve serien. Kvalifiseringskamper er holdt utenfor, siden de spilles mellom to nivåer.
      </p>
      <div className={styles.tiers}>
        {tiers.map((tier) => (
          <TierCard key={tier.tier} tier={tier} names={names.get(tier.tier) ?? []} />
        ))}
      </div>
    </section>
  );
}
