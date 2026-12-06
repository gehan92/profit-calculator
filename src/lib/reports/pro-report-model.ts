import type { IsoDate } from "@/lib/dates";
import { changePct, monthPeriod, type Period } from "@/lib/report-periods";
import type { Database } from "@/lib/supabase/types";
import {
  expenseLines,
  type CategoryLine,
  type CategoryRow,
  type PeriodRow,
  type Totals,
} from "./report-model";

/**
 * What the 4 Pro reports say (spec D10: Profit & Loss, Bank-ready, Product,
 * Year-end), as plain numbers in cents built from the same report functions as
 * the free reports. Words are made by the components, in the reader's language.
 */

export type ProductRow = Database["public"]["Functions"]["report_products"]["Returns"][number];

// ----------------------------------------------------------------------- the P&L statement

/**
 * The Profit & Loss statement (spec D10 report 5), cash basis: money counts
 * when it is received or paid, and stock when it is bought.
 */
export interface Statement {
  salesCents: number;
  otherIncomeCents: number;
  incomeCents: number;
  /** Stock, ingredients, fuel. */
  costOfSalesCents: number;
  grossProfitCents: number;
  /** Gross profit ÷ total income × 100; `null` without income. */
  grossMarginPct: number | null;
  /** Rent, electricity, transport, wastage and the rest. */
  operatingCents: number;
  netBeforeDrawingsCents: number;
  /** Owner salary, family use. */
  drawingsCents: number;
  /** "Profit kept in the business": the same figure as the real profit card. */
  keptCents: number;
}

export function statementOf(totals: Totals): Statement {
  return {
    salesCents: totals.salesCents,
    otherIncomeCents: totals.otherIncomeCents,
    incomeCents: totals.incomeCents,
    costOfSalesCents: totals.costOfSalesCents,
    grossProfitCents: totals.grossProfitCents,
    grossMarginPct: totals.incomeCents > 0 ? (totals.grossProfitCents / totals.incomeCents) * 100 : null,
    operatingCents: totals.operatingCents,
    netBeforeDrawingsCents: totals.grossProfitCents - totals.operatingCents,
    drawingsCents: totals.ownerCostsCents,
    keptCents: totals.realProfitCents,
  };
}

/** One operating cost, each on its own line of the statement. */
export interface OperatingLine {
  ref: string;
  key: string | null;
  name: string | null;
  hidden: boolean;
  currentCents: number;
  /** The same cost in the period it is compared with; `null` when there is no comparison. */
  previousCents: number | null;
}

/** The categories that sit in "Operating expenses" (an entry with no category counts there too). */
function operatingOnly(rows: readonly CategoryRow[]): CategoryLine[] {
  return expenseLines(rows).filter((line) => (line.pnlLine ?? "operating") === "operating");
}

/** The operating costs of the period and, when compared, of the other period, side by side, biggest first. */
export function operatingLines(current: readonly CategoryRow[], previous: readonly CategoryRow[] | null): OperatingLine[] {
  const now = operatingOnly(current);
  const before = previous ? operatingOnly(previous) : null;
  const beforeByRef = new Map((before ?? []).map((line) => [line.ref, line]));
  const seen = new Set<string>();

  const lines: OperatingLine[] = now.map((line) => {
    seen.add(line.ref);
    return {
      ref: line.ref,
      key: line.key,
      name: line.name,
      hidden: line.hidden,
      currentCents: line.totalCents,
      previousCents: before ? (beforeByRef.get(line.ref)?.totalCents ?? 0) : null,
    };
  });
  // A cost that was only in the other period still has its line (0 now).
  for (const line of before ?? []) {
    if (seen.has(line.ref)) continue;
    lines.push({ ref: line.ref, key: line.key, name: line.name, hidden: line.hidden, currentCents: 0, previousCents: line.totalCents });
  }
  return lines.toSorted((a, b) => b.currentCents - a.currentCents || (b.previousCents ?? 0) - (a.previousCents ?? 0));
}

// ------------------------------------------------------------------------ 5. profit and loss

