import { describe, expect, it } from "vitest";
import { buildNewsFeed } from "@/lib/feed";
import { loadNews, type NewsEntry } from "@/lib/nytt";

const entry = (over: Partial<NewsEntry> = {}): NewsEntry => ({ date: "2026-12-10", pr: 431, text: "Laguttak for 24 kamper i 1996 lest i Sunnmørsposten.", ...over });
const ids = (xml: string) => [...xml.matchAll(/<id>([^<]+)<\/id>/g)].map((match) => match[1]!).slice(1);

describe("nyhetsstrømmen", () => {
  it("lenker til siden det nye står på, ellers til /nytt", () => {
    const xml = buildNewsFeed([entry({ link: "/sesong/1996" }), entry({ pr: 430 })]);
    expect(xml).toContain('href="https://aafkarkivet.no/sesong/1996"');
    expect(xml.match(/href="https:\/\/aafkarkivet\.no\/nytt"/g)).toHaveLength(2);
  });

  it("holder på adressen når teksten rettes", () => {
    expect(ids(buildNewsFeed([entry()]))).toEqual(ids(buildNewsFeed([entry({ text: "Laguttak for 23 kamper i 1996 lest i Sunnmørsposten." })])));
  });

  it("skiller to linjer fra samme PR", () => {
    expect(ids(buildNewsFeed([entry(), entry({ text: "Målscorere for 9 kamper lagt inn." })]))).toEqual([
      "tag:aafkarkivet.no,2026-12-10:nytt/431-0", "tag:aafkarkivet.no,2026-12-10:nytt/431-1",
    ]);
  });

  it("skjermer tegn som har betydning i XML", () => {
    const xml = buildNewsFeed([entry({ text: "Kamper mot B&W <1970> lagt inn.", thanks: "Kari & Ola" })]);
    expect(xml).toContain("<title>Kamper mot B&amp;W &lt;1970&gt; lagt inn.</title>");
    expect(xml).toContain("<summary>Takk til Kari &amp; Ola.</summary>");
  });

  it("har de nyeste linjene fra arkivet, hver med sin egen adresse", () => {
    const news = loadNews();
    const xml = buildNewsFeed(news);
    expect(ids(xml)).toHaveLength(50);
    expect(new Set(ids(xml)).size).toBe(50);
    expect(xml).toContain(`<updated>${news[0]!.date}T12:00:00Z</updated>`);
  });
});
