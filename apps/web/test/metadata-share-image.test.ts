import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { OWN_SHARE_IMAGE, pageMetadata } from "../lib/metadata";

const APP = join(import.meta.dirname, "..", "app");

/** Mappene under app/ som har sitt eget delingskort, som eksempeladresser. */
function routesWithOwnImage(dir = APP): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...routesWithOwnImage(path));
    else if (name === "opengraph-image.tsx" && dir !== APP) {
      found.push("/" + relative(APP, dir).replace(/\[[^\]]+\]/g, "eksempel"));
    }
  }
  return found;
}

describe("delingsbildet i pageMetadata", () => {
  it("holder forsidebildet unna hver side som tegner sitt eget kort", () => {
    const routes = routesWithOwnImage();
    expect(routes.length).toBeGreaterThan(5);
    for (const route of routes) expect(OWN_SHARE_IMAGE.test(route), route).toBe(true);
  });

  it("gir faste sider og registre forsidebildet", () => {
    for (const path of ["/om", "/rekorder", "/trenere", "/personer", "/etterlyst", "/kilder/aafk-medlemsblad"]) {
      const meta = pageMetadata("Tittel", "Beskrivelse", path);
      expect(meta.openGraph.images?.[0]?.url, path).toBe("/opengraph-image");
    }
  });

  it("setter ikke bilde der siden har eget kort", () => {
    const meta = pageMetadata("Tittel", "Beskrivelse", "/kamp/2009-11-08-aalesunds-fk-molde-fk");
    expect("images" in meta.openGraph).toBe(false);
  });
});