/** What the P&L is compared with: nothing, the period before, or the same days a year earlier. */
export const COMPARE_MODES = ["none", "before", "year"] as const;
export type CompareMode = (typeof COMPARE_MODES)[number];

export interface PnlReport {
  kind: "pnl";
  period: Period;
  compare: CompareMode;
  /** The days of the comparison column; `null` without one. */
  comparePeriod: Period | null;
  current: Statement;
  previous: Statement | null;
  operating: OperatingLine[];
  daysRecorded: number;
}

export function buildPnlReport(input: {
  period: Period;
  compare: CompareMode;
  comparePeriod: Period | null;
  current: Totals;
  previous: Totals | null;
  categories: readonly CategoryRow[];
  previousCategories: readonly CategoryRow[] | null;
}): PnlReport {
  const comparing = input.compare !== "none" && input.comparePeriod !== null && input.previous !== null;
  return {
    kind: "pnl",
    period: input.period,
    compare: comparing ? input.compare : "none",
    comparePeriod: comparing ? input.comparePeriod : null,
    current: statementOf(input.current),
    previous: comparing && input.previous ? statementOf(input.previous) : null,
    operating: operatingLines(input.categories, comparing ? input.previousCategories : null),
    daysRecorded: input.current.daysRecorded,
  };
}

// ------------------------------------------------------------------------- 7. product report

/** Below this margin a product is "Low"; at a loss it is "Loss" (spec D1.1). */
export type ProductHealth = "ok" | "low" | "loss";

export interface ProductLine {
  id: string;
  name: string;
  /** "own": made or sold by the shop under its own name; "company": from a company. */
  kind: "own" | "company";
  companyName: string | null;
  quantity: number;
  salesCents: number;
  /** Estimated from the product's current cost price. */
  estCostCents: number;
  profitCents: number;
  /** Profit ÷ sales × 100; `null` without sales. */
  marginPct: number | null;
  health: ProductHealth;
}

export function productLineOf(row: ProductRow, lowMarginPct: number): ProductLine {
  const profitCents = Number(row.profit);
  const marginPct = row.margin_pct === null ? null : Number(row.margin_pct);
  return {
    id: row.product_id,
    name: row.name,
    kind: row.kind === "company" ? "company" : "own",
    companyName: row.company_name,
    quantity: Number(row.qty),
    salesCents: Number(row.sales),
    estCostCents: Number(row.est_cost),
    profitCents,
    marginPct,
    health: profitCents < 0 ? "loss" : marginPct !== null && marginPct < lowMarginPct ? "low" : "ok",
  };
}

/** How many products the "best" and the "worst" lists hold. */
export const PRODUCT_TOP = 5;

export interface ProductsReport {
  kind: "products";
  period: Period;
  /** Every product that sold, most profit first. */
  lines: ProductLine[];
  best: ProductLine[];
  /** The lowest profits that are not already in `best`, lowest first. */
  worst: ProductLine[];
  /** Products that sold at a loss, the biggest loss first. */
  lossMakers: ProductLine[];
  productSalesCents: number;
  /** All the shop's sales in the period. */
  salesCents: number;
  /** The share of sales that picked a product ("17% of sales name a product"); `null` without sales. */
  namedSharePct: number | null;
  /** The shop's "Low margin" limit (percent). */
  lowMarginPct: number;
  daysRecorded: number;
}

export function buildProductsReport(input: {
  period: Period;
  rows: readonly ProductRow[];
  totals: Totals;
  lowMarginPct: number;
}): ProductsReport {
  const lines = input.rows.map((row) => productLineOf(row, input.lowMarginPct)).toSorted((a, b) => b.profitCents - a.profitCents);
  const productSalesCents = lines.reduce((sum, line) => sum + line.salesCents, 0);
  const sales = input.totals.salesCents;

  return {
    kind: "products",
    period: input.period,
    lines,
    best: lines.slice(0, PRODUCT_TOP),
    worst: lines.slice(PRODUCT_TOP).slice(-PRODUCT_TOP).toReversed(),
    lossMakers: lines.filter((line) => line.health === "loss").toReversed(),
    productSalesCents,
    salesCents: sales,
    namedSharePct: sales > 0 ? Math.min(100, (productSalesCents / sales) * 100) : null,
    lowMarginPct: input.lowMarginPct,
    daysRecorded: input.totals.daysRecorded,
  };
}

