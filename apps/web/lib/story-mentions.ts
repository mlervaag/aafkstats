import { loadStories, parseInline, type Story } from "@/lib/stories";

/**
 * Historiene en side står i, til en dempet linje på kamp-, sesong- og
 * personsidene.
 *
 * En kamp eller person står i en historie når teksten lenker til den, eller når
 * den står i en kamptabell eller som spillerkort i historien. Kampene som bare
 * ligger i kontrollene, teller ikke: der kan en hel sesong stå uten at historien
 * handler om hver kamp. En sesong teller bare historiene som handler om det året
 * (`date`), ikke hvert årstall teksten sammenligner med.
 */
export interface StoryMention { slug: string; title: string }

let index: Map<string, StoryMention[]> | null = null;

function pathsFor(story: Story): Set<string> {
  const paths = new Set<string>([`/sesong/${story.date.slice(0, 4)}`]);
  const texts = [story.lede, ...story.blocks.flatMap((block) =>
    "text" in block ? [block.text, ...("body" in block && block.body ? [block.body] : [])] : [])];
  for (const text of texts) {
    for (const part of parseInline(text)) {
      if (part.href && (part.href.startsWith("/kamp/") || part.href.startsWith("/personer/"))) paths.add(part.href.split("#")[0]!);
    }
  }
  for (const block of story.blocks) {
    if (block.type === "matches") for (const id of block.matchIds) paths.add(`/kamp/${id}`);
    if (block.type === "matches") for (const id of block.scorers ?? []) paths.add(`/personer/${id}`);
    if (block.type === "player") paths.add(`/personer/${block.personId}`);
  }
  return paths;
}

function buildIndex(): Map<string, StoryMention[]> {
  const map = new Map<string, StoryMention[]>();
  for (const story of loadStories()) {
    for (const path of pathsFor(story)) {
      const list = map.get(path) ?? [];
      list.push({ slug: story.slug, title: story.title });
      map.set(path, list);
    }
  }
  return map;
}

export function getStoryMentions(path: string): StoryMention[] {
  index ??= buildIndex();
  return index.get(path) ?? [];
}
