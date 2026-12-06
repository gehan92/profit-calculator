import { describe, expect, it } from "vitest";
import {
  changePct,
  isWholeMonth,
  lastDayOfMonth,
  lastFullMonths,
  monthOrDefault,
  monthPeriod,
  monthsOfPeriod,
  periodDays,
  previousMonth,
  previousPeriod,
  sameDayLastWeek,
  sameDaysLastYear,
  sameMonthLastYear,
  taxYearOf,
  yearLabel,
} from "./report-periods";

describe("months", () => {
  it("gives the first and last day of a month, leap years included", () => {
    expect(monthPeriod("2026-11")).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(lastDayOfMonth("2026-12")).toBe("2026-12-31");
    expect(lastDayOfMonth("2028-02")).toBe("2028-02-29");
    expect(lastDayOfMonth("2027-02")).toBe("2027-02-28");
  });

  it("knows a whole month from a part of one", () => {
    expect(isWholeMonth({ start: "2026-11-01", end: "2026-11-30" })).toBe(true);
    expect(isWholeMonth({ start: "2026-11-01", end: "2026-11-29" })).toBe(false);
    expect(isWholeMonth({ start: "2026-11-02", end: "2026-11-30" })).toBe(false);
    expect(isWholeMonth({ start: "2026-11-01", end: "2026-12-31" })).toBe(false);
  });

  it("counts the days of a period, both ends included", () => {
    expect(periodDays({ start: "2026-11-14", end: "2026-11-14" })).toBe(1);
    expect(periodDays(monthPeriod("2026-11"))).toBe(30);
    expect(periodDays({ start: "2026-04-01", end: "2027-03-31" })).toBe(365);
  });

  it("goes back one month and one year across a year end", () => {
    expect(previousMonth("2026-11")).toBe("2026-10");
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(sameMonthLastYear("2026-11")).toBe("2025-11");
  });

  it("lists the complete months before today, oldest first", () => {
    expect(lastFullMonths("2026-12-06", 6)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(lastFullMonths("2026-01-31", 3)).toEqual(["2025-10", "2025-11", "2025-12"]);
    expect(lastFullMonths("2026-12-06", 12)).toHaveLength(12);
    expect(lastFullMonths("2026-12-06", 12)[0]).toBe("2025-12");
  });

  it("reads a month from the address or falls back", () => {
    expect(monthOrDefault("2026-10", "2026-11")).toBe("2026-10");
    expect(monthOrDefault("2026-13", "2026-11")).toBe("2026-11");
    expect(monthOrDefault(undefined, "2026-11")).toBe("2026-11");
  });
});

describe("the period before", () => {
  it("for a whole month is the month before, however long it was", () => {
    expect(previousPeriod(monthPeriod("2026-03"))).toEqual(monthPeriod("2026-02"));
    expect(previousPeriod(monthPeriod("2026-01"))).toEqual(monthPeriod("2025-12"));
  });

  it("for any other period is the same number of days just before it", () => {
    expect(previousPeriod({ start: "2026-11-10", end: "2026-11-16" })).toEqual({ start: "2026-11-03", end: "2026-11-09" });
    expect(previousPeriod({ start: "2026-11-14", end: "2026-11-14" })).toEqual({ start: "2026-11-13", end: "2026-11-13" });
  });

  it("the same day last week keeps the weekday", () => {
    expect(sameDayLastWeek("2026-11-14")).toBe("2026-11-07");
    expect(sameDayLastWeek("2026-03-02")).toBe("2026-02-23");
  });
});

describe("tax years", () => {
  it("Sri Lanka's year runs 1 April to 31 March", () => {
    expect(taxYearOf("2026-11-14", 4)).toEqual({ startYear: 2026, period: { start: "2026-04-01", end: "2027-03-31" } });
    expect(taxYearOf("2027-02-10", 4)).toEqual({ startYear: 2026, period: { start: "2026-04-01", end: "2027-03-31" } });
    expect(taxYearOf("2026-04-01", 4).startYear).toBe(2026);
    expect(taxYearOf("2026-03-31", 4)).toEqual({ startYear: 2025, period: { start: "2025-04-01", end: "2026-03-31" } });
  });

  it("a year that starts in January is the calendar year", () => {
    expect(taxYearOf("2026-11-14", 1)).toEqual({ startYear: 2026, period: { start: "2026-01-01", end: "2026-12-31" } });
    expect(taxYearOf("2026-01-01", 1).startYear).toBe(2026);
  });

  it("works for other start months too (a July year)", () => {
    expect(taxYearOf("2026-06-30", 7).period).toEqual({ start: "2025-07-01", end: "2026-06-30" });
    expect(taxYearOf("2026-07-01", 7).period).toEqual({ start: "2026-07-01", end: "2027-06-30" });
  });

  it("is labelled 2026/27 or just 2026", () => {
    expect(yearLabel(2026, 4)).toBe("2026/27");
    expect(yearLabel(2099, 4)).toBe("2099/00");
    expect(yearLabel(2026, 1)).toBe("2026");
  });
});

describe("percent change", () => {
  it("is how much more or less, in percent of the earlier number", () => {
    expect(changePct(110, 100)).toBeCloseTo(10);
    expect(changePct(90, 100)).toBeCloseTo(-10);
    expect(changePct(72_000, 64_286)).toBeCloseTo(12, 0);
    expect(changePct(0, 100)).toBe(-100);
  });

  it("says nothing when there is nothing to compare with", () => {
    expect(changePct(5, 0)).toBeNull();
    expect(changePct(0, 0)).toBeNull();
  });

  it("compares with the size of a loss, so a smaller loss is an improvement", () => {
    expect(changePct(-50, -100)).toBeCloseTo(50);
    expect(changePct(-150, -100)).toBeCloseTo(-50);
    expect(changePct(20, -100)).toBeCloseTo(120);
  });
});

describe("the same days a year earlier", () => {
  it("moves a month and a range back one year", () => {
    expect(sameDaysLastYear({ start: "2026-11-01", end: "2026-11-30" })).toEqual({ start: "2025-11-01", end: "2025-11-30" });
    expect(sameDaysLastYear({ start: "2026-04-01", end: "2027-03-31" })).toEqual({ start: "2025-04-01", end: "2026-03-31" });
  });

  it("turns 29 February into 28 February", () => {
    expect(sameDaysLastYear({ start: "2028-02-01", end: "2028-02-29" })).toEqual({ start: "2027-02-01", end: "2027-02-28" });
  });
});

describe("the months of a period", () => {
  it("lists every month it touches, oldest first", () => {
    expect(monthsOfPeriod({ start: "2026-04-01", end: "2027-03-31" })).toHaveLength(12);
    expect(monthsOfPeriod({ start: "2026-04-01", end: "2027-03-31" }).slice(0, 2)).toEqual(["2026-04", "2026-05"]);
    expect(monthsOfPeriod({ start: "2026-04-01", end: "2027-03-31" }).at(-1)).toBe("2027-03");
  });

  it("a period inside one month is that month; a range across New Year crosses the year", () => {
    expect(monthsOfPeriod({ start: "2026-11-05", end: "2026-11-20" })).toEqual(["2026-11"]);
    expect(monthsOfPeriod({ start: "2026-12-20", end: "2027-01-02" })).toEqual(["2026-12", "2027-01"]);
  });
});
