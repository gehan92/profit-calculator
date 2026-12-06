import { describe, expect, it } from "vitest";
import { monthPeriod } from "@/lib/report-periods";
import {
  BIG_HIDDEN_COST_PCT,
  buildDailyReport,
  buildExpenseReport,
  buildMonthlyReport,
  buildRealProfitReport,
  changesBetween,
  EMPTY_TOTALS,
  expenseLines,
  headlineOf,
  incomeLines,
  pointOf,
  totalsFromRow,
  type CategoryRow,
  type PeriodRow,
  type SummaryRow,
} from "./report-model";

/** Rs → cents: the sample month of spec D10 is written in whole rupees. */
const rs = (amount: number) => amount * 100;

/**
 * November 2026, the spec's sample month: sales 640,000, other income 10,000,
 * stock 450,000, rent 50,000, electricity 40,000, transport 8,000, family use
 * 20,000 and wastage 10,000 (the last three are hidden costs).
 */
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

function category(over: Partial<CategoryRow> & Pick<CategoryRow, "type" | "total">): CategoryRow {
  return {
    category_id: null,
    key: null,
    name: null,
    pnl_line: null,
    counts_as: "normal",
    share: null,
    ...over,
  };
}

const SAMPLE_CATEGORIES: CategoryRow[] = [
  category({ type: "income", key: "sales", pnl_line: "sales", total: rs(640_000), share: 98.5 }),
  category({ type: "income", key: "other_income", pnl_line: "other_income", total: rs(10_000), share: 1.5 }),
  // Deliberately not in order: the builders sort.
  category({ type: "expense", key: "rent", pnl_line: "operating", total: rs(50_000), share: 8.7 }),
  category({ type: "expense", key: "stock", pnl_line: "cost_of_sales", total: rs(450_000), share: 77.9 }),
  category({ type: "expense", key: "transport", pnl_line: "operating", counts_as: "hidden_cost", total: rs(8_000), share: 1.4 }),
  category({ type: "expense", key: "electricity", pnl_line: "operating", total: rs(40_000), share: 6.9 }),
  category({ type: "expense", key: "family_use", pnl_line: "owner", counts_as: "hidden_cost", total: rs(20_000), share: 3.5 }),
  category({ type: "expense", key: "wastage", pnl_line: "operating", counts_as: "hidden_cost", total: rs(10_000), share: 1.7 }),
];

describe("totals and the headline", () => {
  it("reads the totals of a period from the summary row", () => {
    const totals = totalsFromRow(SAMPLE_SUMMARY);
    expect(totals.incomeCents).toBe(rs(650_000));
    expect(totals.salesCents).toBe(rs(640_000));
    expect(totals.hiddenCostsCents).toBe(rs(38_000));
    expect(totals.daysRecorded).toBe(26);
  });

  it("treats a period with no row as an empty one", () => {
    expect(totalsFromRow(undefined)).toEqual(EMPTY_TOTALS);
  });

  it("gives the sample month: cash profit 110,000 and real profit 72,000", () => {
    const headline = headlineOf(totalsFromRow(SAMPLE_SUMMARY));
    expect(headline.incomeCents).toBe(rs(650_000));
    // Expenses on the Summary page leave the hidden costs out: 450 + 50 + 40.
    expect(headline.expenseCents).toBe(rs(540_000));
    expect(headline.hiddenCostCents).toBe(rs(38_000));
    expect(headline.profitCents).toBe(rs(110_000));
    expect(headline.realProfitCents).toBe(rs(72_000));
    expect(headline.profitPct).toBeCloseTo(16.9, 1);
  });

  it("has no profit percent when nothing came in", () => {
    expect(headlineOf(EMPTY_TOTALS).profitPct).toBeNull();
  });

  it("shows a loss as a negative number, not as zero", () => {
    const loss = headlineOf({ ...EMPTY_TOTALS, incomeCents: rs(1_000), costOfSalesCents: rs(1_500), cashProfitCents: rs(-500), realProfitCents: rs(-500) });
    expect(loss.profitCents).toBe(rs(-500));
    expect(loss.profitPct).toBeCloseTo(-50);
  });
});

