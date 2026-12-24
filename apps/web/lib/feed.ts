import type { NewsEntry } from "@/lib/nytt";
import { SITE_NAME, siteUrl } from "@/lib/site";

/**
 * «Nytt i arkivet» som Atom-strøm.
 *
 * Den som ville følge med, måtte huske å komme tilbake til /nytt. En strøm kan
 * leses i en nyhetsleser, og en redaksjon kan legge den ved siden av de andre
 * kildene sine.
 */

export const FEED_PATH = "/nytt.xml";

/** Nok til at den som ser innom et par ganger i måneden, ikke går glipp av noe. */
const FEED_LENGTH = 50;

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Linjene har dato, men ikke klokkeslett. Midt på dagen er samme dato i alle
 * tidssonene leserne sitter i.
 */
const at = (date: string) => `${date}T12:00:00Z`;

/**
 * Adressen nyhetsleseren kjenner linja igjen på, og den må ikke endre seg.
 *
 * PR-nummeret og plassen i PR-en står fast, også når noen retter teksten. De få
 * linjene uten nummer får teksten i adressen i stedet.
 */
function entryId(entry: NewsEntry, indexInPr: number): string {
  const key = entry.pr ? `${entry.pr}-${indexInPr}` : encodeURIComponent(entry.text);
  return `tag:aafkarkivet.no,${entry.date}:nytt/${key}`;
}

export function buildNewsFeed(news: NewsEntry[]): string {
  const seen = new Map<number, number>();
  const entries = news.map((entry) => {
    const index = entry.pr ? seen.get(entry.pr) ?? 0 : 0;
    if (entry.pr) seen.set(entry.pr, index + 1);
    return { entry, id: entryId(entry, index) };
  }).slice(0, FEED_LENGTH);

  return [
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="nb">`,
    `  <title>Nytt i ${SITE_NAME}</title>`,
    `  <subtitle>Det som er lagt til, utvidet og rettet i arkivet.</subtitle>`,
    `  <id>${siteUrl("/nytt")}</id>`,
    `  <link rel="alternate" type="text/html" href="${siteUrl("/nytt")}"/>`,
    `  <link rel="self" type="application/atom+xml" href="${siteUrl(FEED_PATH)}"/>`,
    `  <updated>${at(news[0]?.date ?? "2026-08-01")}</updated>`,
    `  <author><name>${SITE_NAME}</name></author>`,
    ...entries.map(({ entry, id }) => [
      `  <entry>`,
      `    <title>${escapeXml(entry.text)}</title>`,
      `    <id>${escapeXml(id)}</id>`,
      `    <link rel="alternate" type="text/html" href="${escapeXml(siteUrl(entry.link ?? "/nytt"))}"/>`,
      `    <updated>${at(entry.date)}</updated>`,
      ...(entry.thanks ? [`    <summary>Takk til ${escapeXml(entry.thanks)}.</summary>`] : []),
      `  </entry>`,
    ].join("\n")),
    `</feed>`,
    ``,
  ].join("\n");
}
