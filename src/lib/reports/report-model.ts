import type { IsoDate } from "@/lib/dates";
import { changePct, type Period } from "@/lib/report-periods";
import type { Database } from "@/lib/supabase/types";

/**
 * What each free report says, as plain numbers (cents) built from the rows the
 * report functions return (migration 0015). The screen, the print page and the
 * PDF all show this same data, so they can never disagree.
 *
 * Words are not made here: the components turn these numbers into sentences in
 * the reader's language.
 */

type Functions = Database["public"]["Functions"];
export type SummaryRow = Functions["report_summary"]["Returns"][number];
export type CategoryRow = Functions["report_by_category"]["Returns"][number];
export type PeriodRow = Functions["report_by_period"]["Returns"][number];

// ----------------------------------------------------------------------------------- totals

/** The totals of a period (`report_summary`). */
export interface Totals {
  salesCents: number;
  otherIncomeCents: number;
  incomeCents: number;
  costOfSalesCents: number;
  operatingCents: number;
  ownerCostsCents: number;
  hiddenCostsCents: number;
  grossProfitCents: number;
  cashProfitCents: number;
  realProfitCents: number;
  entries: number;
  daysRecorded: number;
}

export const EMPTY_TOTALS: Totals = {
  salesCents: 0,
  otherIncomeCents: 0,
  incomeCents: 0,
  costOfSalesCents: 0,
  operatingCents: 0,
  ownerCostsCents: 0,
  hiddenCostsCents: 0,
  grossProfitCents: 0,
  cashProfitCents: 0,
  realProfitCents: 0,
  entries: 0,
  daysRecorded: 0,
};

export function totalsFromRow(row: SummaryRow | undefined): Totals {
  if (!row) return EMPTY_TOTALS;
  return {
    salesCents: Number(row.sales),
    otherIncomeCents: Number(row.other_income),
    incomeCents: Number(row.income),
    costOfSalesCents: Number(row.cost_of_sales),
    operatingCents: Number(row.operating),
    ownerCostsCents: Number(row.owner_costs),
    hiddenCostsCents: Number(row.hidden_costs),
    grossProfitCents: Number(row.gross_profit),
    cashProfitCents: Number(row.cash_profit),
    realProfitCents: Number(row.real_profit),
    entries: row.entries,
    daysRecorded: row.days_recorded,
  };
}

/**
 * The figures every screen of the app uses (Home, Summary): income, expenses
 * without the hidden costs, profit (the "cash profit"), then the hidden costs
 * and the real profit after them.
 */
export interface Headline {
  incomeCents: number;
  expenseCents: number;
  hiddenCostCents: number;
  profitCents: number;
  realProfitCents: number;
  /** Profit ÷ income × 100; `null` when there was no income. */
  profitPct: number | null;
}

export function headlineOf(totals: Totals): Headline {
  const allCosts = totals.costOfSalesCents + totals.operatingCents + totals.ownerCostsCents;
  return {
    incomeCents: totals.incomeCents,
    expenseCents: allCosts - totals.hiddenCostsCents,
    hiddenCostCents: totals.hiddenCostsCents,
    profitCents: totals.cashProfitCents,
    realProfitCents: totals.realProfitCents,
    profitPct: totals.incomeCents > 0 ? (totals.cashProfitCents / totals.incomeCents) * 100 : null,
  };
}

/** How each figure moved against an earlier period (percent; `null` = nothing to compare with). */
export interface Changes {
  income: number | null;
  expenses: number | null;
  profit: number | null;
  realProfit: number | null;
}

export function changesBetween(now: Headline, before: Headline): Changes {
  return {
    income: changePct(now.incomeCents, before.incomeCents),
    expenses: changePct(now.expenseCents, before.expenseCents),
    profit: changePct(now.profitCents, before.profitCents),
    realProfit: changePct(now.realProfitCents, before.realProfitCents),
  };
}

// ------------------------------------------------------------------------------ categories

/** The lines a category can belong to in the Profit & Loss statement (`categories.pnl_line`). */
export const PNL_LINES = ["sales", "other_income", "cost_of_sales", "operating", "owner"] as const;
export type PnlLine = (typeof PNL_LINES)[number];

function isPnlLine(value: string | null): value is PnlLine {
  return (PNL_LINES as readonly (string | null)[]).includes(value);
}

