import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MatchNewspaperArticles } from "../components/MatchNewspaperArticles";

// Next setter inn React selv i serverkomponentene. Vitest gjør ikke det.
vi.stubGlobal("React", React);

const facsimile = { publisher: "Sunnmørsposten", date: "2009-11-09", url: "https://www.nb.no/items/abc?page=1" };
const online = { publisher: "Sunnmørsposten", title: "Sprakk på hjemmebane", date: "2026-04-07", url: "https://www.smp.no/sport/l/XMMKz7/sak" };

describe("avisartiklene på kampsiden", () => {
  it("sier at saken på nett kan kreve abonnement, og lar avisa se hvor leseren kom fra", () => {
    const html = renderToStaticMarkup(createElement(MatchNewspaperArticles, { articles: [online] }));
    expect(html).toContain("Les om kampen i Sunnmørsposten");
    expect(html).toContain("Saken åpnes på smp.no og kan kreve abonnement.");
    expect(html).toContain("Les på smp.no");
    expect(html).toContain('rel="noopener"');
    expect(html).toContain('data-track-onward="newspaper-online"');
    expect(html).not.toContain("Nasjonalbiblioteket");
  });

  it("beholder teksten om faksimiler når det bare er slike", () => {
    const html = renderToStaticMarkup(createElement(MatchNewspaperArticles, { articles: [facsimile] }));
    expect(html).toContain("Faksimilen åpnes hos Nasjonalbiblioteket.");
    expect(html).toContain('data-track-onward="newspaper"');
    expect(html).not.toContain("smp.no");
  });

  it("skiller lenkene når kampen har begge deler", () => {
    const html = renderToStaticMarkup(createElement(MatchNewspaperArticles, { articles: [facsimile, online] }));
    expect(html).toContain("Artikler om kampen i Sunnmørsposten");
    expect(html).toContain("Åpne faksimilen");
    expect(html).toContain("Les på smp.no");
  });
});
