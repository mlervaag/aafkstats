import { describe, expect, it } from "vitest";
import { buildCalendar, foldLine, osloTime, type CalendarMatch } from "@/lib/calendar";

const generatedAt = new Date("2026-12-24T10:00:00Z");
const match = (over: Partial<CalendarMatch> = {}): CalendarMatch => ({
  matchId: "2027-04-11-aalesunds-fk-sandnes-ulf",
  date: "2027-04-11",
  kickoff: "16:30",
  status: "scheduled",
  home: "Aalesund",
  away: "Sandnes Ulf",
  homeScore: null,
  awayScore: null,
  homePens: null,
  awayPens: null,
  competition: "1. divisjon",
  round: 2,
  venue: "Color Line Stadion",
  ...over,
});
/** Brettingen fjernet, slik en kalender leser fila. */
const read = (matches: CalendarMatch[]) => buildCalendar(matches, generatedAt).replaceAll("\r\n ", "").split("\r\n");

describe("terminlista som kalender", () => {
  it("regner norsk avspark om til UTC, sommer og vinter", () => {
    expect(osloTime("2027-04-11", "16:30").toISOString()).toBe("2027-04-11T14:30:00.000Z");
    expect(osloTime("2027-03-07", "18:00").toISOString()).toBe("2027-03-07T17:00:00.000Z");
    // Klokka stilles om natt til 28. mars 2027.
    expect(osloTime("2027-03-28", "17:00").toISOString()).toBe("2027-03-28T15:00:00.000Z");
  });

  it("gir en kamp med avspark to timer", () => {
    const lines = read([match()]);
    expect(lines).toContain("DTSTART:20270411T143000Z");
    expect(lines).toContain("DTEND:20270411T163000Z");
    expect(lines).toContain("SUMMARY:Aalesund – Sandnes Ulf");
    expect(lines).toContain("STATUS:CONFIRMED");
    expect(lines).toContain("UID:2027-04-11-aalesunds-fk-sandnes-ulf@aafkarkivet.no");
  });

  it("lar en kamp uten avspark stå hele dagen, og sier hvorfor", () => {
    const lines = read([match({ kickoff: null, date: "2027-10-31" })]);
    expect(lines).toContain("DTSTART;VALUE=DATE:20271031");
    expect(lines).toContain("DTEND;VALUE=DATE:20271101");
    expect(lines).toContain("STATUS:TENTATIVE");
    expect(lines.find((line) => line.startsWith("DESCRIPTION:"))).toContain("Dag og avspark er ikke endelig satt.");
  });

  it("fører resultatet når kampen er spilt", () => {
    expect(read([match({ status: "played", homeScore: 2, awayScore: 1 })])).toContain("SUMMARY:Aalesund – Sandnes Ulf 2–1");
    expect(read([match({ status: "played", homeScore: 2, awayScore: 2, homePens: 4, awayPens: 2 })]))
      .toContain("SUMMARY:Aalesund – Sandnes Ulf 2–2 (4–2 på straffer)");
  });

  it("skjermer komma, semikolon og linjeskift", () => {
    const lines = read([match({ venue: "Color Line Stadion, Ålesund; bane 1" })]);
    expect(lines).toContain("LOCATION:Color Line Stadion\\, Ålesund\\; bane 1");
    expect(lines.find((line) => line.startsWith("DESCRIPTION:"))).toMatch(/^DESCRIPTION:1\. divisjon\\, runde 2\\nhttps:/);
  });

  it("bretter linjer på 75 oktetter uten å dele en bokstav", () => {
    const line = `SUMMARY:${"ø".repeat(100)}`;
    const folded = foldLine(line).split("\r\n");
    for (const part of folded) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
    expect(folded.map((part, i) => (i === 0 ? part : part.slice(1))).join("")).toBe(line);
  });

  it("avslutter hver linje med CRLF", () => {
    const text = buildCalendar([match()], generatedAt);
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