/** One category's total in a period, with its share of its side (money in or money out). */
export interface CategoryLine {
  /** `categoryId ?? key`: the same category in two periods has the same ref. */
  ref: string;
  categoryId: string | null;
  /** The default key ("stock"); `null` for a category the owner made. */
  key: string | null;
  /** The owner's own name; `null` for a default category. */
  name: string | null;
  hidden: boolean;
  /** The line of the Profit & Loss statement the category belongs to; `null` for an entry with no category. */
  pnlLine: PnlLine | null;
  totalCents: number;
  /** Percent of all money in (or all money out), `null` when that is 0. */
  sharePct: number | null;
}

function lineOf(row: CategoryRow): CategoryLine {
  return {
    ref: row.category_id ?? row.key ?? "other",
    categoryId: row.category_id,
    key: row.key,
    name: row.name,
    hidden: row.counts_as === "hidden_cost",
    pnlLine: isPnlLine(row.pnl_line) ? row.pnl_line : null,
    totalCents: Number(row.total),
    sharePct: row.share === null ? null : Number(row.share),
  };
}

/** Money-out categories, biggest first. */
export function expenseLines(rows: readonly CategoryRow[]): CategoryLine[] {
  return rows.filter((row) => row.type === "expense").map(lineOf).toSorted((a, b) => b.totalCents - a.totalCents);
}

/** Money-in categories, biggest first. */
export function incomeLines(rows: readonly CategoryRow[]): CategoryLine[] {
  return rows.filter((row) => row.type === "income").map(lineOf).toSorted((a, b) => b.totalCents - a.totalCents);
}

// ---------------------------------------------------------------------------------- per day

/** One day (or month) of the record. */
export interface PeriodPoint {
  date: IsoDate;
  incomeCents: number;
  /** Costs without the hidden ones. */
  expenseCents: number;
  /** Income − those costs: the cash profit. */
  profitCents: number;
  /** After the hidden costs too. */
  realProfitCents: number;
  entriesOnDays: number;
}

export function pointOf(row: PeriodRow): PeriodPoint {
  const income = Number(row.income);
  const expenses = Number(row.expenses);
  const hidden = Number(row.hidden_costs);
  return {
    date: row.period,
    incomeCents: income,
    expenseCents: expenses - hidden,
    profitCents: income - (expenses - hidden),
    realProfitCents: income - expenses,
    entriesOnDays: row.days_recorded,
  };
}

// -------------------------------------------------------------------------------- 1. daily

export interface DayEntry {
  id: string;
  type: "income" | "expense";
  /** The category the entry points to (its id). */
  categoryRef: string;
  amountCents: number;
  note: string | null;
  createdAt: string;
}

export interface DailyReport {
  kind: "daily";
  date: IsoDate;
  headline: Headline;
  /** The same weekday a week earlier; `null` when nothing was recorded then. */
  lastWeek: Headline | null;
  profitChangeVsLastWeek: number | null;
  /** Money out by category, biggest first. */
  expenses: CategoryLine[];
  entries: DayEntry[];
  daysRecorded: number;
}

/** "Top 3 first": how many of the day's costs are marked as the biggest. */
export const DAILY_TOP_COSTS = 3;

export function buildDailyReport(input: {
  date: IsoDate;
  today: Totals;
  lastWeek: Totals;
  categories: readonly CategoryRow[];
  entries: readonly DayEntry[];
}): DailyReport {
  const headline = headlineOf(input.today);
  const lastWeek = input.lastWeek.entries > 0 ? headlineOf(input.lastWeek) : null;
  return {
    kind: "daily",
    date: input.date,
    headline,
    lastWeek,
    profitChangeVsLastWeek: lastWeek ? changePct(headline.profitCents, lastWeek.profitCents) : null,
    expenses: expenseLines(input.categories),
    entries: input.entries.toSorted((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0)),
    daysRecorded: input.today.daysRecorded,
  };
}

// ------------------------------------------------------------------------------- 2. monthly

export interface MonthlyReport {
  kind: "monthly";
  month: string;
  headline: Headline;
  /** Last month's figures; `null` when nothing was recorded last month. */
  previous: Headline | null;
  changes: Changes | null;
  /** Every day of the month in order, empty days included. */
  days: PeriodPoint[];
  /** The best and the weakest day among the days with records (`weakest` is `null` when only one day has records). */
  best: PeriodPoint | null;
  weakest: PeriodPoint | null;
  /** The 5 biggest costs. */
  topCosts: CategoryLine[];
  daysRecorded: number;
  daysInMonth: number;
}

export const MONTHLY_TOP_COSTS = 5;

