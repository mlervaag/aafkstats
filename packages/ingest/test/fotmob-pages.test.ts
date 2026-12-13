import { afterEach, describe, expect, it, vi } from "vitest";
import { fotmobPageUrl, parsePageProps } from "../src/adapters/fotmob-pages.js";

const page = (props: unknown) =>
  `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: props } })}</script></html>`;

afterEach(() => vi.restoreAllMocks());

describe("FotMob-sidene som reserve", () => {
  it("leser pageProps ut av sidens innebygde data", () => {
    expect(parsePageProps<{ a: number }>(page({ a: 1 }), "https://example.invalid")).toEqual({ a: 1 });
  });

  it("sier fra når siden ikke har sidedata", () => {
    expect(() => parsePageProps("<html></html>", "https://example.invalid")).toThrow(/__NEXT_DATA__/);
  });

  it("bygger sideadressene uten API-stien", () => {
    expect(fotmobPageUrl.league("59", "2026")).toBe("https://www.fotmob.com/leagues/59?season=2026");
    expect(fotmobPageUrl.match("5105066")).toBe("https://www.fotmob.com/match/5105066");
    expect(fotmobPageUrl.team("8476")).toBe("https://www.fotmob.com/teams/8476");
  });
});
