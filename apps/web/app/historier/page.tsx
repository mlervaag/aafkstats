import type { Metadata } from "next";
import Link from "next/link";
import { ContributionButton } from "@/components/ContributionButton";
import { loadStories } from "@/lib/stories";
import styles from "./Stories.module.css";

export const metadata: Metadata = {
  title: "Historier fra arkivet",
  description: "Sammensatte historier der kampdata, spillerhistorikk og kildene peker på noe mer enn hver opplysning for seg.",
  alternates: { canonical: "/historier" },
  // Skjult til det finnes en bank med historier: kan åpnes med lenke, men skal
  // ikke indekseres, og står verken i menyen eller i sitemapet.
  robots: { index: false, follow: false },
};

export default function StoriesPage() {
  const stories = loadStories();
  return (
    <article className={styles.index}>
      <header className={`page-intro ${styles.intro}`}>
        <p className="eyebrow">Klubben</p>
        <h1>Historier fra arkivet</h1>
        <p className="lede">
          Fortellinger der kampene, spillerne og kildene sammen sier mer enn hver for seg. Hver påstand lenker til
          kampen, personen eller boka den bygger på, og tolkninger står som spørsmål.
        </p>
      </header>

      <ol className={styles.list}>
        {stories.map((story) => (
          <li key={story.slug}>
            <p className={styles.listPeriod}>{story.period}</p>
            <h2><Link href={`/historier/${story.slug}`}>{story.title}</Link></h2>
            <p>{story.lede.trim()}</p>
          </li>
        ))}
      </ol>

      <section className={styles.endSection} aria-labelledby="foresla">
        <h2 id="foresla">Foreslå en historie</h2>
        <p>
          Har du sett kamper, personer eller hendelser som henger sammen? Send et spor. Vi kontrollerer det mot
          kampdataene og kildene før det blir en historie her.
        </p>
        <ContributionButton scope="archive" targetId="arkivet" title="Historier fra arkivet" kind="story" label="Foreslå en historie" variant="primary" />
      </section>
    </article>
  );
}
