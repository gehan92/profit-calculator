import { IntlMessageFormat } from "intl-messageformat";
import { describe, expect, it } from "vitest";
import { createDateLabels, type DatesTranslator } from "@/lib/date-labels";
import { monthPeriod } from "@/lib/report-periods";
import en from "@/messages/en.json";
import {
  buildDailyReport,
  buildExpenseReport,
  buildMonthlyReport,
  buildRealProfitReport,
  EMPTY_TOTALS,
  type CategoryRow,
  type Totals,
} from "./report-model";
import { buildBankReport, buildPnlReport, buildProductsReport, buildYearEndReport, type ProductRow } from "./pro-report-model";
import { shareTextOf, type ShareTranslator } from "./report-share";
import { createReportText } from "./report-text";
import {
  buildStockExpiryReport,
  buildStockLossesReport,
  buildStockOnHandReport,
  buildStockPurchaseReport,
  buildStockSlowReport,
} from "./stock-report-model";

const rs = (n: number) => n * 100;
const totals = (over: Partial<Totals>): Totals => ({ ...EMPTY_TOTALS, ...over });

/** The English messages, so the test reads the sentences a real shop would send. */
function translator(): ShareTranslator {
  // The real message format, so the plural words of the stock messages read as a shop would see them.
  return (key, values = {}) => String(new IntlMessageFormat(en.reports.share[key], "en").format(values));
}

const datesT: DatesTranslator = (key, values = {}) => {
  const node = key.split(".").reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], en.dates);
  return String(node).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
};

const text = createReportText({
  locale: "en",
  currency: "LKR",
  dates: createDateLabels(datesT),
  defaultCategoryName: (key) => key.charAt(0).toUpperCase() + key.slice(1),
});

const entry = { id: "e", type: "income" as const, categoryRef: "sales", amountCents: 1, note: null, createdAt: "2026-11-14T08:00:00Z" };
// The money sign is kept together with its number by a no-break space; compare as plain spaces.
const send = (report: Parameters<typeof shareTextOf>[0]["report"]) =>
  shareTextOf({ report, shop: "Kamala Stores", periodText: "November 2026", t: translator(), text }).replaceAll(" ", " ");

describe("the WhatsApp text", () => {
  it("Daily: the shop, the day, money in and profit with its percent (the spec example)", () => {
    const report = buildDailyReport({
      date: "2026-11-14",
      today: totals({ incomeCents: rs(25_000), cashProfitCents: rs(8_500), costOfSalesCents: rs(16_500), entries: 3, daysRecorded: 1 }),
      lastWeek: EMPTY_TOTALS,
      categories: [],
      entries: [entry],
    });
    expect(send(report)).toBe("Kamala Stores, Sat, Nov 14: money in Rs 25,000, profit Rs 8,500 (34%).\nMade with Profit Calculator");
  });

  it("Daily: says the loss as a loss", () => {
    const report = buildDailyReport({
      date: "2026-11-14",
      today: totals({ incomeCents: rs(1_000), cashProfitCents: rs(-500), costOfSalesCents: rs(1_500), entries: 2, daysRecorded: 1 }),
      lastWeek: EMPTY_TOTALS,
      categories: [],
      entries: [entry],
    });
    expect(send(report)).toContain("loss Rs 500");
  });

  it("Monthly: income, profit and real profit", () => {
    const report = buildMonthlyReport({
      month: "2026-11",
      current: totals({ incomeCents: rs(650_000), cashProfitCents: rs(110_000), realProfitCents: rs(72_000), entries: 90, daysRecorded: 26 }),
      previous: EMPTY_TOTALS,
      byDay: [],
      categories: [],
    });
    expect(send(report)).toBe(
      "Kamala Stores, November 2026: income Rs 650,000, profit Rs 110,000, real profit Rs 72,000.\nMade with Profit Calculator",
    );
  });

  it("Expenses: the total and the biggest cost", () => {
    const stock: CategoryRow = { type: "expense", category_id: null, key: "stock", name: null, pnl_line: "cost_of_sales", counts_as: "normal", total: rs(450_000), share: 77.9 };
    const report = buildExpenseReport({ period: monthPeriod("2026-11"), categories: [stock], previousCategories: [], daysRecorded: 5 });
    expect(send(report)).toContain("expenses Rs 450,000. Biggest: Stock (77.9%).");
  });

  it("Real profit: the real and the cash profit", () => {
    const report = buildRealProfitReport({
      period: monthPeriod("2026-11"),
      totals: totals({ cashProfitCents: rs(110_000), realProfitCents: rs(72_000), hiddenCostsCents: rs(38_000), daysRecorded: 26 }),
      categories: [],
    });
    expect(send(report)).toContain("real profit Rs 72,000 (cash profit Rs 110,000)");
  });

  it("P&L: the income and the profit kept", () => {
    const report = buildPnlReport({
      period: monthPeriod("2026-11"),
      compare: "none",
      comparePeriod: null,
      current: totals({ incomeCents: rs(650_000), realProfitCents: rs(72_000), daysRecorded: 26 }),
      previous: null,
      categories: [],
      previousCategories: null,
    });
    expect(send(report)).toContain("income Rs 650,000, profit kept Rs 72,000.");
  });

  it("Products: the best product and its profit; empty when no sale named one", () => {
    const soap: ProductRow = { product_id: "p", name: "Lifebuoy soap", kind: "company", company_name: null, qty: 1000, sales: rs(110_000), est_cost: rs(85_000), profit: rs(25_000), margin_pct: 22.7 };
    const period = monthPeriod("2026-11");
    expect(send(buildProductsReport({ period, rows: [soap], totals: totals({ salesCents: rs(640_000) }), lowMarginPct: 10 }))).toContain("best product Lifebuoy soap, profit Rs 25,000.");
    expect(send(buildProductsReport({ period, rows: [], totals: EMPTY_TOTALS, lowMarginPct: 10 }))).toContain("nothing recorded");
  });

  it("Year-end: the income and the profit kept", () => {
    const period = { start: "2026-04-01", end: "2027-03-31" };
    const totalsOfYear = totals({ incomeCents: rs(7_800_000), realProfitCents: rs(864_000), daysRecorded: 300 });
    const report = buildYearEndReport({
      period, startYear: 2026, startMonth: 4, totals: totalsOfYear, categories: [], byMonth: [],
      products: buildProductsReport({ period, rows: [], totals: totalsOfYear, lowMarginPct: 10 }),
    });
    expect(send(report)).toContain("income Rs 7,800,000, profit kept Rs 864,000.");
  });

  it("Bank-ready: the monthly average income and real profit over the months", () => {
    const month = (m: string, income: number, expenses: number) => ({ period: `${m}-01`, income: rs(income), expenses: rs(expenses), hidden_costs: 0, profit: rs(income - expenses), days_recorded: 20 });
    const report = buildBankReport({
      months: 6,
      period: { start: "2026-06-01", end: "2026-11-30" },
      totals: totals({ daysRecorded: 40 }),
      categories: [],
      byMonth: [month("2026-06", 600_000, 500_000), month("2026-07", 700_000, 540_000)],
      startedOn: "2026-01-01",
    });
    expect(send(report)).toContain("average monthly income Rs 650,000, real profit Rs 130,000 a month over 6 months.");
  });

  it("says nothing was recorded when nothing was", () => {
    const report = buildRealProfitReport({ period: monthPeriod("2026-11"), totals: EMPTY_TOTALS, categories: [] });
    expect(send(report)).toBe("Kamala Stores, November 2026: nothing recorded.\nMade with Profit Calculator");
  });

  it("never contains a note or an entry", () => {
    const report = buildDailyReport({
      date: "2026-11-14",
      today: totals({ incomeCents: rs(100), cashProfitCents: rs(50), entries: 1, daysRecorded: 1 }),
      lastWeek: EMPTY_TOTALS,
      categories: [],
      entries: [{ ...entry, note: "secret supplier name" }],
    });
    expect(send(report)).not.toContain("secret");
  });
});

