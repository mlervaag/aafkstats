import { existsSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/**
 * Finnes denne stien i arkivet?
 *
 * Brukes av testene for lenker som skrives for hånd (Nytt i arkivet). En
 * kamp-ID eller personside som endres i data/, ville ellers gitt en død lenke
 * ingen merket før en leser trykket på den. Ankeret etter # sjekkes ikke:
 * det hører til siden, ikke til dataene.
 */
export function archivePathExists(db: DatabaseSync, path: string, appDir: string): boolean {
  const [route] = path.split("#");
  const segments = route!.split("/").filter(Boolean);
  if (segments.length === 0) return true;
  const [kind, id, ...rest] = segments;
  if (rest.length > 0) return false;
  const one = (sql: string, value: string | number) => db.prepare(sql).get(value) !== undefined;
  if (id === undefined) return existsSync(join(appDir, kind!, "page.tsx"));
  switch (kind) {
    case "sesong":
      return /^\d{4}$/.test(id) && one("select 1 from matches where season = ?", Number(id));
    case "kamp":
      return one("select 1 from matches where match_id = ?", id);
    case "personer":
      return one("select 1 from people where id = ?", id);
    case "motstander":
      return one("select 1 from opponents where opponent_club_id = ?", id);
    case "kilder":
      return one("select 1 from sources where id = ?", id);
    default:
      return false;
  }
}