describe("changes against the period before", () => {
  it("says 12% more when real profit grew from 64,286 to 72,000", () => {
    const now = headlineOf(totalsFromRow(SAMPLE_SUMMARY));
    const before = headlineOf({ ...EMPTY_TOTALS, incomeCents: rs(580_000), costOfSalesCents: rs(500_000), operatingCents: rs(15_714), cashProfitCents: rs(64_286), realProfitCents: rs(64_286) });
    const changes = changesBetween(now, before);
    expect(changes.realProfit).toBeCloseTo(12, 0);
    expect(changes.income).toBeCloseTo(12.07, 1);
  });

  it("is empty for a figure the earlier period did not have", () => {
    const changes = changesBetween(headlineOf(totalsFromRow(SAMPLE_SUMMARY)), headlineOf(EMPTY_TOTALS));
    expect(changes).toEqual({ income: null, expenses: null, profit: null, realProfit: null });
  });
});

describe("category lines", () => {
  it("lists expenses largest first, with their share and the hidden ones marked", () => {
    const lines = expenseLines(SAMPLE_CATEGORIES);
    expect(lines.map((line) => line.key)).toEqual(["stock", "rent", "electricity", "family_use", "wastage", "transport"]);
    expect(lines.map((line) => line.sharePct)).toEqual([77.9, 8.7, 6.9, 3.5, 1.7, 1.4]);
    expect(lines.filter((line) => line.hidden).map((line) => line.key)).toEqual(["family_use", "wastage", "transport"]);
  });

  it("lists income apart from expenses", () => {
    expect(incomeLines(SAMPLE_CATEGORIES).map((line) => line.key)).toEqual(["sales", "other_income"]);
  });

  it("keeps an owner's own category by its id and name", () => {
    const [line] = expenseLines([category({ type: "expense", category_id: "c-1", name: "Gas", total: rs(900) })]);
    expect(line).toMatchObject({ ref: "c-1", key: null, name: "Gas", hidden: false, sharePct: null });
  });
});

describe("a day or a month in the record", () => {
  it("separates the cash profit from the real profit through the hidden costs", () => {
    const row: PeriodRow = { period: "2026-11-14", income: rs(25_000), expenses: rs(18_000), profit: rs(7_000), hidden_costs: rs(2_000), days_recorded: 1 };
    expect(pointOf(row)).toEqual({
      date: "2026-11-14",
      incomeCents: rs(25_000),
      expenseCents: rs(16_000),
      profitCents: rs(9_000),
      realProfitCents: rs(7_000),
      entriesOnDays: 1,
    });
  });
});

