import { describe, expect, it } from "vitest";
import { monthPeriod } from "@/lib/report-periods";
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
import { bankSentence, dailySentence, expenseSentence, monthlySentence, pnlSentence, productsSentence, realProfitSentence, yearEndSentence } from "./report-sentence";

const rs = (n: number) => n * 100;
const totals = (over: Partial<Totals>): Totals => ({ ...EMPTY_TOTALS, ...over });
const entry = { id: "e1", type: "income" as const, categoryRef: "sales", amountCents: 100, note: null, createdAt: "2026-11-14T08:00:00Z" };

const daily = (today: Partial<Totals>, lastWeek: Partial<Totals>, withEntry = true) =>
  buildDailyReport({
    date: "2026-11-14",
    today: totals(today),
    lastWeek: totals(lastWeek),
    categories: [],
    entries: withEntry ? [entry] : [],
  });

describe("the Daily report sentence", () => {
  it("says nothing was recorded for an empty day", () => {
    expect(dailySentence(daily({}, {}, false)).state).toBe("none");
  });

  it("compares a profit with the same day last week", () => {
    const sentence = dailySentence(daily({ incomeCents: rs(25_000), cashProfitCents: rs(8_500), entries: 3 }, { incomeCents: rs(15_000), cashProfitCents: rs(5_000), entries: 2 }));
    expect(sentence).toMatchObject({ state: "profit", compare: "up" });
    expect(sentence.pct).toBeCloseTo(70);
  });

  it("says less when it was lower", () => {
    const sentence = dailySentence(daily({ incomeCents: rs(10_000), cashProfitCents: rs(2_000), entries: 1 }, { incomeCents: rs(15_000), cashProfitCents: rs(5_000), entries: 2 }));
    expect(sentence).toMatchObject({ state: "profit", compare: "down" });
  });

  it("makes no comparison when last week had nothing, or was a loss", () => {
    expect(dailySentence(daily({ cashProfitCents: rs(500), entries: 1 }, {})).compare).toBe("none");
    expect(dailySentence(daily({ cashProfitCents: rs(500), entries: 1 }, { cashProfitCents: rs(-100), entries: 1 })).compare).toBe("none");
  });

  it("states a loss without a comparison", () => {
    expect(dailySentence(daily({ cashProfitCents: rs(-300), entries: 1 }, { cashProfitCents: rs(500), entries: 1 }))).toMatchObject({ state: "loss", compare: "none" });
  });
});

describe("the Monthly report sentence", () => {
  const sample = (current: Partial<Totals>, previous: Partial<Totals>) =>
    buildMonthlyReport({ month: "2026-11", current: totals(current), previous: totals(previous), byDay: [], categories: [] });

  it("says 12% more than October for the spec sample", () => {
    const sentence = monthlySentence(sample({ realProfitCents: rs(72_000), entries: 90, daysRecorded: 26 }, { realProfitCents: rs(64_286), entries: 80, daysRecorded: 25 }));
    expect(sentence).toMatchObject({ state: "profit", compare: "up" });
    expect(sentence.pct).toBeCloseTo(12, 0);
  });

  it("says about the same for a tiny change", () => {
    expect(monthlySentence(sample({ realProfitCents: rs(100_100), entries: 9, daysRecorded: 9 }, { realProfitCents: rs(100_000), entries: 9, daysRecorded: 9 })).compare).toBe("same");
  });

  it("is a loss when the real profit is below zero", () => {
    expect(monthlySentence(sample({ realProfitCents: rs(-5_000), entries: 9, daysRecorded: 9 }, { realProfitCents: rs(100), entries: 1, daysRecorded: 1 }))).toMatchObject({ state: "loss", compare: "none" });
  });

  it("says nothing was recorded for an empty month", () => {
    expect(monthlySentence(sample({}, {})).state).toBe("none");
  });
});

