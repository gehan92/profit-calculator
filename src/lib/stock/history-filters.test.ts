import { describe, expect, it } from "vitest";
import { hasHistoryFilters, historyQuery, historyRange, parseHistoryFilters, searchTerm, weekStart } from "./history-filters";

const ID = "3f2b8c1e-5a47-4d0e-9a6b-1c2d3e4f5a6b";

describe("parseHistoryFilters", () => {
  it("starts with everything shown and the first page", () => {
    expect(parseHistoryFilters({})).toEqual({ product: null, kind: null, reason: null, supplier: null, period: null, from: null, to: null, search: "", page: 1 });
  });

  it("reads every choice from the address", () => {
    const filters = parseHistoryFilters({ product: ID, supplier: ID, kind: "adjust", reason: "damaged", period: "custom", from: "2026-12-01", to: "2026-12-05", q: "  urea ", page: "3" });
    expect(filters).toEqual({ product: ID, supplier: ID, kind: "adjust", reason: "damaged", period: "custom", from: "2026-12-01", to: "2026-12-05", search: "urea", page: 3 });
  });

  it("ignores anything it does not know", () => {
    const filters = parseHistoryFilters({ product: "not-an-id", supplier: "x", kind: "steal", reason: "boredom", period: "forever", page: "-4", from: "soon" });
    expect(filters).toEqual(parseHistoryFilters({}));
  });

  it("turns a reversed custom period round and needs both ends", () => {
    expect(parseHistoryFilters({ period: "custom", from: "2026-12-05", to: "2026-12-01" })).toMatchObject({ period: "custom", from: "2026-12-01", to: "2026-12-05" });
    expect(parseHistoryFilters({ period: "custom", from: "2026-12-05" }).period).toBeNull();
  });

  it("uses the first value when a name is repeated, and caps a very long search", () => {
    expect(parseHistoryFilters({ kind: ["sale", "in"] }).kind).toBe("sale");
    expect(parseHistoryFilters({ q: "a".repeat(500) }).search).toHaveLength(60);
  });
});

describe("historyRange", () => {
  it("works out today, this week (Monday to Sunday), this month and a custom run of days", () => {
    // 2026-12-06 is a Sunday.
    expect(historyRange({ period: "today", from: null, to: null }, "2026-12-06")).toEqual({ start: "2026-12-06", end: "2026-12-06" });
    expect(historyRange({ period: "week", from: null, to: null }, "2026-12-06")).toEqual({ start: "2026-11-30", end: "2026-12-06" });
    expect(historyRange({ period: "week", from: null, to: null }, "2026-12-07")).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(historyRange({ period: "month", from: null, to: null }, "2026-02-10")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(historyRange({ period: "custom", from: "2026-12-01", to: "2026-12-03" }, "2026-12-06")).toEqual({ start: "2026-12-01", end: "2026-12-03" });
    expect(historyRange({ period: null, from: null, to: null }, "2026-12-06")).toBeNull();
  });

  it("finds Monday", () => {
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-06")).toBe("2026-11-30");
  });
});

describe("historyQuery", () => {
  it("writes only what narrows the list, and the page only after the first", () => {
    const filters = parseHistoryFilters({ kind: "sale", period: "month", q: "urea 50", page: "2" });
    expect(historyQuery(filters)).toBe("kind=sale&period=month&q=urea+50&page=2");
    expect(historyQuery(filters, { page: 1 })).toBe("kind=sale&period=month&q=urea+50");
    expect(historyQuery(parseHistoryFilters({}))).toBe("");
  });

  it("keeps the days of a custom period, and round-trips through the parser", () => {
    const filters = parseHistoryFilters({ period: "custom", from: "2026-12-01", to: "2026-12-05", product: ID });
    expect(parseHistoryFilters(Object.fromEntries(new URLSearchParams(historyQuery(filters))))).toEqual(filters);
  });
});

describe("hasHistoryFilters", () => {
  it("is false for the plain list (also on a later page) and true once anything narrows it", () => {
    expect(hasHistoryFilters(parseHistoryFilters({ page: "4" }))).toBe(false);
    expect(hasHistoryFilters(parseHistoryFilters({ q: "x" }))).toBe(true);
    expect(hasHistoryFilters(parseHistoryFilters({ period: "today" }))).toBe(true);
  });
});

describe("searchTerm", () => {
  it("keeps letters (also Sinhala and Tamil), digits and a few signs, and drops what could change the filter", () => {
    expect(searchTerm("Urea 50kg")).toBe("Urea 50kg");
    expect(searchTerm("යූරියා")).toBe("යූරියා");
    expect(searchTerm("a%,b(c).d")).toBe("a b c .d");
    expect(searchTerm("INV-2026/17")).toBe("INV-2026/17");
    expect(searchTerm("  ,,  ")).toBe("");
  });
});
