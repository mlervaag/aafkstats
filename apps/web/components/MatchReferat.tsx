import { formatDate, formatWeekdayDate } from "@/lib/date";
import type { Referat, ReferatConditions } from "@/lib/referat-format";
import styles from "./MatchReferat.module.css";

/** Så mange avsnitt vises før resten legges bak «Les resten». */
const VISIBLE_PARAGRAPHS = 3;

/** Omtrent så mange ord står i hver bolk med to spalter på brede skjermer. */
const LEG_WORDS = 260;

/**
 * Deler avsnittene i bolker, slik avisene brøt lange tekster i flere
 * spalteblokker. Hver bolk fordeles på to spalter, så leseren aldri må rulle
 * langt opp igjen for å finne neste spalte. Avsnitt deles aldri.
 */
export function splitIntoLegs(paragraphs: string[], maxWords = LEG_WORDS): string[][] {
  const legs: string[][] = [];
  let current: string[] = [];
  let words = 0;
  for (const paragraph of paragraphs) {
    const count = paragraph.split(/\s+/).filter(Boolean).length;
    if (current.length > 0 && words + count > maxWords) {
      legs.push(current);
      current = [];
      words = 0;
    }
    current.push(paragraph);
    words += count;
  }
  if (current.length > 0) legs.push(current);
  return legs;
}

/** Tekstbolker med avsnitt. Første avsnitt i teksten har ikke innrykk. */
function Legs({ paragraphs, continues }: { paragraphs: string[]; continues: boolean }) {
  return (
    <>
      {splitIntoLegs(paragraphs).map((leg, legIndex) => (
        <div key={legIndex} className={styles.leg}>
          {leg.map((paragraph, index) => (
            <p key={index} className={continues || legIndex > 0 || index > 0 ? styles.indented : undefined}>{paragraph}</p>
          ))}
        </div>
      ))}
    </>
  );
}

const KIND_LABEL: Record<Referat["kind"], string> = {
  referat: "Referatet",
  notis: "Notisen",
  intervju: "Intervjuet",
  kommentar: "Kommentaren",
  forhand: "Forhåndsomtalen",
};

/** Avisas navn står i hodet på utklippet, så overskriften gjentar det ikke. */
function heading(referat: Referat): string {
  return `${KIND_LABEL[referat.kind]} i avisa`;
}

/** «Mandag 4. september 1922», slik avisa daterte seg selv. */
function dateline(iso: string): string {
  const text = `${formatWeekdayDate(iso)} ${iso.slice(0, 4)}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const CONDITION_WORDS: { [K in keyof Omit<ReferatConditions, "note">]-?: Record<NonNullable<ReferatConditions[K]>, string> } = {
  overall: { godt: "godt vær", brukbart: "brukbart vær", dårlig: "dårlig vær" },
  sky: { sol: "sol", skyet: "skyet" },
  precipitation: { ingen: "opphold", byger: "regnbyger", regn: "regn", kraftig_regn: "kraftig regn", sludd: "sludd", snø: "snø" },
  wind: { stille: "vindstille", svak: "svak vind", frisk: "frisk vind", sterk: "sterk vind" },
  pitch: { tørr: "tørr bane", våt: "våt bane", tung: "tung bane", glatt: "glatt bane", oppbløtt: "oppbløtt bane", frossen: "frossen bane" },
  surface: { gress: "gressbane", grus: "grusbane" },
};

/** «kraftig regn, oppbløtt bane», eller null når referatet ikke sier noe om det. */
export function describeConditions(conditions: ReferatConditions | null): string | null {
  if (!conditions) return null;
  const words: string[] = [];
  for (const key of Object.keys(CONDITION_WORDS) as (keyof typeof CONDITION_WORDS)[]) {
    const value = conditions[key];
    if (value) words.push((CONDITION_WORDS[key] as Record<string, string>)[value]!);
  }
  if (conditions.note) words.push(conditions.note);
  if (words.length === 0) return null;
  const text = words.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Avisteksten om kampen, slik den sto på trykk.
 *
 * Teksten er avisas og settes som et avisutklipp: avisas navn med dato og side
 * over en dobbel linje, avisas overskrift midtstilt med undertitlene under,
 * teksten og signaturen. På brede skjermer går utklippet over hele bredden og
 * teksten står i to spalter, i bolker av noen avsnitt; på mobil én spalte. Avisas navn er satt som tekst, ikke som logo.
 * Under kommer vær og bane slik referatet beskriver dem, og en kildelinje som
 * sier hvor teksten kommer fra og hvordan den er avskrevet. Lange referat viser de første avsnittene og legger resten bak en
 * lenke, så kampfaktaene under ikke forsvinner på mobil.
 */
export function MatchReferat({ items }: { items: Referat[] }) {
  if (items.length === 0) return null;
  return (
    <>
      {items.map((referat) => {
        const visible = referat.paragraphs.length > VISIBLE_PARAGRAPHS + 1
          ? referat.paragraphs.slice(0, VISIBLE_PARAGRAPHS)
          : referat.paragraphs;
        const rest = referat.paragraphs.slice(visible.length);
        const titleId = `referat-${referat.id}`;
        const others = referat.matches.length > 1;
        const conditions = describeConditions(referat.conditions);
        return (
          <section key={referat.id} className={styles.section} id={items.length === 1 ? "referat" : titleId} aria-labelledby={`${titleId}-tittel`}>
            <h2 id={`${titleId}-tittel`} className={styles.heading}>{heading(referat)}</h2>
            <article className={styles.clipping} lang="no">
              <header className={styles.masthead}>
                <p className={styles.paper}>{referat.publisher}</p>
                <p className={styles.dateline}>
                  <time dateTime={referat.date}>{dateline(referat.date)}</time> · Side {referat.page}
                </p>
              </header>
              {referat.headline && (
                <div className={styles.headlines}>
                  <h3 className={styles.headline}>{referat.headline[0]}</h3>
                  {referat.headline.slice(1).map((line, index) => <p key={index} className={styles.deck}>{line}</p>)}
                </div>
              )}
              <div className={styles.text}>
                {referat.display === "fulltekst" ? (
                  <>
                    <Legs paragraphs={visible} continues={false} />
                    {rest.length > 0 && (
                      <details className={styles.rest}>
                        <summary>Les resten av teksten</summary>
                        <Legs paragraphs={rest} continues />
                      </details>
                    )}
                  </>
                ) : (
                  <p className={styles.summary}>{referat.summary}</p>
                )}
                {referat.byline && <p className={styles.byline}>{referat.byline}</p>}
              </div>
            </article>
            {conditions && (
              <p className={styles.conditions}>
                <span className={styles.label}>Vær og bane ifølge avisa:</span> {conditions}.
              </p>
            )}
            <p className={styles.source}>
              {referat.display === "fulltekst"
                ? <>Avskrevet fra faksimilen og kontrollert {formatDate(referat.checkedAt)}. Stavemåten er avisas.</>
                : <>Sammendraget er skrevet for arkivet.</>}
              {others && <> Teksten omtaler også andre kamper.</>}
              {" "}{referat.credit}.{" "}
              <a href={referat.nbUrl} target="_blank" rel="noreferrer">
                Se siden hos Nasjonalbiblioteket <span aria-hidden="true">↗</span>
              </a>
            </p>
          </section>
        );
      })}
    </>
  );
}
