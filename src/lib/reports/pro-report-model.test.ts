import { describe, expect, it } from "vitest";
import { monthPeriod } from "@/lib/report-periods";
import { totalsFromRow, type CategoryRow, type PeriodRow, type SummaryRow } from "./report-model";
import {
  bankCheckSummary,
  bankPeriod,
  buildBankReport,
  buildPnlReport,
  buildProductsReport,
  buildYearEndReport,
  monthRowOf,
  operatingLines,
  parseBankCheckSummary,
  productLineOf,
  statementOf,
  type ProductRow,
} from "./pro-report-model";

/** Rs → cents: the sample month of spec D10 is written in whole rupees. */
const rs = (amount: number) => amount * 100;

/** November 2026, the spec's sample month. */
const SAMPLE_SUMMARY: SummaryRow = {
  sales: rs(640_000),
  other_income: rs(10_000),
  income: rs(650_000),
  cost_of_sales: rs(450_000),
  operating: rs(108_000),
  owner_costs: rs(20_000),
  hidden_costs: rs(38_000),
  gross_profit: rs(200_000),
  cash_profit: rs(110_000),
  real_profit: rs(72_000),
  entries: 90,
  days_recorded: 26,
};
const SAMPLE = totalsFromRow(SAMPLE_SUMMARY);

function category(over: Partial<CategoryRow> & Pick<CategoryRow, "type" | "total">): CategoryRow {
  return { category_id: null, key: null, name: null, pnl_line: null, counts_as: "normal", share: null, ...over };
}

const SAMPLE_CATEGORIES: CategoryRow[] = [
  category({ type: "income", key: "sales", pnl_line: "sales", total: rs(640_000) }),
  category({ type: "income", key: "other_income", pnl_line: "other_income", total: rs(10_000) }),
  category({ type: "expense", key: "rent", pnl_line: "operating", total: rs(50_000) }),
  category({ type: "expense", key: "stock", pnl_line: "cost_of_sales", total: rs(450_000) }),
  category({ type: "expense", key: "transport", pnl_line: "operating", counts_as: "hidden_cost", total: rs(8_000) }),
  category({ type: "expense", key: "electricity", pnl_line: "operating", total: rs(40_000) }),
  category({ type: "expense", key: "family_use", pnl_line: "owner", counts_as: "hidden_cost", total: rs(20_000) }),
  category({ type: "expense", key: "wastage", pnl_line: "operating", counts_as: "hidden_cost", total: rs(10_000) }),
];

describe("the Profit & Loss statement (spec D10 report 5)", () => {
  const statement = statementOf(SAMPLE);

  it("gives the spec's table for the sample month", () => {
    expect(statement.salesCents).toBe(rs(640_000));
    expect(statement.otherIncomeCents).toBe(rs(10_000));
    expect(statement.incomeCents).toBe(rs(650_000));
    expect(statement.costOfSalesCents).toBe(rs(450_000));
    expect(statement.grossProfitCents).toBe(rs(200_000));
    expect(statement.operatingCents).toBe(rs(108_000));
    expect(statement.netBeforeDrawingsCents).toBe(rs(92_000));
    expect(statement.drawingsCents).toBe(rs(20_000));
    expect(statement.keptCents).toBe(rs(72_000));
  });

  it("has a gross margin of 30.8% of total income", () => {
    expect(statement.grossMarginPct).toBeCloseTo(30.8, 1);
  });

  it("the profit kept in the business is the real profit (spec acceptance check)", () => {
    expect(statement.netBeforeDrawingsCents - statement.drawingsCents).toBe(statement.keptCents);
    expect(statement.keptCents).toBe(SAMPLE.realProfitCents);
  });

  it("has no margin when nothing came in", () => {
    expect(statementOf({ ...SAMPLE, incomeCents: 0, grossProfitCents: 0 }).grossMarginPct).toBeNull();
  });

  it("lists each operating cost on its own line, biggest first, adding up to 108,000", () => {
    const lines = operatingLines(SAMPLE_CATEGORIES, null);
    expect(lines.map((line) => [line.key, line.currentCents])).toEqual([
      ["rent", rs(50_000)],
      ["electricity", rs(40_000)],
      ["wastage", rs(10_000)],
      ["transport", rs(8_000)],
    ]);
    expect(lines.reduce((sum, line) => sum + line.currentCents, 0)).toBe(statement.operatingCents);
    expect(lines.every((line) => line.previousCents === null)).toBe(true);
    expect(lines.find((line) => line.key === "wastage")?.hidden).toBe(true);
  });

  it("puts a cost with no category under operating costs, like the totals do", () => {
    const lines = operatingLines([category({ type: "expense", key: "other", pnl_line: null, total: rs(5_000) })], null);
    expect(lines).toHaveLength(1);
    expect(lines[0].currentCents).toBe(rs(5_000));
  });
});

