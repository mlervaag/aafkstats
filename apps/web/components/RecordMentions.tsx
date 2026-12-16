import Link from "next/link";
import { getRecordMentions, rankText } from "@/lib/record-mentions";
import { trackOnward } from "@/lib/analytics-attrs";

/**
 * «På rekordlista: Flest mål for AaFK (nr. 2) · …» under innledningen.
 *
 * Én dempet linje, bare når siden faktisk står på en liste. De fleste sider
 * gjør ikke det, og da vises ingenting.
 */
export function RecordMentions({ path, className }: { path: string; className?: string }) {
  const mentions = getRecordMentions(path);
  if (mentions.length === 0) return null;
  return (
    <p className={["small muted record-mentions", className].filter(Boolean).join(" ")} {...trackOnward("record-mentions")}>
      På rekordlista:{" "}
      {mentions.map((mention, index) => (
        <span key={mention.id}>
          {index > 0 ? " · " : ""}
          <Link href={`/rekorder/${mention.id}`}>{mention.title}</Link> ({rankText(mention)})
        </span>
      ))}
    </p>
  );
}

/** Det samme som en liste, til faktalista nederst på kampsiden. */
export function RecordMentionLinks({ path }: { path: string }) {
  return getRecordMentions(path).map((mention, index) => (
    <span key={mention.id}>
      {index > 0 ? <span className="muted"> · </span> : null}
      <Link href={`/rekorder/${mention.id}`} {...trackOnward("record-mentions")}>{mention.title}</Link>
      <span className="muted"> ({rankText(mention)})</span>
    </span>
  ));
}
