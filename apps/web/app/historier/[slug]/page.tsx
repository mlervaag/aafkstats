import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { open } from "@aafkstats/db";
import { ContributionButton } from "@/components/ContributionButton";
import { ShareButton } from "@/components/ShareButton";
import { pageMetadata } from "@/lib/metadata";
import { Inline } from "@/components/Inline";
import { SourceChips, type CitedRef } from "@/components/SourceChips";
import { keepScores } from "@/lib/score";
import { getSourceTitles } from "@/lib/people";
import { getStory, loadStories, storyReferences } from "@/lib/stories";
import { StoryBlockView, citedRefs, resolveBlocks } from "../StoryBlocks";
import styles from "../Stories.module.css";

export function generateStaticParams() {
  return loadStories().map((story) => ({ slug: story.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) return {};
  return pageMetadata(story.title, story.lede.trim(), `/historier/${story.slug}`, "article");
}

/** Kildene til observasjonene historien bygger på, slik de står i arkivet. */
function observationSources(ids: string[]): Map<string, CitedRef[]> {
  if (ids.length === 0) return new Map();
  const db = open();
  try {
    const rows = db.prepare(`SELECT id, sources FROM core_historical_observations WHERE id IN (${ids.map(() => "?").join(",")})`)
      .all(...ids) as { id: string; sources: string }[];
    return new Map(rows.map((row) => {
      const parsed: unknown = JSON.parse(row.sources);
      const refs = Array.isArray(parsed)
        ? parsed.filter((r): r is CitedRef => typeof r === "object" && r !== null && typeof (r as CitedRef).sourceId === "string")
          .map((r) => ({ sourceId: r.sourceId, ...(r.page ? { page: r.page } : {}) }))
        : [];
      return [row.id, refs];
    }));
  } finally { db.close(); }
}

export default async function StoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) notFound();

  const sources = observationSources(storyReferences(story).observations);
  const titles = getSourceTitles();
  const allRefs = story.blocks.flatMap((block) => citedRefs(block, sources));
  const db = open();
  let data;
  try { data = resolveBlocks(db, story.blocks); } finally { db.close(); }

  return (
      <article className={styles.story}>
        <p className="breadcrumb"><Link href="/historier">Historier fra arkivet</Link></p>
        <header className={`page-intro ${styles.intro}`}>
          <p className="eyebrow">{story.period}</p>
          <h1>{keepScores(story.title)}</h1>
          <p className="lede"><Inline text={story.lede} /></p>
          <div className="share-row"><ShareButton path={`/historier/${story.slug}`} title={story.title} text={story.lede.trim()} /></div>
        </header>

        <div className={styles.body}>
          {story.blocks.map((block, i) => (
            <StoryBlockView key={i} block={block} data={data[i]!} observationSources={sources} titles={titles} />
          ))}
        </div>

        {story.limits.length > 0 && (
          <section className={styles.endSection} aria-labelledby="grenser">
            <h2 id="grenser">Det arkivet ikke vet</h2>
            <ul>{story.limits.map((limit, i) => <li key={i}><Inline text={limit} /></li>)}</ul>
          </section>
        )}

        <section className={styles.endSection} aria-labelledby="kilder">
          <h2 id="kilder">Kilder</h2>
          <p>
            Resultater, oppstillinger, målscorere og tilskuertall er hentet fra kampene i arkivet, og hver kamp viser
            sine egne kilder. Fortellingene fra bøkene står med boka og siden under hvert avsnitt.
          </p>
          <SourceChips refs={allRefs} titles={titles} />
        </section>

        <section className={styles.endSection} aria-labelledby="foresla">
          <h2 id="foresla">Vet du mer?</h2>
          <p>Kjenner du en annen rekke kamper, personer eller hendelser som henger sammen, kan du foreslå den.</p>
          <ContributionButton scope="archive" targetId="arkivet" title={story.title} kind="story" label="Foreslå en historie" />
        </section>
      </article>
  );
}
