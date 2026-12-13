import { describe, expect, it } from "vitest";
import { season } from "../src/entities.js";

const base = { year: 1963, competitionId: "forstedivisjon" };

describe("reportedAverageHomeAttendance", () => {
  it("godtas med en kilde som oppgir feltet", () => {
    const parsed = season.safeParse({
      ...base,
      reportedAverageHomeAttendance: 3171,
      sources: [{ sourceId: "tango-siden-1914-2013-806b", page: "345", fields: ["reportedAverageHomeAttendance"] }],
    });
    expect(parsed.success).toBe(true);
  });

  it("avvises uten kilde for feltet", () => {
    const parsed = season.safeParse({ ...base, reportedAverageHomeAttendance: 3171 });
    expect(parsed.success).toBe(false);
  });
});
