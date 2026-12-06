import { describe, expect, it } from "vitest";
import { isProReport, isReportKind, isStockKind, kindFromSlug, MONEY_REPORT_KINDS, REPORT_KINDS, REPORT_KIND_INFO, slugOf, STOCK_REPORT_KINDS } from "./report-kinds";
import { chipOf, chipPeriod, MAX_REPORT_DAYS, parseReportRequest, periodShape, reportQuery, requestOf } from "./report-params";

const TODAY = "2026-11-14";

describe("which report an address names", () => {
  it("knows the slugs of the 16 reports and which 12 are Pro", () => {
    expect(REPORT_KINDS).toHaveLength(16);
    expect(MONEY_REPORT_KINDS).toHaveLength(8);
    expect(STOCK_REPORT_KINDS).toHaveLength(8);
    expect(kindFromSlug("real-profit")).toBe("real_profit");
    expect(kindFromSlug("profit-and-loss")).toBe("pnl");
    expect(kindFromSlug("year-end")).toBe("year_end");
    expect(kindFromSlug("nope")).toBeNull();
    expect(isReportKind("bank")).toBe(true);
    expect(isReportKind("stock")).toBe(false);
    expect(isReportKind(5)).toBe(false);
    expect(REPORT_KINDS.filter(isProReport)).toEqual(["pnl", "bank", "products", "year_end", ...STOCK_REPORT_KINDS]);
    expect(kindFromSlug("slow-moving-stock")).toBe("stock_slow");
    expect(kindFromSlug("stock-count-report")).toBe("stock_count");
    expect(REPORT_KINDS.filter(isStockKind)).toEqual([...STOCK_REPORT_KINDS]);
  });

  it("gives every report its own slug and switch, free reports first", () => {
    const slugs = REPORT_KINDS.map(slugOf);
    expect(new Set(slugs).size).toBe(16);
    // The 8 money reports have a switch each; the 8 stock reports share one.
    expect(new Set(REPORT_KINDS.map((kind) => REPORT_KIND_INFO[kind].switchKey)).size).toBe(9);
    expect(new Set(STOCK_REPORT_KINDS.map((kind) => REPORT_KIND_INFO[kind].switchKey))).toEqual(new Set(["stock_reports"]));
    expect(REPORT_KINDS.filter((kind) => REPORT_KIND_INFO[kind].plan === "free")).toEqual([
      "daily",
      "monthly",
      "expenses",
      "real_profit",
    ]);
  });
});

describe("the period of a report", () => {
  it("opens the Daily report on today and a chosen day", () => {
    expect(parseReportRequest("daily", {}, TODAY).period).toEqual({ start: TODAY, end: TODAY });
    expect(parseReportRequest("daily", { date: "2026-11-03" }, TODAY).period).toEqual({ start: "2026-11-03", end: "2026-11-03" });
    expect(parseReportRequest("daily", { date: "2026-02-30" }, TODAY).date).toBe(TODAY);
    expect(parseReportRequest("daily", { date: "yesterday" }, TODAY).date).toBe(TODAY);
  });

  it("opens the Monthly report on this month and a chosen month", () => {
    expect(parseReportRequest("monthly", {}, TODAY).period).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(parseReportRequest("monthly", { month: "2026-10" }, TODAY).period).toEqual({ start: "2026-10-01", end: "2026-10-31" });
    expect(parseReportRequest("monthly", { month: "2026-13" }, TODAY).month).toBe("2026-11");
  });

  it("opens the others on this month, or on the range in the address", () => {
    expect(parseReportRequest("expenses", {}, TODAY).period).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(parseReportRequest("real_profit", { from: "2026-04-01", to: "2026-04-30" }, TODAY).period).toEqual({
      start: "2026-04-01",
      end: "2026-04-30",
    });
  });

  it("turns a reversed range round and refuses a broken or huge one", () => {
    expect(parseReportRequest("expenses", { from: "2026-04-30", to: "2026-04-01" }, TODAY).period).toEqual({
      start: "2026-04-01",
      end: "2026-04-30",
    });
    const fallback = { start: "2026-11-01", end: "2026-11-30" };
    expect(parseReportRequest("expenses", { from: "2026-04-01" }, TODAY).period).toEqual(fallback);
    expect(parseReportRequest("expenses", { from: "abc", to: "2026-04-01" }, TODAY).period).toEqual(fallback);
    expect(parseReportRequest("expenses", { from: "2000-01-01", to: "2026-11-14" }, TODAY).period).toEqual(fallback);
    expect(MAX_REPORT_DAYS).toBe(731);
  });

  it("takes the first value when an address repeats a parameter", () => {
    expect(parseReportRequest("monthly", { month: ["2026-09", "2026-10"] }, TODAY).month).toBe("2026-09");
  });

  it("writes the query text of a request so a link opens the same report", () => {
    expect(reportQuery(parseReportRequest("daily", { date: "2026-11-03" }, TODAY))).toBe("date=2026-11-03");
    expect(reportQuery(parseReportRequest("monthly", { month: "2026-10" }, TODAY))).toBe("month=2026-10");
    expect(reportQuery(parseReportRequest("expenses", { from: "2026-04-01", to: "2026-04-30" }, TODAY))).toBe(
      "from=2026-04-01&to=2026-04-30",
    );
  });
});

