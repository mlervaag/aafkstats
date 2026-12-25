import type { Metadata } from "next";
import Link from "next/link";
import { open } from "@aafkstats/db";
import { ContributionButton } from "@/components/ContributionButton";
import { trackOnward } from "@/lib/analytics-attrs";
import { formatDate } from "@/lib/date";
import { loadMatchAccounts } from "@/lib/match-accounts";
import { pageMetadata } from "@/lib/metadata";
import { keepScores } from "@/lib/score";
import { loadStories, loadStoryMatches, type StoryMatch } from "@/lib/stories";
import styles from "./Stories.module.css";

export const metadata: Metadata = pageMetadata(
  "Historier fra arkivet",
  "Sammensatte historier der kampdata, spillerhistorikk og kildene peker på noe mer enn hver opplysning for seg.",
  "/historier",
  "website",
);

/** Kampene med omtale, nyeste først. En kamp som ikke er i arkivfilen, faller ut, så lenken aldri er død. */
function accountedMatches(): { title: string; match: StoryMatch }[] {
  const accounts = new Map(loadMatchAccounts().map((account) => [account.match, account.title]));
  const db = open();
  try {
    return loadStoryMatches(db, [...accounts.keys()]).map((match) => ({ title: accounts.get(match.id)!, match }));
  } finally {
    db.close();
  }
}

/** «AaFK–Molde 2–2», med hjemmelaget først. */
function result(match: StoryMatch): string {
  return match.isHome
    ? `AaFK–${match.opponent} ${match.aafkScore}–${match.opponentScore}`
    : `${match.opponent}–AaFK ${match.opponentScore}–${match.aafkScore}`;
}

export default function StoriesPage() {
  const stories = loadStories();
  const accounts = accountedMatches();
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

      {accounts.length > 0 && (
        <section className={styles.accounts} aria-labelledby="kampomtaler">
          <h2 id="kampomtaler">Kamper fortalt av arkivet</h2>
          <p>Korte omtaler, skrevet ut fra målene, kortene, byttene og tabellen arkivet har for kampen.</p>
          <ul {...trackOnward("story-mentions")}>
            {accounts.map(({ title, match }) => (
              <li key={match.id}>
                <Link href={`/kamp/${match.id}#omtale`}>{keepScores(title)}</Link>
                <span className="small muted">{keepScores(result(match))} · {formatDate(match.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