export function buildMonthlyReport(input: {
  month: string;
  current: Totals;
  previous: Totals;
  byDay: readonly PeriodRow[];
  categories: readonly CategoryRow[];
}): MonthlyReport {
  const headline = headlineOf(input.current);
  const previous = input.previous.entries > 0 ? headlineOf(input.previous) : null;
  const days = input.byDay.map(pointOf);
  const recorded = days.filter((day) => day.entriesOnDays > 0);
  const byProfit = recorded.toSorted((a, b) => b.profitCents - a.profitCents);
  const best = byProfit[0] ?? null;
  const weakest = byProfit.length > 1 ? (byProfit.at(-1) ?? null) : null;

  return {
    kind: "monthly",
    month: input.month,
    headline,
    previous,
    changes: previous ? changesBetween(headline, previous) : null,
    days,
    best,
    weakest,
    topCosts: expenseLines(input.categories).slice(0, MONTHLY_TOP_COSTS),
    daysRecorded: input.current.daysRecorded,
    daysInMonth: days.length,
  };
}

// ------------------------------------------------------------------------------ 3. expenses

export interface ExpenseLine extends CategoryLine {
  /** The same category in the period before. */
  previousCents: number;
  /** `null` when the period before had nothing in this category. */
  changePct: number | null;
}

export interface ExpenseReport {
  kind: "expenses";
  period: Period;
  totalCents: number;
  hiddenTotalCents: number;
  /** Largest first; hidden costs are marked. */
  lines: ExpenseLine[];
  /** The whole period before, so the screen can say "vs the period before". */
  previousTotalCents: number;
  totalChangePct: number | null;
  daysRecorded: number;
}

export function buildExpenseReport(input: {
  period: Period;
  categories: readonly CategoryRow[];
  previousCategories: readonly CategoryRow[];
  daysRecorded: number;
}): ExpenseReport {
  const now = expenseLines(input.categories);
  const before = expenseLines(input.previousCategories);
  const beforeByRef = new Map(before.map((line) => [line.ref, line.totalCents]));
  const totalCents = now.reduce((sum, line) => sum + line.totalCents, 0);
  const previousTotalCents = before.reduce((sum, line) => sum + line.totalCents, 0);

  return {
    kind: "expenses",
    period: input.period,
    totalCents,
    hiddenTotalCents: now.filter((line) => line.hidden).reduce((sum, line) => sum + line.totalCents, 0),
    lines: now.map((line) => {
      const previousCents = beforeByRef.get(line.ref) ?? 0;
      return { ...line, previousCents, changePct: changePct(line.totalCents, previousCents) };
    }),
    previousTotalCents,
    totalChangePct: changePct(totalCents, previousTotalCents),
    daysRecorded: input.daysRecorded,
  };
}

// ---------------------------------------------------------------------------- 4. real profit

/** A hidden cost this big (percent of sales) gets a tip under the table. */
export const BIG_HIDDEN_COST_PCT = 2;

export interface HiddenCostLine {
  ref: string;
  key: string | null;
  name: string | null;
  amountCents: number;
  /** Percent of sales; `null` when there were no sales. */
  percentOfSales: number | null;
}

export interface RealProfitReport {
  kind: "real_profit";
  period: Period;
  salesCents: number;
  /** Profit before the hidden costs (the cash profit). */
  cashProfitCents: number;
  /** The hidden costs that were paid, biggest first. */
  hiddenCosts: HiddenCostLine[];
  hiddenTotalCents: number;
  realProfitCents: number;
  /** The hidden costs big enough for a tip. */
  tips: HiddenCostLine[];
  daysRecorded: number;
}

export function buildRealProfitReport(input: {
  period: Period;
  totals: Totals;
  categories: readonly CategoryRow[];
}): RealProfitReport {
  const sales = input.totals.salesCents;
  const hiddenCosts = expenseLines(input.categories)
    .filter((line) => line.hidden && line.totalCents > 0)
    .map(
      (line): HiddenCostLine => ({
        ref: line.ref,
        key: line.key,
        name: line.name,
        amountCents: line.totalCents,
        percentOfSales: sales > 0 ? (line.totalCents / sales) * 100 : null,
      }),
    );

  return {
    kind: "real_profit",
    period: input.period,
    salesCents: sales,
    cashProfitCents: input.totals.cashProfitCents,
    hiddenCosts,
    hiddenTotalCents: input.totals.hiddenCostsCents,
    realProfitCents: input.totals.realProfitCents,
    tips: hiddenCosts.filter((line) => line.percentOfSales !== null && line.percentOfSales >= BIG_HIDDEN_COST_PCT),
    daysRecorded: input.totals.daysRecorded,
  };
}

export type FreeReport = DailyReport | MonthlyReport | ExpenseReport | RealProfitReport;