describe("the Expense and Real profit report sentences", () => {
  const stock: CategoryRow = { type: "expense", category_id: null, key: "stock", name: null, pnl_line: "cost_of_sales", counts_as: "normal", total: rs(450_000), share: 77.9 };

  it("the Expense report speaks only when there were expenses", () => {
    const some = buildExpenseReport({ period: monthPeriod("2026-11"), categories: [stock], previousCategories: [], daysRecorded: 5 });
    const none = buildExpenseReport({ period: monthPeriod("2026-11"), categories: [], previousCategories: [], daysRecorded: 0 });
    expect(expenseSentence(some).state).toBe("some");
    expect(expenseSentence(none).state).toBe("none");
  });

  it("the Real profit report says which case applies", () => {
    const period = monthPeriod("2026-11");
    const build = (t: Partial<Totals>) => realProfitSentence(buildRealProfitReport({ period, totals: totals(t), categories: [] }));
    expect(build({}).state).toBe("none");
    expect(build({ realProfitCents: rs(500), daysRecorded: 3 }).state).toBe("clean");
    expect(build({ realProfitCents: rs(500), hiddenCostsCents: rs(100), daysRecorded: 3 }).state).toBe("profit");
    expect(build({ realProfitCents: rs(-500), hiddenCostsCents: rs(100), daysRecorded: 3 }).state).toBe("loss");
  });
});

describe("the Pro report sentences", () => {
  const period = monthPeriod("2026-11");

  it("the P&L says profit kept, a loss, or that nothing was recorded", () => {
    const build = (t: Partial<Totals>) => pnlSentence(buildPnlReport({ period, compare: "none", comparePeriod: null, current: totals(t), previous: null, categories: [], previousCategories: null }));
    expect(build({}).state).toBe("none");
    expect(build({ realProfitCents: rs(72_000), daysRecorded: 26 }).state).toBe("profit");
    expect(build({ realProfitCents: rs(-1), daysRecorded: 26 }).state).toBe("loss");
  });

  it("the Product report counts the products that sold at a loss", () => {
    const row = (name: string, sales: number, cost: number): ProductRow => ({
      product_id: name, name, kind: "own", company_name: null, qty: 1, sales: rs(sales), est_cost: rs(cost), profit: rs(sales - cost), margin_pct: ((sales - cost) / sales) * 100,
    });
    const report = (rows: ProductRow[]) => productsSentence(buildProductsReport({ period, rows, totals: totals({ salesCents: rs(1_000) }), lowMarginPct: 10 }));
    expect(report([])).toEqual({ state: "none", lossCount: 0 });
    expect(report([row("A", 100, 50), row("B", 100, 150), row("C", 100, 120)])).toEqual({ state: "some", lossCount: 2 });
  });

  it("the Year-end report says profit, loss or nothing", () => {
    const build = (t: Partial<Totals>) =>
      yearEndSentence(buildYearEndReport({ period: { start: "2026-04-01", end: "2027-03-31" }, startYear: 2026, startMonth: 4, totals: totals(t), categories: [], byMonth: [], products: buildProductsReport({ period, rows: [], totals: totals(t), lowMarginPct: 10 }) }));
    expect(build({}).state).toBe("none");
    expect(build({ realProfitCents: rs(5), daysRecorded: 9 }).state).toBe("profit");
    expect(build({ realProfitCents: rs(-5), daysRecorded: 9 }).state).toBe("loss");
  });

  it("the Bank-ready report judges the months that have records", () => {
    const month = (m: string, income: number, expenses: number, days: number) => ({ period: `${m}-01`, income: rs(income), expenses: rs(expenses), hidden_costs: 0, profit: rs(income - expenses), days_recorded: days });
    const build = (rows: ReturnType<typeof month>[]) =>
      bankSentence(buildBankReport({ months: 6, period: { start: "2026-06-01", end: "2026-11-30" }, totals: totals({}), categories: [], byMonth: rows, startedOn: "2026-01-01" }));
    expect(build([month("2026-06", 0, 0, 0)]).state).toBe("none");
    expect(build([month("2026-06", 100, 60, 5), month("2026-07", 100, 70, 5)]).state).toBe("profit");
    expect(build([month("2026-06", 100, 160, 5)]).state).toBe("loss");
  });
});
