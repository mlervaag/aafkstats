import Link from "next/link";
import type { Story } from "@/lib/stories";
import { keepScores } from "@/lib/score";
import { trackOnward } from "@/lib/analytics-attrs";
import styles from "./StoryCards.module.css";

/** Første setning av ingressen. Resten står i historien. */
function opening(lede: string): string {
  const text = lede.trim().replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  return /^.*?[.!?:](?=\s+[A-ZÆØÅ0-9«]|$)/su.exec(text)?.[0].replace(/:$/, ".") ?? text;
}

/** Historier som kort: tid, tittel og første setning. */
export function StoryCards({ stories, heading: Heading = "h3" }: { stories: Story[]; heading?: "h2" | "h3" }) {
  return (
    <ul className={styles.cards}>
      {stories.map((story) => (
        <li key={story.slug}>
          <p className={styles.period}>{story.period}</p>
          <Heading><Link href={`/historier/${story.slug}`} {...trackOnward("story-mentions")}>{keepScores(story.title)}</Link></Heading>
          <p>{keepScores(opening(story.lede))}</p>
        </li>
      ))}
    </ul>
  );
}
