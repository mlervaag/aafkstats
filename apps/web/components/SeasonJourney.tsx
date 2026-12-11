import type { SeasonJourney as Journey, Spell, TierSummary } from "@aafkstats/query";
import { SeasonJourneyChart } from "./SeasonJourneyChart";
import { tierName } from "@/lib/tier";
import styles from "./SeasonJourney.module.css";

const count = (n: number) => n.toLocaleString("nb-NO");
const ENDED: Record<Spell["ended"], string> = { promoted: "Opprykk", relegated: "Nedrykk", ongoing: "Pågår" };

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

      <SeasonJourneyChart seasons={seasons} maxTier={journey.maxTier} />

      <h3 className="subsection-heading">Periodene</h3>
      <ol className={styles.spells}>
        {[...spells].reverse().map((spell) => (
          <li key={spell.from} className={styles[`tier${Math.min(spell.tier, 3)}`]}>
            <a href={`/sesong/${spell.from}`} className={styles.spell}>
              <span className={styles.spellYears}>{years(spell)}</span>
              <span className={styles.spellBody}>
                <strong>{spell.competitions.join(" / ")}</strong>
                <span className={styles.spellMeta}>
                  {tierName(spell.tier)} · {spell.seasons} {spell.seasons === 1 ? "sesong" : "sesonger"} · best {spell.bestPosition}. plass
                </span>
              </span>
              <span className={`${styles.ended} ${styles[spell.ended]}`}>{ENDED[spell.ended]}</span>
            </a>
          </li>
        ))}
      </ol>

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
