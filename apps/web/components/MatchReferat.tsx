import { formatDate } from "@/lib/date";
import type { Referat } from "@/lib/referat-format";
import styles from "./MatchReferat.module.css";

/** Så mange avsnitt vises før resten legges bak «Les resten». */
const VISIBLE_PARAGRAPHS = 3;

const KIND_LABEL: Record<Referat["kind"], string> = {
  referat: "Referatet",
  notis: "Notisen",
  intervju: "Intervjuet",
  kommentar: "Kommentaren",
  forhand: "Forhåndsomtalen",
};

function heading(referat: Referat): string {
  return `${KIND_LABEL[referat.kind]} i ${referat.publisher}`;
}

/**
 * Avisteksten om kampen, slik den sto på trykk.
 *
 * Teksten er avisas og settes som en tekst: én spalte, avisas overskrift og
 * signatur, og en kildelinje som sier hvor den kommer fra og hvordan den er
 * avskrevet. Lange referat viser de første avsnittene og legger resten bak en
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
        return (
          <section key={referat.id} className={styles.section} id={items.length === 1 ? "referat" : titleId} aria-labelledby={`${titleId}-tittel`}>
            <header className={styles.header}>
              <h2 id={`${titleId}-tittel`}>{heading(referat)}</h2>
              <p className={styles.meta}>
                {formatDate(referat.date)} · side {referat.page}
              </p>
            </header>
            <article className={styles.text} lang="no">
              {referat.headline && <h3 className={styles.headline}>{referat.headline}</h3>}
              {referat.display === "fulltekst" ? (
                <>
                  {visible.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                  {rest.length > 0 && (
                    <details className={styles.rest}>
                      <summary>Les resten av teksten</summary>
                      {rest.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                    </details>
                  )}
                </>
              ) : (
                <p className={styles.summary}>{referat.summary}</p>
              )}
              {referat.byline && <p className={styles.byline}>{referat.byline}</p>}
            </article>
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
