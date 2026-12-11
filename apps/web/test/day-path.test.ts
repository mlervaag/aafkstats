import { describe, expect, it } from "vitest";
import { allMonthDays, dayPath, daySlug, isoForMonthDay, parseDaySlug } from "../lib/day-path.js";

describe("adressen til «På denne dagen»", () => {
  it("skriver datoen med ord og leser den tilbake", () => {
    expect(daySlug("12-11")).toBe("11-desember");
    expect(dayPath("02-01")).toBe("/pa-denne-dagen/1-februar");
    expect(parseDaySlug("11-desember")).toBe("12-11");
    for (const monthDay of allMonthDays()) expect(parseDaySlug(daySlug(monthDay))).toBe(monthDay);
  });

  it("har alle årets 366 datoer", () => {
    expect(allMonthDays()).toHaveLength(366);
  });

  it("avviser datoer som ikke finnes", () => {
    for (const slug of ["31-april", "30-februar", "0-mai", "11-desembe", "12-11", "11-Desember"]) {
      expect(parseDaySlug(slug)).toBeNull();
    }
  });

  it("legger 29. februar i siste skuddår", () => {
    expect(isoForMonthDay("02-29", "2026-12-11")).toBe("2024-02-29");
    expect(isoForMonthDay("12-11", "2026-12-11")).toBe("2026-12-11");
  });
});