// ------------------------------------------------------------- months (bank and year-end)

/** One calendar month of the record. */
export interface MonthRow {
  /** "2026-11". */
  month: string;
  incomeCents: number;
  /** Every cost, hidden ones included. */
  expenseCents: number;
  /** Income − every cost: the real profit. */
  profitCents: number;
  daysRecorded: number;
  /** Any record at all; a month with none shows 0 and "no records". */
  recorded: boolean;
}

export function monthRowOf(row: PeriodRow): MonthRow {
  const incomeCents = Number(row.income);
  const expenseCents = Number(row.expenses);
  return {
    month: row.period.slice(0, 7),
    incomeCents,
    expenseCents,
    profitCents: incomeCents - expenseCents,
    daysRecorded: row.days_recorded,
    recorded: row.days_recorded > 0,
  };
}

const average = (values: readonly number[]) => (values.length === 0 ? 0 : Math.round(values.reduce((a, b) => a + b, 0) / values.length));

// --------------------------------------------------------------------------- 8. year-end

/** How many products the year-end report lists. */
export const YEAR_END_TOP_PRODUCTS = 10;

export interface YearEndReport {
  kind: "year_end";
  /** The tax year: its first and last day. */
  period: Period;
  /** The calendar year the tax year starts in (2026 for 2026/27). */
  startYear: number;
  /** The first month of the tax year (4 = April). */
  startMonth: number;
  statement: Statement;
  operating: OperatingLine[];
  months: MonthRow[];
  /** Every cost category, biggest first (hidden ones marked). */
  expenses: CategoryLine[];
  hiddenCosts: CategoryLine[];
  hiddenTotalCents: number;
  topProducts: ProductLine[];
  daysRecorded: number;
}

export function buildYearEndReport(input: {
  period: Period;
  startYear: number;
  startMonth: number;
  totals: Totals;
  categories: readonly CategoryRow[];
  byMonth: readonly PeriodRow[];
  products: ProductsReport;
}): YearEndReport {
  const expenses = expenseLines(input.categories);
  return {
    kind: "year_end",
    period: input.period,
    startYear: input.startYear,
    startMonth: input.startMonth,
    statement: statementOf(input.totals),
    operating: operatingLines(input.categories, null),
    months: input.byMonth.map(monthRowOf),
    expenses,
    hiddenCosts: expenses.filter((line) => line.hidden && line.totalCents > 0),
    hiddenTotalCents: input.totals.hiddenCostsCents,
    topProducts: input.products.lines.slice(0, YEAR_END_TOP_PRODUCTS),
    daysRecorded: input.totals.daysRecorded,
  };
}

// ----------------------------------------------------------------------------- 6. bank-ready

/** The two lengths a bank-ready report can cover. */
export const BANK_MONTHS = [6, 12] as const;
export type BankMonths = (typeof BANK_MONTHS)[number];

/** The trend: the average real profit of the last 3 months with records against the first 3. */
export interface BankTrend {
  firstAverageCents: number;
  lastAverageCents: number;
  /** `null` when the first average is 0. */
  changePct: number | null;
}

export interface BankReport {
  kind: "bank";
  months: BankMonths;
  /** The first day of the first month to the last day of the last complete month. */
  period: Period;
  monthRows: MonthRow[];
  /** How many of the months have any record: the averages are over these months. */
  recordedMonths: number;
  averageIncomeCents: number;
  averageRealProfitCents: number;
  /** Real profit ÷ income over the whole period; `null` without income. */
  marginPct: number | null;
  best: MonthRow | null;
  lowest: MonthRow | null;
  trend: BankTrend | null;
  /** The P&L for the whole period (page 2). */
  statement: Statement;
  operating: OperatingLine[];
  expenses: CategoryLine[];
  daysRecorded: number;
  /** The day the shop started using Profit Calculator ("Recording on Profit Calculator since"). */
  startedOn: IsoDate;
}