describe("the P&L with a comparison column", () => {
  const october = totalsFromRow({
    ...SAMPLE_SUMMARY,
    sales: rs(560_000),
    income: rs(560_000),
    other_income: 0,
    cost_of_sales: rs(400_000),
    operating: rs(90_000),
    owner_costs: rs(20_000),
    gross_profit: rs(160_000),
    real_profit: rs(50_000),
  });
  const octoberCategories = [
    category({ type: "expense", key: "rent", pnl_line: "operating", total: rs(50_000) }),
    category({ type: "expense", key: "repairs", pnl_line: "operating", total: rs(15_000) }),
  ];

  it("shows both periods, a cost that was only in the other period still has its line", () => {
    const report = buildPnlReport({
      period: monthPeriod("2026-11"),
      compare: "before",
      comparePeriod: monthPeriod("2026-10"),
      current: SAMPLE,
      previous: october,
      categories: SAMPLE_CATEGORIES,
      previousCategories: octoberCategories,
    });
    expect(report.compare).toBe("before");
    expect(report.previous?.keptCents).toBe(rs(50_000));
    const repairs = report.operating.find((line) => line.key === "repairs");
    expect(repairs).toMatchObject({ currentCents: 0, previousCents: rs(15_000) });
    expect(report.operating.find((line) => line.key === "rent")).toMatchObject({ currentCents: rs(50_000), previousCents: rs(50_000) });
  });

  it("without a comparison there is no second column", () => {
    const report = buildPnlReport({
      period: monthPeriod("2026-11"),
      compare: "none",
      comparePeriod: null,
      current: SAMPLE,
      previous: null,
      categories: SAMPLE_CATEGORIES,
      previousCategories: null,
    });
    expect(report.previous).toBeNull();
    expect(report.comparePeriod).toBeNull();
    expect(report.operating.every((line) => line.previousCents === null)).toBe(true);
  });

  it("asked to compare but with nothing to compare with, it says no comparison", () => {
    const report = buildPnlReport({
      period: monthPeriod("2026-11"),
      compare: "year",
      comparePeriod: monthPeriod("2025-11"),
      current: SAMPLE,
      previous: null,
      categories: SAMPLE_CATEGORIES,
      previousCategories: null,
    });
    expect(report.compare).toBe("none");
  });
});

