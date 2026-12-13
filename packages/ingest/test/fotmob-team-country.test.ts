import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/http.js", () => ({ fetchJson: vi.fn(), fetchText: vi.fn() }));

const { fetchJson, fetchText } = await import("../src/http.js");
const { fetchFotmobTeamCountry } = await import("../src/adapters/fotmob.js");
const { resetFallbackWarning } = await import("../src/adapters/fotmob-pages.js");

const page = (props: unknown) =>
  `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: props } })}</script></html>`;

const denied = () => vi.mocked(fetchJson).mockRejectedValue(
  new Error("401 Unauthorized for https://www.fotmob.com/api/data/teams?id=8476"),
);

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  resetFallbackWarning();
});

/**
 * 2026-12-13 hadde etter-kamp lest både kampen og tabellen fra de offentlige
 * sidene, og stoppet så på lag-oppslaget for landkode, som ikke hadde reserven.
 */
describe("landkoden når FotMob-API-et nekter tilgang", () => {
  it("leser lagprofilen fra lagsiden, der den ligger under fallback", async () => {
    denied();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchText).mockResolvedValue(page({ fallback: { "team-8476": { details: { country: "DEN" } } } }));

    expect(await fetchFotmobTeamCountry("8476")).toBe("DK");
    expect(fetchText).toHaveBeenCalledWith("https://www.fotmob.com/teams/8476", {});
  });

  it("sier fra seg framfor å gjette når lagsiden ikke har profilen", async () => {
    denied();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchText).mockResolvedValue(page({ fallback: { "team-1": { details: { country: "NOR" } } } }));

    expect(await fetchFotmobTeamCountry("8476")).toBeUndefined();
  });

  it("skjuler ikke andre feil enn 401 og 403", async () => {
    vi.mocked(fetchJson).mockRejectedValue(new Error("404 Not Found for https://www.fotmob.com/api/data/teams?id=8476"));

    await expect(fetchFotmobTeamCountry("8476")).rejects.toThrow(/^404 /);
    expect(fetchText).not.toHaveBeenCalled();
  });
});
