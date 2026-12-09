import { describe, expect, it } from "vitest";
import { addMonths, GRANT_MAX_MONTHS, grantEndsAt, grantProSchema } from "./plan-grant";

const at = (iso: string) => new Date(iso);

describe("addMonths", () => {
  it("adds calendar months", () => {
    expect(addMonths(at("2026-12-09T10:00:00Z"), 1).toISOString()).toBe("2027-01-09T10:00:00.000Z");
    expect(addMonths(at("2026-12-09T10:00:00Z"), 12).toISOString()).toBe("2027-12-09T10:00:00.000Z");
    expect(addMonths(at("2026-01-15T00:00:00Z"), 6).toISOString()).toBe("2026-07-15T00:00:00.000Z");
  });

  it("moves a day that does not exist to the last day of the month", () => {
    expect(addMonths(at("2026-01-31T08:00:00Z"), 1).toISOString()).toBe("2026-02-28T08:00:00.000Z");
    expect(addMonths(at("2027-12-31T08:00:00Z"), 2).toISOString()).toBe("2028-02-29T08:00:00.000Z");
    expect(addMonths(at("2026-08-31T08:00:00Z"), 1).toISOString()).toBe("2026-09-30T08:00:00.000Z");
  });

  it("does not change the date it is given", () => {
    const start = at("2026-05-31T00:00:00Z");
    addMonths(start, 1);
    expect(start.toISOString()).toBe("2026-05-31T00:00:00.000Z");
  });
});

describe("grantEndsAt", () => {
  const now = at("2026-12-09T10:00:00Z");

  it("counts from now when there is no running grant", () => {
    expect(grantEndsAt(now, null, 3).toISOString()).toBe("2027-03-09T10:00:00.000Z");
  });

  it("counts from now when the last grant already ended", () => {
    expect(grantEndsAt(now, at("2026-11-01T00:00:00Z"), 1).toISOString()).toBe("2027-01-09T10:00:00.000Z");
  });

  it("adds to the time left on a running grant", () => {
    expect(grantEndsAt(now, at("2027-01-06T00:00:00Z"), 1).toISOString()).toBe("2027-02-06T00:00:00.000Z");
  });
});

describe("grantProSchema", () => {
  it("accepts whole months and a short reason", () => {
    expect(grantProSchema.parse({ months: 3, reason: "  Beta tester  " })).toEqual({ months: 3, reason: "Beta tester" });
  });

  it("refuses too many or part months, and a missing or huge reason", () => {
    expect(grantProSchema.safeParse({ months: GRANT_MAX_MONTHS + 1, reason: "Partner" }).success).toBe(false);
    expect(grantProSchema.safeParse({ months: 0, reason: "Partner" }).success).toBe(false);
    expect(grantProSchema.safeParse({ months: 1.5, reason: "Partner" }).success).toBe(false);
    expect(grantProSchema.safeParse({ months: 1, reason: "  " }).success).toBe(false);
    expect(grantProSchema.safeParse({ months: 1, reason: "x".repeat(201) }).success).toBe(false);
    expect(grantProSchema.safeParse({ months: "3", reason: "Partner" }).success).toBe(false);
  });
});
