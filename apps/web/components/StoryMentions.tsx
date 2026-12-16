import Link from "next/link";
import { getStoryMentions } from "@/lib/story-mentions";
import { trackOnward } from "@/lib/analytics-attrs";

/**
 * «Står i historien: …» under innledningen, bare når siden faktisk er med i en
 * historie. De fleste sider er ikke det, og da vises ingenting.
 */
export function StoryMentions({ path }: { path: string }) {
  const mentions = getStoryMentions(path);
  if (mentions.length === 0) return null;
  return (
    <p className="small muted record-mentions">
      {mentions.length === 1 ? "Står i historien" : "Står i historiene"}{" "}
      <StoryMentionLinks path={path} />
    </p>
  );
}

/** Det samme som en liste, til faktalista «Rundt kampen» på kampsiden. */
export function StoryMentionLinks({ path }: { path: string }) {
  return getStoryMentions(path).map((mention, index) => (
    <span key={mention.slug}>
      {index > 0 ? <span className="muted"> · </span> : null}
      <Link href={`/historier/${mention.slug}`} {...trackOnward("story-mentions")}>{mention.title}</Link>
    </span>
  ));
}