describe("the WhatsApp text of the stock reports", () => {
  const period = { start: "2026-11-01", end: "2026-11-30" };
  const units = new Map([["p1", { unit: "bag", looseUnit: "kg" }]]);
  const names = new Map([["p1", "Urea"]]);

  it("Stock on hand: the products and their value at cost", () => {
    const report = buildStockOnHandReport({ asOf: "2026-11-14", rows: [{ productId: "p1", name: "Urea", qty: 96, loose: 45, valueCents: rs(942_288) }], units });
    expect(send(report)).toBe("Kamala Stores, stock on Sat, Nov 14: 1 product worth Rs 942,288 at cost.\nMade with Profit Calculator");
  });

  it("Slow-moving: how many products, the days and the money stuck", () => {
    const report = buildStockSlowReport({
      asOf: "2026-11-14",
      days: 60,
      rows: [
        { productId: "p1", name: "Urea", qty: 3, loose: 0, valueCents: rs(30_000), lastSold: "2026-08-01" },
        { productId: "p2", name: "Seed", qty: 3, loose: 0, valueCents: rs(5_000), lastSold: null },
      ],
      units,
    });
    expect(send(report)).toBe("Kamala Stores: 2 products have not sold for 60 days. Rs 35,000 is stuck.\nMade with Profit Calculator");
  });

  it("Expiry: the batches that expired and the ones that expire soon", () => {
    const report = buildStockExpiryReport({
      asOf: "2026-11-14",
      days: 30,
      rows: [
        { batchId: "b1", productId: "p1", product: "Urea", expiryDate: "2026-11-10", qty: 2, loose: 0, valueCents: rs(2_000), status: "expired" },
        { batchId: "b2", productId: "p1", product: "Urea", expiryDate: "2026-11-20", qty: 1, loose: 0, valueCents: rs(1_000), status: "soon" },
      ],
      units,
    });
    expect(send(report)).toContain("1 batch has expired (Rs 2,000); 1 batch expires within 30 days.");
  });

  it("Purchases: what was bought and what is still owed", () => {
    const report = buildStockPurchaseReport({
      period,
      rows: [{ batchId: "b1", productId: "p1", receivedOn: "2026-11-05", qtyIn: 100, unitCostCents: rs(10_720), totalCents: rs(1_072_000), paidCents: rs(800_000), supplierId: null, billNo: null }],
      truncated: false,
      productNames: names,
      units,
      supplierNames: new Map(),
    });
    expect(send(report)).toBe("Kamala Stores, November 2026: bought stock for Rs 1,072,000, Rs 272,000 still owed.\nMade with Profit Calculator");
  });

  it("says nothing was recorded when a stock report is empty", () => {
    const report = buildStockLossesReport({ period, changes: [], corrected: new Set(), ownerId: "o", truncated: false, productNames: names, units });
    expect(send(report)).toBe("Kamala Stores, November 2026: nothing recorded.\nMade with Profit Calculator");
  });
});
