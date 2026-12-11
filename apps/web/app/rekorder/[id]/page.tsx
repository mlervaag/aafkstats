import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRecords } from "@aafkstats/query";
import { JsonLd } from "@/components/JsonLd";
import { ShareButton } from "@/components/ShareButton";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { pageMetadata } from "@/lib/metadata";
import { recordFact, recordFacts, type RecordFact } from "@/lib/record-share";
import styles from "../Records.module.css";

/**
 * Én rekord på egen adresse.
 *
 * Finnes for delingens skyld: en lenke hit gir et delingskort med akkurat denne
 * rekorden. Siden selv er kort, og peker videre til rekordsiden der rekorden
 * står i sammenheng med de andre.
 */

export function generateStaticParams(): { id: string }[] {
  return recordFacts(getRecords()).map((fact) => ({ id: fact.id }));
}

export const dynamicParams = false;

type Props = { params: Promise<{ id: string }> };

function description(fact: RecordFact): string {
  const unit = fact.unit ? ` ${fact.unit}` : "";
  return `${fact.title}: ${fact.holder}, ${fact.value}${unit} (${fact.detail}). Regnet over ${fact.scope.label}.`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const fact = recordFact(id, getRecords());
  if (!fact) return { title: "Fant ikke siden" };
  return pageMetadata(fact.title, description(fact), `/rekorder/${id}`);
}

export default async function RecordPage({ params }: Props) {
  const { id } = await params;
  const fact = recordFact(id, getRecords());
  if (!fact) notFound();

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Rekorder", path: "/rekorder" },
          { name: fact.title, path: `/rekorder/${id}` },
        ])}
      />
      <p className="breadcrumb"><a href="/rekorder">Rekorder</a> / {fact.title}</p>
      <header className="page-intro compact">
        <p className="eyebrow">Rekord</p>
        <h1>{fact.title}</h1>
      </header>

      <section className="content-section">
        <div className={styles.hero}>
          <p className={styles.heroValue}>
            {fact.value}
            {fact.unit ? <span className={styles.heroUnit}>{fact.unit}</span> : null}
          </p>
          <div>
            <p className={styles.heroHolder}>
              {fact.holderUrl ? <a href={fact.holderUrl}>{fact.holder}</a> : fact.holder}
            </p>
            <p className={styles.meta}>{fact.detail}</p>
          </div>
        </div>
        <p className={styles.scope}>
          <span className={styles.scopeLabel}>Regnet over</span> {fact.scope.label}.
        </p>
        <ShareButton path={`/rekorder/${id}`} title={fact.title} text={description(fact)} />
      </section>

      {fact.ranking.length > 1 ? (
        <section className="content-section" aria-labelledby="neste-tittel">
          <h2 id="neste-tittel">Øverst på lista</h2>
          <ol className={styles.ranking}>
            {fact.ranking.map((row) => (
              <li key={`${row.label}-${row.detail}`}>
                <div className={styles.row}>
                  <span className={styles.value}>{row.value}</span>
                  <span className={styles.what}>
                    {row.url ? <a href={row.url}>{row.label}</a> : row.label}
                    {row.detail ? <span className={styles.meta}>{row.detail}</span> : null}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <p><a href={`/rekorder#${fact.section}`}>Se alle rekordene</a></p>
    </>
  );
}