export function buildBankReport(input: {
  months: BankMonths;
  period: Period;
  totals: Totals;
  categories: readonly CategoryRow[];
  byMonth: readonly PeriodRow[];
  startedOn: IsoDate;
}): BankReport {
  const monthRows = input.byMonth.map(monthRowOf);
  const recorded = monthRows.filter((row) => row.recorded);
  const byProfit = recorded.toSorted((a, b) => b.profitCents - a.profitCents);
  const statement = statementOf(input.totals);

  const first = monthRows.slice(0, 3).filter((row) => row.recorded);
  const last = monthRows.slice(-3).filter((row) => row.recorded);
  const trend: BankTrend | null =
    first.length > 0 && last.length > 0
      ? (() => {
          const firstAverageCents = average(first.map((row) => row.profitCents));
          const lastAverageCents = average(last.map((row) => row.profitCents));
          return { firstAverageCents, lastAverageCents, changePct: changePct(lastAverageCents, firstAverageCents) };
        })()
      : null;

  return {
    kind: "bank",
    months: input.months,
    period: input.period,
    monthRows,
    recordedMonths: recorded.length,
    averageIncomeCents: average(recorded.map((row) => row.incomeCents)),
    averageRealProfitCents: average(recorded.map((row) => row.profitCents)),
    marginPct: statement.incomeCents > 0 ? (statement.keptCents / statement.incomeCents) * 100 : null,
    best: byProfit[0] ?? null,
    lowest: byProfit.length > 1 ? (byProfit.at(-1) ?? null) : null,
    trend,
    statement,
    operating: operatingLines(input.categories, null),
    expenses: expenseLines(input.categories),
    daysRecorded: input.totals.daysRecorded,
    startedOn: input.startedOn,
  };
}

/**
 * The totals printed on a bank-ready report, kept with its check code so the
 * public check page can say what the paper must show (spec D10: "the row stores
 * only the totals printed on the report"). Cents; no category, entry or note.
 */
export interface BankCheckSummary {
  currency: string;
  months: number;
  totalIncomeCents: number;
  totalRealProfitCents: number;
  averageIncomeCents: number;
  averageRealProfitCents: number;
  marginPct: number | null;
  daysRecorded: number;
}

export function bankCheckSummary(report: BankReport, currency: string): BankCheckSummary {
  return {
    currency,
    months: report.months,
    totalIncomeCents: report.statement.incomeCents,
    totalRealProfitCents: report.statement.keptCents,
    averageIncomeCents: report.averageIncomeCents,
    averageRealProfitCents: report.averageRealProfitCents,
    marginPct: report.marginPct === null ? null : Math.round(report.marginPct * 10) / 10,
    daysRecorded: report.daysRecorded,
  };
}

/** Reads a stored summary back; anything that is not one of ours gives `null`. */
export function parseBankCheckSummary(value: unknown): BankCheckSummary | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const num = (key: string) => (typeof v[key] === "number" && Number.isFinite(v[key]) ? (v[key] as number) : null);
  const currency = typeof v.currency === "string" ? v.currency : null;
  const months = num("months");
  const totalIncomeCents = num("totalIncomeCents");
  const totalRealProfitCents = num("totalRealProfitCents");
  const averageIncomeCents = num("averageIncomeCents");
  const averageRealProfitCents = num("averageRealProfitCents");
  const daysRecorded = num("daysRecorded");
  if (
    currency === null || months === null || totalIncomeCents === null || totalRealProfitCents === null ||
    averageIncomeCents === null || averageRealProfitCents === null || daysRecorded === null
  ) {
    return null;
  }
  return {
    currency,
    months,
    totalIncomeCents,
    totalRealProfitCents,
    averageIncomeCents,
    averageRealProfitCents,
    marginPct: num("marginPct"),
    daysRecorded,
  };
}

export type ProReport = PnlReport | ProductsReport | YearEndReport | BankReport;

/** The days a bank-ready report of `count` complete months ends on, given today: the last day of last month. */
export function bankPeriod(months: readonly string[]): Period {
  const first = months[0];
  const last = months.at(-1);
  if (!first || !last) throw new Error("A bank report needs at least one month");
  return { start: monthPeriod(first).start, end: monthPeriod(last).end };
}
