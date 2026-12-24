import { buildNewsFeed } from "@/lib/feed";
import { loadNews } from "@/lib/nytt";

/** Leses fra `content/nytt/`, som bare finnes mens nettstedet bygges. */
export const dynamic = "force-static";

export function GET(): Response {
  return new Response(buildNewsFeed(loadNews()), {
    headers: { "Content-Type": "application/atom+xml; charset=utf-8" },
  });
}
