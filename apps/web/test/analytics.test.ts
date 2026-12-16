import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pageTypeOf } from "@/lib/analytics";
import { DETAILS_BLOCKS, ONWARD_BLOCKS } from "@/lib/analytics-attrs";

describe("pageTypeOf", () => {
  it("gir sidetypen for enkeltsider", () => {
    expect(pageTypeOf("/")).toBe("home");
    expect(pageTypeOf("/kamp/1975-05-04-aalesunds-fk-molde-fk")).toBe("match");
    expect(pageTypeOf("/personer/tor-hogne-aaroy")).toBe("person");
    expect(pageTypeOf("/personer/tor-hogne-aaroy/fakta/flest-mal-i-en-kamp")).toBe("fact");
    expect(pageTypeOf("/sesong/2007")).toBe("season");
    expect(pageTypeOf("/motstander/molde-fk")).toBe("opponent");
    expect(pageTypeOf("/kilder/smp-1920-09-13")).toBe("source");
    expect(pageTypeOf("/historier/uka-etter-skarbovik")).toBe("story");
    expect(pageTypeOf("/rekorder/flest-mal")).toBe("record");
    expect(pageTypeOf("/pa-denne-dagen/11-08")).toBe("day");
    expect(pageTypeOf("/etterlyst/ask-1")).toBe("wanted");
    expect(pageTypeOf("/nytt")).toBe("news");
    expect(pageTypeOf("/historie")).toBe("history");
  });

  it("skiller oversikter fra enkeltsider og ser bort fra spørring og anker", () => {
    expect(pageTypeOf("/personer")).toBe("other");
    expect(pageTypeOf("/kilder?q=1972")).toBe("other");
    expect(pageTypeOf("/sesong/2007#troppen")).toBe("season");
    expect(pageTypeOf("/ukjent/side")).toBe("other");
  });
});

/** Alle .tsx-filer i appen, for å se hvilke merker som faktisk er i bruk. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith(".tsx") ? [readFileSync(path, "utf8")] : [];
  });
}

describe("merkene for blokker og videre-lenker", () => {
  const code = [join(__dirname, "../app"), join(__dirname, "../components")].flatMap(sources).join("\n");

  // Et merke som står i lista men aldri brukes, er en hendelse som aldri kommer.
  // Da tror vi at ingen bruker blokken, når den i virkeligheten ikke telles.
  it.each(DETAILS_BLOCKS)("blokken %s er merket et sted", (block) => {
    expect(code).toContain(`trackDetails("${block}")`);
  });

  it.each(ONWARD_BLOCKS)("videre-lenkene %s er merket et sted", (block) => {
    expect(code).toContain(`trackOnward("${block}")`);
  });
});