describe("the product report (spec D10 report 7)", () => {
  const product = (over: Partial<ProductRow> & Pick<ProductRow, "name" | "sales" | "est_cost">): ProductRow => ({
    product_id: over.name,
    kind: "company",
    company_name: null,
    qty: 1,
    profit: over.sales - over.est_cost,
    margin_pct: over.sales === 0 ? null : Math.round(((over.sales - over.est_cost) * 1000) / over.sales) / 10,
    ...over,
  });

  const soap = product({ name: "Lifebuoy soap", company_name: "Unilever", qty: 1000, sales: rs(110_000), est_cost: rs(85_000) });

  it("gives the sample line: Lifebuoy soap, 1,000 sold, sales 110,000, cost 85,000, profit 25,000, margin 22.7%", () => {
    const line = productLineOf(soap, 10);
    expect(line).toMatchObject({ name: "Lifebuoy soap", companyName: "Unilever", kind: "company", quantity: 1000 });
    expect(line.salesCents).toBe(rs(110_000));
    expect(line.estCostCents).toBe(rs(85_000));
    expect(line.profitCents).toBe(rs(25_000));
    expect(line.marginPct).toBeCloseTo(22.7, 1);
    expect(line.health).toBe("ok");
  });

  it("marks Low below the shop's limit and Loss when it sold at a loss", () => {
    expect(productLineOf(product({ name: "Thin", sales: rs(1000), est_cost: rs(950) }), 10).health).toBe("low");
    expect(productLineOf(product({ name: "Gone", sales: rs(1000), est_cost: rs(1200) }), 10).health).toBe("loss");
    expect(productLineOf(product({ name: "Fine", sales: rs(1000), est_cost: rs(700) }), 10).health).toBe("ok");
    // exactly at the limit is not low
    expect(productLineOf(product({ name: "Edge", sales: rs(1000), est_cost: rs(900) }), 10).health).toBe("ok");
  });

  it("says that 17% of sales name a product", () => {
    const report = buildProductsReport({ period: monthPeriod("2026-11"), rows: [soap], totals: SAMPLE, lowMarginPct: 10 });
    expect(report.namedSharePct).toBeCloseTo(17.2, 1);
    expect(report.productSalesCents).toBe(rs(110_000));
    expect(report.salesCents).toBe(rs(640_000));
  });

  it("has no share without sales and never goes above 100%", () => {
    expect(buildProductsReport({ period: monthPeriod("2026-11"), rows: [soap], totals: { ...SAMPLE, salesCents: 0 }, lowMarginPct: 10 }).namedSharePct).toBeNull();
    expect(buildProductsReport({ period: monthPeriod("2026-11"), rows: [soap], totals: { ...SAMPLE, salesCents: rs(50_000) }, lowMarginPct: 10 }).namedSharePct).toBe(100);
  });

  it("lists best 5, then worst 5 (not the same products), and the loss makers", () => {
    const rows = Array.from({ length: 12 }, (_, i) => product({ name: `P${i + 1}`, sales: rs(1000), est_cost: rs(1000 - (i - 2) * 100) }));
    // profits: P1 = -200 ... P12 = +900 (in rupees)
    const report = buildProductsReport({ period: monthPeriod("2026-11"), rows, totals: SAMPLE, lowMarginPct: 0 });
    expect(report.lines[0].name).toBe("P12");
    expect(report.best.map((line) => line.name)).toEqual(["P12", "P11", "P10", "P9", "P8"]);
    expect(report.worst.map((line) => line.name)).toEqual(["P1", "P2", "P3", "P4", "P5"]);
    expect(report.lossMakers.map((line) => line.name)).toEqual(["P1", "P2"]);
  });

  it("with five products or fewer there is no separate worst list", () => {
    const rows = [soap, product({ name: "B", sales: rs(100), est_cost: rs(50) })];
    const report = buildProductsReport({ period: monthPeriod("2026-11"), rows, totals: SAMPLE, lowMarginPct: 10 });
    expect(report.best).toHaveLength(2);
    expect(report.worst).toHaveLength(0);
  });

  it("is empty when no sale named a product", () => {
    const report = buildProductsReport({ period: monthPeriod("2026-11"), rows: [], totals: SAMPLE, lowMarginPct: 10 });
    expect(report.lines).toEqual([]);
    expect(report.namedSharePct).toBe(0);
  });
});

/** One row per month: [month, income, expenses, days]. */
const monthRows = (rows: [string, number, number, number][]): PeriodRow[] =>
  rows.map(([month, income, expenses, days]) => ({
    period: `${month}-01`,
    income: rs(income),
    expenses: rs(expenses),
    profit: rs(income - expenses),
    hidden_costs: 0,
    days_recorded: days,
  }));

describe("months", () => {
  it("a month with no records shows 0 and is not 'recorded'", () => {
    const [empty] = monthRows([["2026-05", 0, 0, 0]]).map(monthRowOf);
    expect(empty).toMatchObject({ month: "2026-05", incomeCents: 0, profitCents: 0, recorded: false });
  });

  it("the profit of a month is its real profit: income less every cost", () => {
    const [row] = monthRows([["2026-11", 650_000, 578_000, 26]]).map(monthRowOf);
    expect(row.profitCents).toBe(rs(72_000));
    expect(row.recorded).toBe(true);
  });
});

