import { describe, expect, it, vi } from "vitest";
import { checkRateLimit, clientIp, logQuestion, redactSqlLiterals } from "../lib/rate-limit";

const req = (headers: Record<string, string>) =>
  new Request("https://aafkstats.test/api/chat", { method: "POST", headers });

describe("clientIp", () => {
  it("foretrekker hodene plattformen setter", () => {
    // x-forwarded-for er fri tekst avsenderen kan legge til i. Settes et
    // plattformsatt hode, er det dét som gjelder.
    expect(
      clientIp(req({ "x-forwarded-for": "1.1.1.1", "x-real-ip": "9.9.9.9" })),
    ).toBe("9.9.9.9");
    expect(
      clientIp(req({ "x-forwarded-for": "1.1.1.1", "x-vercel-forwarded-for": "8.8.8.8" })),
    ).toBe("8.8.8.8");
  });

  it("tar siste ledd i x-forwarded-for, ikke første", () => {
    // Siste ledd er lagt på av proxyen nærmest oss. Første er den avsenderen
    // selv kan finne på å sende, og var det vi brukte før.
    expect(clientIp(req({ "x-forwarded-for": "9.9.9.9, 203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("faller tilbake når ingenting finnes", () => {
    expect(clientIp(req({}))).toBe("ukjent");
  });
});

describe("loggredigering", () => {
  it("fjerner tekstverdier som kan stamme fra brukerens spørsmål", () => {
    expect(
      redactSqlLiterals("SELECT * FROM matches WHERE opponent = 'O''Brien' AND season = 2024"),
    ).toBe("SELECT * FROM matches WHERE opponent = '?' AND season = 2024");
  });

  it("logger bufrede tokens, men aldri selve spørsmålet", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    logQuestion({
      question: "Hvem scoret mot Molde?",
      answerLength: 120,
      queries: [],
      durationMs: 4000,
      inputTokens: 550,
      outputTokens: 400,
      cacheReadTokens: 9000,
      cacheWriteTokens: 0,
      provider: "anthropic",
      model: "claude-sonnet-5",
    });
    const line = String(log.mock.calls[0]?.[0]);
    log.mockRestore();
    expect(JSON.parse(line).tokens).toEqual({ inn: 550, ut: 400, cacheLest: 9000, cacheSkrevet: 0 });
    expect(line).not.toContain("Molde");
  });
});

describe("checkRateLimit", () => {
  it("stopper etter grensen for samme avsender", () => {
    const ip = `test-${Math.random()}`;
    const call = () => checkRateLimit(req({ "x-real-ip": ip }));
    const verdicts = Array.from({ length: 12 }, call);
    expect(verdicts.filter((v) => v.allowed).length).toBe(10);
    const blocked = verdicts.at(-1)!;
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("vokser ikke uten grense når avsenderne er nye hver gang", () => {
    // Opprydningen slettet før bare utløpte vinduer. En strøm av nye avsendere
    // ryddet derfor ingenting, og utløste i stedet en full gjennomgang av kartet
    // ved hver eneste forespørsel — med et kart som aldri sluttet å vokse.
    const started = Date.now();
    for (let i = 0; i < 12_000; i++) {
      checkRateLimit(req({ "x-real-ip": `flom-${i}` }));
    }
    // Uten et hardt tak blir dette kvadratisk og bruker mange sekunder.
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("har en egen, romslig fartsgrense for det offentlige API-et", () => {
    const ip = `api-test-${Math.random()}`;
    const call = () => checkRateLimit(req({ "x-real-ip": ip }), "api");
    const verdicts = Array.from({ length: 301 }, call);
    expect(verdicts.slice(0, 300).every((verdict) => verdict.allowed)).toBe(true);
    expect(verdicts[300]?.allowed).toBe(false);
  });
});
