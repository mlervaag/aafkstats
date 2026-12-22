import { describe, expect, it } from "vitest";
import { deadLinks, leaksIn, readPage, visibleTextOf } from "../lib/built-content.js";

describe("kontrollen av de ferdige sidene", () => {
  it("finner ord fra innhøstingen og kolonnenavn", () => {
    expect(leaksIn("Resultatet er ikke løftet til kanonisk kamp.")).toHaveLength(1);
    expect(leaksIn("canonical match was not present")).toHaveLength(1);
    expect(leaksIn("5. mars · penalty_goal · Nasjonalbiblioteket")).toHaveLength(1);
    expect(leaksIn("Tilskuere: undefined")).toHaveLength(1);
  });

  it("lar vanlig tekst være i fred", () => {
    for (const text of [
      "Jan With var formann i 1974.",
      "Kampen ble dømt av Per Kvendset, og kildene er uenige om tilskuertallet.",
      "Laget parkerte bussen.",
      "null grader og null mål",
    ]) expect(leaksIn(text)).toEqual([]);
  });

  it("leser teksten slik leseren ser den", () => {
    const html = '<p>AaFK <!-- -->vant&nbsp;3–1</p><code>penalty_goal</code><script>a_b_c</script><p>https://x.no/en_sak_1</p>';
    expect(visibleTextOf(html).trim()).toBe("AaFK vant 3–1");
  });

  it("melder lenker til sider og ankre som ikke finnes", () => {
    const pages = new Map([
      ["/a", readPage("/a", '<h2 id="topp">A</h2><a href="/b">b</a><a href="/b#mangler">b</a><a href="#topp">opp</a><a class="x" href="/borte?x=1">x</a><a href="/api/v1/meta">api</a><a href="//annet.no">ut</a>')],
      ["/b", readPage("/b", "<h1>B</h1>")],
    ]);
    const dead = deadLinks(pages, (path) => path.startsWith("/api/"));
    expect(dead).toEqual([
      "/a lenker til /b#mangler, men siden har ikke noe med den id-en",
      "/a lenker til /borte?x=1, som ikke finnes",
    ]);
  });
});