describe("1. daily report", () => {
  const today = { ...EMPTY_TOTALS, incomeCents: rs(25_000), salesCents: rs(25_000), costOfSalesCents: rs(16_500), cashProfitCents: rs(8_500), realProfitCents: rs(8_500), entries: 3, daysRecorded: 1 };
  const lastWeek = { ...EMPTY_TOTALS, incomeCents: rs(20_000), salesCents: rs(20_000), costOfSalesCents: rs(15_000), cashProfitCents: rs(5_000), realProfitCents: rs(5_000), entries: 2, daysRecorded: 1 };

  it("shows the day against the same day last week", () => {
    const report = buildDailyReport({ date: "2026-11-14", today, lastWeek, categories: SAMPLE_CATEGORIES, entries: [] });
    expect(report.headline.profitCents).toBe(rs(8_500));
    expect(report.headline.profitPct).toBeCloseTo(34);
    expect(report.lastWeek?.profitCents).toBe(rs(5_000));
    expect(report.profitChangeVsLastWeek).toBeCloseTo(70);
  });

  it("makes no comparison when nothing was recorded a week ago", () => {
    const report = buildDailyReport({ date: "2026-11-14", today, lastWeek: EMPTY_TOTALS, categories: [], entries: [] });
    expect(report.lastWeek).toBeNull();
    expect(report.profitChangeVsLastWeek).toBeNull();
  });

  it("lists the day's entries in the order they were made", () => {
    const entry = (id: string, createdAt: string) => ({ id, type: "income" as const, categoryRef: "sales", amountCents: 100, note: null, createdAt });
    const report = buildDailyReport({
      date: "2026-11-14",
      today,
      lastWeek: EMPTY_TOTALS,
      categories: [],
      entries: [entry("c", "2026-11-14T15:00:00Z"), entry("a", "2026-11-14T08:30:00Z"), entry("b", "2026-11-14T11:10:00Z")],
    });
    expect(report.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
});

describe("2. monthly report", () => {
  /** Day by day: 26 days recorded, the 4th, 11th, 18th and 25th (Wednesdays) were closed. */
  function november(): PeriodRow[] {
    return Array.from({ length: 30 }, (_, index): PeriodRow => {
      const day = index + 1;
      const date = `2026-11-${String(day).padStart(2, "0")}`;
      if ([4, 11, 18, 25].includes(day)) return { period: date, income: 0, expenses: 0, profit: 0, hidden_costs: 0, days_recorded: 0 };
      // Day 9 made the most, day 21 made a loss.
      if (day === 9) return { period: date, income: rs(40_000), expenses: rs(20_000), profit: rs(20_000), hidden_costs: 0, days_recorded: 1 };
      if (day === 21) return { period: date, income: rs(5_000), expenses: rs(9_000), profit: rs(-4_000), hidden_costs: 0, days_recorded: 1 };
      return { period: date, income: rs(20_000), expenses: rs(15_000), profit: rs(5_000), hidden_costs: 0, days_recorded: 1 };
    });
  }

  it("shows the sample month with its change against October", () => {
    const report = buildMonthlyReport({
      month: "2026-11",
      current: totalsFromRow(SAMPLE_SUMMARY),
      previous: { ...EMPTY_TOTALS, incomeCents: rs(580_000), cashProfitCents: rs(100_000), realProfitCents: rs(64_286), costOfSalesCents: rs(480_000), entries: 80, daysRecorded: 25 },
      byDay: november(),
      categories: SAMPLE_CATEGORIES,
    });
    expect(report.headline.realProfitCents).toBe(rs(72_000));
    expect(report.changes?.realProfit).toBeCloseTo(12, 0);
    expect(report.daysRecorded).toBe(26);
    expect(report.daysInMonth).toBe(30);
  });

  it("keeps the empty days so the gaps are seen", () => {
    const report = buildMonthlyReport({ month: "2026-11", current: totalsFromRow(SAMPLE_SUMMARY), previous: EMPTY_TOTALS, byDay: november(), categories: [] });
    expect(report.days).toHaveLength(30);
    expect(report.days.filter((day) => day.entriesOnDays === 0)).toHaveLength(4);
  });

  it("finds the best and the weakest day among the days with records only", () => {
    const report = buildMonthlyReport({ month: "2026-11", current: totalsFromRow(SAMPLE_SUMMARY), previous: EMPTY_TOTALS, byDay: november(), categories: [] });
    expect(report.best?.date).toBe("2026-11-09");
    expect(report.weakest?.date).toBe("2026-11-21");
    expect(report.weakest?.profitCents).toBe(rs(-4_000));
  });

  it("has no weakest day when only one day has records", () => {
    const one: PeriodRow[] = [
      { period: "2026-11-01", income: rs(100), expenses: rs(40), profit: rs(60), hidden_costs: 0, days_recorded: 1 },
      { period: "2026-11-02", income: 0, expenses: 0, profit: 0, hidden_costs: 0, days_recorded: 0 },
    ];
    const report = buildMonthlyReport({ month: "2026-11", current: EMPTY_TOTALS, previous: EMPTY_TOTALS, byDay: one, categories: [] });
    expect(report.best?.date).toBe("2026-11-01");
    expect(report.weakest).toBeNull();
  });

  it("has no best or weakest day for a month with no records", () => {
    const report = buildMonthlyReport({ month: "2026-11", current: EMPTY_TOTALS, previous: EMPTY_TOTALS, byDay: [], categories: [] });
    expect(report.best).toBeNull();
    expect(report.weakest).toBeNull();
    expect(report.previous).toBeNull();
    expect(report.changes).toBeNull();
  });

  it("lists the 5 biggest costs", () => {
    const report = buildMonthlyReport({ month: "2026-11", current: totalsFromRow(SAMPLE_SUMMARY), previous: EMPTY_TOTALS, byDay: [], categories: SAMPLE_CATEGORIES });
    expect(report.topCosts.map((line) => line.key)).toEqual(["stock", "rent", "electricity", "family_use", "wastage"]);
  });
});

describe("3. expense report", () => {
  const period = monthPeriod("2026-11");

  it("gives every category with its share, largest first, hidden ones marked (the spec sample)", () => {
    const report = buildExpenseReport({ period, categories: SAMPLE_CATEGORIES, previousCategories: [], daysRecorded: 26 });
    expect(report.totalCents).toBe(rs(578_000));
    expect(report.hiddenTotalCents).toBe(rs(38_000));
    expect(report.lines.map((line) => [line.key, line.sharePct])).toEqual([
      ["stock", 77.9],
      ["rent", 8.7],
      ["electricity", 6.9],
      ["family_use", 3.5],
      ["wastage", 1.7],
      ["transport", 1.4],
    ]);
  });

  it("compares each category with the period before", () => {
    const before = [
      category({ type: "expense", key: "stock", total: rs(400_000) }),
      category({ type: "expense", key: "rent", total: rs(50_000) }),
      category({ type: "expense", key: "gas", total: rs(3_000) }),
    ];
    const report = buildExpenseReport({ period, categories: SAMPLE_CATEGORIES, previousCategories: before, daysRecorded: 26 });
    const stock = report.lines.find((line) => line.key === "stock");
    const rent = report.lines.find((line) => line.key === "rent");
    const electricity = report.lines.find((line) => line.key === "electricity");
    expect(stock?.changePct).toBeCloseTo(12.5);
    expect(rent?.changePct).toBeCloseTo(0);
    // Not in the period before: nothing to compare with, so no percent.
    expect(electricity?.previousCents).toBe(0);
    expect(electricity?.changePct).toBeNull();
    expect(report.previousTotalCents).toBe(rs(453_000));
    expect(report.totalChangePct).toBeCloseTo(27.6, 1);
  });

  it("compares an owner's own category by its id", () => {
    const now = [category({ type: "expense", category_id: "c-9", name: "Gas", total: rs(1_200) })];
    const before = [category({ type: "expense", category_id: "c-9", name: "Gas", total: rs(1_000) })];
    const [line] = buildExpenseReport({ period, categories: now, previousCategories: before, daysRecorded: 3 }).lines;
    expect(line?.changePct).toBeCloseTo(20);
  });

  it("is empty with no expenses", () => {
    const report = buildExpenseReport({ period, categories: [], previousCategories: [], daysRecorded: 0 });
    expect(report.lines).toEqual([]);
    expect(report.totalCents).toBe(0);
    expect(report.totalChangePct).toBeNull();
  });
});

describe("4. real profit report", () => {
  const period = monthPeriod("2026-11");

  it("takes the hidden costs off the cash profit to reach 72,000 (the spec sample)", () => {
    const report = buildRealProfitReport({ period, totals: totalsFromRow(SAMPLE_SUMMARY), categories: SAMPLE_CATEGORIES });
    expect(report.cashProfitCents).toBe(rs(110_000));
    expect(report.hiddenCosts.map((line) => [line.key, line.amountCents])).toEqual([
      ["family_use", rs(20_000)],
      ["wastage", rs(10_000)],
      ["transport", rs(8_000)],
    ]);
    expect(report.hiddenTotalCents).toBe(rs(38_000));
    expect(report.realProfitCents).toBe(rs(72_000));
    // The lines add up: 110,000 - 8,000 - 20,000 - 10,000 = 72,000.
    expect(report.cashProfitCents - report.hiddenCosts.reduce((sum, line) => sum + line.amountCents, 0)).toBe(report.realProfitCents);
  });

  it("gives each hidden cost as a percent of sales: family use is 3.1%", () => {
    const report = buildRealProfitReport({ period, totals: totalsFromRow(SAMPLE_SUMMARY), categories: SAMPLE_CATEGORIES });
    expect(report.hiddenCosts[0]?.percentOfSales).toBeCloseTo(3.125);
  });

  it("gives a tip only for the large hidden costs", () => {
    const report = buildRealProfitReport({ period, totals: totalsFromRow(SAMPLE_SUMMARY), categories: SAMPLE_CATEGORIES });
    expect(BIG_HIDDEN_COST_PCT).toBe(2);
    expect(report.tips.map((line) => line.key)).toEqual(["family_use"]);
  });

  it("has no percent and no tips when there were no sales", () => {
    const totals = { ...EMPTY_TOTALS, otherIncomeCents: rs(1_000), incomeCents: rs(1_000), ownerCostsCents: rs(500), hiddenCostsCents: rs(500), cashProfitCents: rs(1_000), realProfitCents: rs(500) };
    const report = buildRealProfitReport({
      period,
      totals,
      categories: [category({ type: "expense", key: "family_use", counts_as: "hidden_cost", total: rs(500) })],
    });
    expect(report.hiddenCosts[0]?.percentOfSales).toBeNull();
    expect(report.tips).toEqual([]);
  });

  it("lists no hidden costs when none were recorded", () => {
    const report = buildRealProfitReport({ period, totals: { ...EMPTY_TOTALS, incomeCents: rs(100), cashProfitCents: rs(100), realProfitCents: rs(100) }, categories: [] });
    expect(report.hiddenCosts).toEqual([]);
    expect(report.realProfitCents).toBe(rs(100));
  });
});