describe("the bank-ready report (spec D10 report 6)", () => {
  const rows = monthRows([
    ["2026-06", 400_000, 380_000, 20], // 20,000
    ["2026-07", 450_000, 400_000, 24], // 50,000
    ["2026-08", 0, 0, 0], //              no records
    ["2026-09", 500_000, 430_000, 25], // 70,000
    ["2026-10", 560_000, 480_000, 26], // 80,000
    ["2026-11", 650_000, 578_000, 26], // 72,000
  ]);
  const months = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  const build = (byMonth: PeriodRow[] = rows) =>
    buildBankReport({
      months: 6,
      period: bankPeriod(months),
      totals: totalsFromRow({ ...SAMPLE_SUMMARY, income: rs(2_560_000), sales: rs(2_560_000), real_profit: rs(292_000), days_recorded: 121 }),
      categories: SAMPLE_CATEGORIES,
      byMonth,
      startedOn: "2026-05-20",
    });

  it("covers the first day of the first month to the last day of the last month", () => {
    expect(bankPeriod(months)).toEqual({ start: "2026-06-01", end: "2026-11-30" });
    expect(() => bankPeriod([])).toThrow();
  });

  it("averages only over the months that have records, and says how many", () => {
    const report = build();
    expect(report.recordedMonths).toBe(5);
    expect(report.averageIncomeCents).toBe(rs(512_000)); // (400+450+500+560+650)/5 thousand
    expect(report.averageRealProfitCents).toBe(rs(58_400)); // (20+50+70+80+72)/5 thousand
  });

  it("finds the best and the lowest month among the months with records", () => {
    const report = build();
    expect(report.best?.month).toBe("2026-10");
    expect(report.lowest?.month).toBe("2026-06");
  });

  it("shows the empty month as 0 and 'no records' in the table", () => {
    const august = build().monthRows.find((row) => row.month === "2026-08");
    expect(august).toMatchObject({ incomeCents: 0, recorded: false });
  });

  it("compares the first 3 months with the last 3 (months with records)", () => {
    // first three: 20,000, 50,000 (Aug has no records) → 35,000; last three: 70,000, 80,000, 72,000 → 74,000
    const trend = build().trend;
    expect(trend?.firstAverageCents).toBe(rs(35_000));
    expect(trend?.lastAverageCents).toBe(rs(74_000));
    expect(trend?.changePct).toBeCloseTo(111.4, 1);
  });

  it("has no trend when a side has no records, or no margin without income", () => {
    expect(build(monthRows(months.map((m): [string, number, number, number] => [m, 0, 0, 0]))).trend).toBeNull();
    const none = buildBankReport({ months: 6, period: bankPeriod(months), totals: totalsFromRow({ ...SAMPLE_SUMMARY, income: 0, sales: 0, real_profit: 0 }), categories: [], byMonth: monthRows(months.map((m): [string, number, number, number] => [m, 0, 0, 0])), startedOn: "2026-05-20" });
    expect(none.marginPct).toBeNull();
    expect(none.best).toBeNull();
  });

  it("the margin is real profit over income for the whole period", () => {
    expect(build().marginPct).toBeCloseTo(11.4, 1);
  });

  it("keeps only the totals printed on the report for the bank check, and reads them back", () => {
    const summary = bankCheckSummary(build(), "LKR");
    expect(summary).toMatchObject({ currency: "LKR", months: 6, totalIncomeCents: rs(2_560_000), totalRealProfitCents: rs(292_000) });
    expect(Object.keys(summary).toSorted()).toEqual([
      "averageIncomeCents", "averageRealProfitCents", "currency", "daysRecorded", "marginPct", "months", "totalIncomeCents", "totalRealProfitCents",
    ]);
    expect(parseBankCheckSummary(JSON.parse(JSON.stringify(summary)))).toEqual(summary);
  });

  it("does not read a stored summary that is not one of ours", () => {
    expect(parseBankCheckSummary(null)).toBeNull();
    expect(parseBankCheckSummary({ income: 5 })).toBeNull();
    expect(parseBankCheckSummary({ currency: "LKR", months: 6 })).toBeNull();
    expect(parseBankCheckSummary("text")).toBeNull();
  });
});

describe("the year-end report (spec D10 report 8)", () => {
  it("holds the full-year P&L, 12 months, every cost, the hidden costs and the top products", () => {
    const products = buildProductsReport({
      period: { start: "2026-04-01", end: "2027-03-31" },
      rows: Array.from({ length: 14 }, (_, i) => ({ product_id: `p${i}`, name: `P${i}`, kind: "own", company_name: null, qty: 1, sales: rs(100 + i), est_cost: rs(50), profit: rs(50 + i), margin_pct: 50 })),
      totals: SAMPLE,
      lowMarginPct: 10,
    });
    const report = buildYearEndReport({
      period: { start: "2026-04-01", end: "2027-03-31" },
      startYear: 2026,
      startMonth: 4,
      totals: SAMPLE,
      categories: SAMPLE_CATEGORIES,
      byMonth: monthRows(Array.from({ length: 12 }, (_, i): [string, number, number, number] => [`2026-${String(i + 1).padStart(2, "0")}`, 100, 80, 20])),
      products,
    });
    expect(report.statement.keptCents).toBe(rs(72_000));
    expect(report.months).toHaveLength(12);
    expect(report.expenses[0].key).toBe("stock");
    expect(report.hiddenCosts.map((line) => line.key)).toEqual(["family_use", "wastage", "transport"]);
    expect(report.hiddenTotalCents).toBe(rs(38_000));
    expect(report.topProducts).toHaveLength(10);
    expect(report.topProducts[0].name).toBe("P13");
    expect(report.operating).toHaveLength(4);
  });
});