describe("period chips", () => {
  it("gives the days each chip stands for", () => {
    expect(chipPeriod("today", TODAY)).toEqual({ start: TODAY, end: TODAY });
    expect(chipPeriod("thisMonth", TODAY)).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(chipPeriod("lastMonth", TODAY)).toEqual({ start: "2026-10-01", end: "2026-10-31" });
    expect(chipPeriod("thisYear", TODAY)).toEqual({ start: "2026-01-01", end: TODAY });
  });

  it("goes back across a year end", () => {
    expect(chipPeriod("lastMonth", "2027-01-05")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("shows the chip that matches the period, if any", () => {
    expect(chipOf({ start: "2026-11-01", end: "2026-11-30" }, TODAY)).toBe("thisMonth");
    expect(chipOf({ start: "2026-10-01", end: "2026-10-31" }, TODAY)).toBe("lastMonth");
    expect(chipOf({ start: "2026-11-02", end: "2026-11-09" }, TODAY)).toBeNull();
  });

  it("tells a day, a month and a run of days apart", () => {
    expect(periodShape({ start: "2026-11-14", end: "2026-11-14" })).toBe("day");
    expect(periodShape({ start: "2026-11-01", end: "2026-11-30" })).toBe("month");
    expect(periodShape({ start: "2026-11-01", end: "2026-11-29" })).toBe("range");
  });
});

describe("the Pro reports' choices", () => {
  const SRI_LANKA = { yearStartMonth: 4 };

  it("opens the Profit & Loss on this month, with no comparison unless asked", () => {
    const request = parseReportRequest("pnl", {}, TODAY, SRI_LANKA);
    expect(request.period).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(request.compare).toBe("none");
    expect(parseReportRequest("pnl", { compare: "before" }, TODAY).compare).toBe("before");
    expect(parseReportRequest("pnl", { compare: "year" }, TODAY).compare).toBe("year");
    expect(parseReportRequest("pnl", { compare: "tomorrow" }, TODAY).compare).toBe("none");
  });

  it("opens the Product report on this month or a range", () => {
    expect(parseReportRequest("products", { from: "2026-10-01", to: "2026-10-31" }, TODAY).period).toEqual({ start: "2026-10-01", end: "2026-10-31" });
  });

  it("opens the Bank-ready report on the last 6 complete months, or 12", () => {
    expect(parseReportRequest("bank", {}, TODAY).period).toEqual({ start: "2026-05-01", end: "2026-10-31" });
    expect(parseReportRequest("bank", {}, TODAY).months).toBe(6);
    expect(parseReportRequest("bank", { months: "12" }, TODAY)).toMatchObject({ months: 12, period: { start: "2025-11-01", end: "2026-10-31" } });
    // any other number falls back to 6
    expect(parseReportRequest("bank", { months: "7" }, TODAY).months).toBe(6);
    expect(parseReportRequest("bank", { months: "abc" }, TODAY).months).toBe(6);
  });

  it("opens the Year-end report on the tax year that holds today, or a chosen one", () => {
    // Sri Lanka: 1 April to 31 March; November 2026 is in 2026/27
    expect(parseReportRequest("year_end", {}, TODAY, SRI_LANKA)).toMatchObject({ year: 2026, period: { start: "2026-04-01", end: "2027-03-31" } });
    expect(parseReportRequest("year_end", { year: "2025" }, TODAY, SRI_LANKA).period).toEqual({ start: "2025-04-01", end: "2026-03-31" });
    // January in a April-start year belongs to the year that began the April before
    expect(parseReportRequest("year_end", {}, "2027-01-10", SRI_LANKA).year).toBe(2026);
    // a calendar-year shop
    expect(parseReportRequest("year_end", {}, TODAY).period).toEqual({ start: "2026-01-01", end: "2026-12-31" });
  });

  it("ignores a year that makes no sense", () => {
    expect(parseReportRequest("year_end", { year: "1850" }, TODAY, SRI_LANKA).year).toBe(2026);
    expect(parseReportRequest("year_end", { year: "x" }, TODAY, SRI_LANKA).year).toBe(2026);
    expect(parseReportRequest("year_end", { year: "2026.5" }, TODAY, SRI_LANKA).year).toBe(2026);
  });

  it("writes only what each report needs into its link", () => {
    expect(reportQuery(parseReportRequest("pnl", { from: "2026-04-01", to: "2026-04-30", compare: "year" }, TODAY))).toBe("from=2026-04-01&to=2026-04-30&compare=year");
    expect(reportQuery(parseReportRequest("pnl", { from: "2026-04-01", to: "2026-04-30" }, TODAY))).toBe("from=2026-04-01&to=2026-04-30");
    expect(reportQuery(parseReportRequest("products", {}, TODAY))).toBe("from=2026-11-01&to=2026-11-30");
    expect(reportQuery(parseReportRequest("bank", { months: "12" }, TODAY))).toBe("months=12");
    expect(reportQuery(parseReportRequest("year_end", { year: "2025" }, TODAY, SRI_LANKA))).toBe("year=2025");
  });

  it("reopens a report that was made: a bank report keeps its months, a year-end its tax year", () => {
    expect(reportQuery(requestOf("bank", { start: "2025-11-01", end: "2026-10-31" }))).toBe("months=12");
    expect(reportQuery(requestOf("bank", { start: "2026-05-01", end: "2026-10-31" }))).toBe("months=6");
    expect(reportQuery(requestOf("year_end", { start: "2026-04-01", end: "2027-03-31" }))).toBe("year=2026");
    expect(reportQuery(requestOf("monthly", { start: "2026-10-01", end: "2026-10-31" }))).toBe("month=2026-10");
    expect(reportQuery(requestOf("daily", { start: "2026-11-03", end: "2026-11-03" }))).toBe("date=2026-11-03");
    expect(reportQuery(requestOf("expenses", { start: "2026-04-01", end: "2026-04-30" }))).toBe("from=2026-04-01&to=2026-04-30");
  });
});

describe("the stock reports' choices", () => {
  const PRODUCT = "11111111-1111-4111-8111-111111111111";
  const SUPPLIER = "22222222-2222-4222-8222-222222222222";

  it("opens stock on hand and a count on today, or on a chosen day", () => {
    expect(parseReportRequest("stock_on_hand", {}, TODAY)).toMatchObject({ date: TODAY, period: { start: TODAY, end: TODAY } });
    expect(parseReportRequest("stock_on_hand", { date: "2026-10-31" }, TODAY).period).toEqual({ start: "2026-10-31", end: "2026-10-31" });
    expect(parseReportRequest("stock_count", { date: "2026-10-31" }, TODAY).date).toBe("2026-10-31");
    expect(parseReportRequest("stock_count", { date: "not a day" }, TODAY).date).toBe(TODAY);
  });

  it("opens slow-moving stock on 60 days and expiry on 30, and only 30, 60 or 90 are allowed", () => {
    expect(parseReportRequest("stock_slow", {}, TODAY)).toMatchObject({ days: 60, period: { start: "2026-09-15", end: TODAY } });
    expect(parseReportRequest("stock_expiry", {}, TODAY)).toMatchObject({ days: 30, period: { start: TODAY, end: "2026-12-14" } });
    expect(parseReportRequest("stock_slow", { days: "90" }, TODAY).days).toBe(90);
    expect(parseReportRequest("stock_slow", { days: "45" }, TODAY).days).toBe(60);
    expect(parseReportRequest("stock_expiry", { days: "x" }, TODAY).days).toBe(30);
  });

  it("opens the others on this month, or on the range in the address", () => {
    for (const kind of ["stock_movement", "stock_purchases", "stock_batch_profit", "stock_losses"] as const) {
      expect(parseReportRequest(kind, {}, TODAY).period).toEqual({ start: "2026-11-01", end: "2026-11-30" });
      expect(parseReportRequest(kind, { from: "2026-10-01", to: "2026-10-15" }, TODAY).period).toEqual({ start: "2026-10-01", end: "2026-10-15" });
    }
  });

  it("reads the history filters for the movement report only", () => {
    const search = { kind: "sale", reason: "damaged", product: PRODUCT, supplier: SUPPLIER };
    expect(parseReportRequest("stock_movement", search, TODAY).filters).toEqual({ kind: "sale", reason: "damaged", product: PRODUCT, supplier: SUPPLIER });
    expect(parseReportRequest("stock_purchases", search, TODAY).filters).toEqual({ kind: null, reason: null, product: null, supplier: null });
    // anything unknown is ignored
    expect(parseReportRequest("stock_movement", { kind: "steal", product: "urea" }, TODAY).filters).toEqual({ kind: null, reason: null, product: null, supplier: null });
  });

  it("writes only what each stock report needs into its link", () => {
    expect(reportQuery(parseReportRequest("stock_on_hand", { date: "2026-10-31" }, TODAY))).toBe("date=2026-10-31");
    expect(reportQuery(parseReportRequest("stock_count", {}, TODAY))).toBe(`date=${TODAY}`);
    expect(reportQuery(parseReportRequest("stock_slow", { days: "90" }, TODAY))).toBe("days=90");
    expect(reportQuery(parseReportRequest("stock_expiry", {}, TODAY))).toBe("days=30");
    expect(reportQuery(parseReportRequest("stock_purchases", {}, TODAY))).toBe("from=2026-11-01&to=2026-11-30");
    expect(reportQuery(parseReportRequest("stock_movement", { kind: "sale", product: PRODUCT }, TODAY))).toBe(`from=2026-11-01&to=2026-11-30&product=${PRODUCT}&kind=sale`);
  });

  it("reopens a stock report that was made on the same days", () => {
    expect(reportQuery(requestOf("stock_on_hand", { start: "2026-10-31", end: "2026-10-31" }))).toBe("date=2026-10-31");
    expect(reportQuery(requestOf("stock_slow", { start: "2026-08-16", end: "2026-11-14" }))).toBe("days=90");
    expect(reportQuery(requestOf("stock_expiry", { start: "2026-11-14", end: "2026-12-14" }))).toBe("days=30");
    expect(reportQuery(requestOf("stock_losses", { start: "2026-10-01", end: "2026-10-31" }))).toBe("from=2026-10-01&to=2026-10-31");
  });
});
