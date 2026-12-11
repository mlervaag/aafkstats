import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { ShareButton } from "@/components/ShareButton";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { pageMetadata } from "@/lib/metadata";
import { loadPlayerFact, loadPlayerFacts, playerFactDescription, playerFactPath } from "@/lib/player-fact";
import styles from "./Fact.module.css";

/**
 * Ett faktum fra «Verdt å vite» på egen adresse.
 *
 * Finnes for delingens skyld, som rekordsidene: lenken gir et delingskort med
 * akkurat dette faktumet, og siden peker videre til hele spillersiden.
 */

// Tusenvis av spillere ganger seks fakta. Sidene lages første gang noen åpner
// dem, ikke ved bygging; databasen følger med hver utrulling uansett.
export function generateStaticParams(): { id: string; fakta: string }[] {
  return [];
}

type Props = { params: Promise<{ id: string; fakta: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, fakta } = await params;
  const data = loadPlayerFact(id, fakta);
  if (!data) return { title: "Fant ikke siden" };
  return pageMetadata(
    `${data.name}: ${data.fact.label.toLowerCase()}`,
    playerFactDescription(data),
    playerFactPath(id, data.fact.id),
  );
}

export default async function PlayerFactPage({ params }: Props) {
  const { id, fakta } = await params;
  const all = loadPlayerFacts(id);
  const data = all?.find((entry) => entry.fact.id === fakta);
  if (!all || !data) notFound();
  const { fact, name } = data;
  const personPath = `/personer/${id}`;
  const path = playerFactPath(id, fact.id);
  const others = all.filter((other) => other.fact.id !== fact.id);

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Personer", path: "/personer" },
          { name, path: personPath },
          { name: fact.label, path },
        ])}
      />
      <p className="breadcrumb">
        <a href="/personer">Personer</a> / <a href={personPath}>{name}</a> / {fact.label}
      </p>
      <header className="page-intro compact">
        <p className="eyebrow">Verdt å vite om {name}</p>
        <h1>{fact.label}</h1>
      </header>

      <section className="content-section">
        <div className={styles.hero}>
          <p className={styles.value}>{fact.href ? <a href={fact.href}>{fact.value}</a> : fact.value}</p>
          <div>
            <p className={styles.detail}>{fact.detail}</p>
            {data.matchLine ? <p className={styles.matchLine}>{data.matchLine}</p> : null}
          </div>
        </div>
        {data.caveat ? <p className={styles.caveat}>{data.caveat}</p> : null}
        <ShareButton path={path} title={`${name}: ${fact.label.toLowerCase()}`} text={playerFactDescription(data)} />
      </section>

      {others.length > 0 ? (
        <section className="content-section" aria-labelledby="mer-tittel">
          <h2 id="mer-tittel">Mer om {name}</h2>
          <ul className={styles.others}>
            {others.map((other) => (
              <li key={other.fact.id}>
                <a href={playerFactPath(id, other.fact.id)}>{other.fact.label}</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p><a href={personPath}>Se alle kampene til {name}</a></p>
    </>
  );
}
