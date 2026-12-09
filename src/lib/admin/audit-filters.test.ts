import { describe, expect, it } from "vitest";
import { auditQuery, auditRangeToIso, hasAuditFilters, parseAuditFilters } from "./audit-filters";

describe("parseAuditFilters", () => {
  it("reads a real action and a range of real days", () => {
    expect(parseAuditFilters({ action: "user.block", from: "2026-12-01", to: "2026-12-09" })).toEqual({ action: "user.block", from: "2026-12-01", to: "2026-12-09" });
  });

  it("ignores an unknown action and days that are not real dates", () => {
    expect(parseAuditFilters({ action: "user.explode", from: "2026-02-30", to: "yesterday" })).toEqual({ action: null, from: null, to: null });
    expect(parseAuditFilters({ from: "2026-13-01", to: "20261201" })).toEqual({ action: null, from: null, to: null });
    expect(parseAuditFilters({})).toEqual({ action: null, from: null, to: null });
  });

  it("swaps a range typed the wrong way round", () => {
    expect(parseAuditFilters({ from: "2026-12-09", to: "2026-12-01" })).toMatchObject({ from: "2026-12-01", to: "2026-12-09" });
  });

  it("takes the first value when a filter is repeated", () => {
    expect(parseAuditFilters({ action: ["user.delete", "user.block"] }).action).toBe("user.delete");
  });
});

describe("auditRangeToIso", () => {
  it("starts the first day and ends after the last day, in Sri Lanka time", () => {
    // Sri Lanka midnight is 18:30 UTC the evening before.
    expect(auditRangeToIso({ from: "2026-12-01", to: "2026-12-09" })).toEqual({ from: "2026-11-30T18:30:00.000Z", to: "2026-12-09T18:30:00.000Z" });
  });

  it("leaves an end open when a day is missing", () => {
    expect(auditRangeToIso({ from: null, to: null })).toEqual({ from: null, to: null });
    expect(auditRangeToIso({ from: "2026-12-01", to: null }).to).toBeNull();
    expect(auditRangeToIso({ from: null, to: "2026-12-01" }).from).toBeNull();
  });
});

describe("auditQuery and hasAuditFilters", () => {
  it("builds an address query with only what is set", () => {
    expect(auditQuery({ action: null, from: null, to: null })).toBe("");
    expect(auditQuery({ action: "user.block", from: "2026-12-01", to: null }, 2)).toBe("action=user.block&from=2026-12-01&page=2");
  });

  it("knows when a filter is on", () => {
    expect(hasAuditFilters({ action: null, from: null, to: null })).toBe(false);
    expect(hasAuditFilters({ action: null, from: "2026-12-01", to: null })).toBe(true);
  });
});
