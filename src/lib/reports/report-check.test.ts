import { describe, expect, it } from "vitest";
import { checkFromRow, codeFromAddress } from "./report-check";

const row = (overrides: Record<string, unknown> = {}) => ({
  status: "valid",
  shop: "Kamala Stores",
  kind: "bank",
  period_start: "2026-06-01",
  period_end: "2026-11-30",
  made_at: "2026-12-01T09:00:00Z",
  summary: {
    currency: "LKR",
    months: 6,
    totalIncomeCents: 390_000_000,
    totalRealProfitCents: 43_200_000,
    averageIncomeCents: 65_000_000,
    averageRealProfitCents: 7_200_000,
    marginPct: 11.1,
    daysRecorded: 170,
  },
  ...overrides,
});

describe("the public bank check", () => {
  it("shows a valid code's shop, days and printed totals", () => {
    const check = checkFromRow(row());
    expect(check).toMatchObject({ state: "valid", shop: "Kamala Stores", kind: "bank", period: { start: "2026-06-01", end: "2026-11-30" } });
    expect(check.state === "valid" && check.summary?.totalRealProfitCents).toBe(43_200_000);
  });

  it("says nothing of the numbers for a switched-off or expired code", () => {
    expect(checkFromRow(row({ status: "revoked", summary: null }))).toEqual({ state: "revoked", shop: "Kamala Stores" });
    expect(checkFromRow(row({ status: "expired", summary: null }))).toEqual({ state: "expired", shop: "Kamala Stores" });
  });

  it("does not know a code that has no row, or a state it was not taught", () => {
    expect(checkFromRow(undefined)).toEqual({ state: "unknown" });
    expect(checkFromRow(row({ status: "something-else" }))).toEqual({ state: "unknown" });
  });

  it("keeps a valid code even if its stored totals cannot be read", () => {
    const check = checkFromRow(row({ summary: { currency: "LKR" } }));
    expect(check).toMatchObject({ state: "valid" });
    expect(check.state === "valid" && check.summary).toBeNull();
  });
});

describe("reading a code from the address", () => {
  it("accepts any case and the two halves printed with a space", () => {
    expect(codeFromAddress("abcde2fg3h")).toBe("ABCDE2FG3H");
    expect(codeFromAddress("ABCDE%20FGHIJ")).toBe("ABCDEFGHIJ");
  });

  it("refuses what cannot be a code, without asking the database", () => {
    expect(codeFromAddress("short")).toBeNull();
    expect(codeFromAddress("ABCDE01FGH")).toBeNull();
    expect(codeFromAddress("%E0%A4%A")).toBeNull();
  });
});
