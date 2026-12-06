import type { BankReport, PnlReport, ProductsReport, YearEndReport } from "./pro-report-model";
import type { DailyReport, ExpenseReport, MonthlyReport, RealProfitReport } from "./report-model";

/**
 * The plain sentence at the top of every report (spec D10: "You made Rs 72,000
 * real profit in November, 12% more than October."). The wording is in the
 * messages ("reports.*.sentence"); this decides which case applies, so the
 * choice is the same in every language and can be tested.
 */

export type Compare = "up" | "down" | "same" | "none";

/** A change smaller than this (in percent) reads as "about the same". */
const SAME_BELOW_PCT = 0.5;

function compareOf(change: number | null, both: { now: number; before: number }): Compare {
  // "12% more" is only said for two good periods; against a loss or from nothing there is nothing fair to say.
  if (change === null || both.now <= 0 || both.before <= 0) return "none";
  if (Math.abs(change) < SAME_BELOW_PCT) return "same";
  return change > 0 ? "up" : "down";
}

export interface DailySentence {
  state: "none" | "profit" | "loss";
  /** "same" is not worded for a day: it reads as no comparison. */
  compare: "up" | "down" | "none";
  /** The size of the change, in percent, when `compare` is not "none". */
  pct: number | null;
}

export function dailySentence(report: DailyReport): DailySentence {
  if (report.entries.length === 0) return { state: "none", compare: "none", pct: null };
  const profit = report.headline.profitCents;
  const state = profit >= 0 ? "profit" : "loss";
  const compare = report.lastWeek
    ? compareOf(report.profitChangeVsLastWeek, { now: profit, before: report.lastWeek.profitCents })
    : "none";
  return {
    state,
    compare: state === "profit" && (compare === "up" || compare === "down") ? compare : "none",
    pct: report.profitChangeVsLastWeek === null ? null : Math.abs(report.profitChangeVsLastWeek),
  };
}

export interface MonthlySentence {
  state: "none" | "profit" | "loss";
  compare: Compare;
  pct: number | null;
}

export function monthlySentence(report: MonthlyReport): MonthlySentence {
  if (report.daysRecorded === 0) return { state: "none", compare: "none", pct: null };
  const real = report.headline.realProfitCents;
  const state = real >= 0 ? "profit" : "loss";
  const change = report.changes?.realProfit ?? null;
  const compare = report.previous
    ? compareOf(change, { now: real, before: report.previous.realProfitCents })
    : "none";
  return { state, compare: state === "profit" ? compare : "none", pct: change === null ? null : Math.abs(change) };
}

export interface ExpenseSentence {
  state: "none" | "some";
}

export function expenseSentence(report: ExpenseReport): ExpenseSentence {
  return { state: report.totalCents > 0 ? "some" : "none" };
}

export interface RealProfitSentence {
  /** none: nothing recorded; clean: no hidden costs; profit: hidden costs taken off; loss: below zero after them. */
  state: "none" | "clean" | "profit" | "loss";
}

export function realProfitSentence(report: RealProfitReport): RealProfitSentence {
  if (report.daysRecorded === 0) return { state: "none" };
  if (report.realProfitCents < 0) return { state: "loss" };
  return { state: report.hiddenTotalCents > 0 ? "profit" : "clean" };
}

export interface PnlSentence {
  /** none: nothing recorded; profit: profit kept in the business; loss: it lost money. */
  state: "none" | "profit" | "loss";
}

export function pnlSentence(report: PnlReport): PnlSentence {
  if (report.daysRecorded === 0) return { state: "none" };
  return { state: report.current.keptCents < 0 ? "loss" : "profit" };
}

export interface ProductsSentence {
  /** none: no sale named a product; some: there is a best product. */
  state: "none" | "some";
  /** How many products sold at a loss. */
  lossCount: number;
}

export function productsSentence(report: ProductsReport): ProductsSentence {
  return { state: report.lines.length === 0 ? "none" : "some", lossCount: report.lossMakers.length };
}

export interface YearEndSentence {
  state: "none" | "profit" | "loss";
}

export function yearEndSentence(report: YearEndReport): YearEndSentence {
  if (report.daysRecorded === 0) return { state: "none" };
  return { state: report.statement.keptCents < 0 ? "loss" : "profit" };
}

export interface BankSentence {
  state: "none" | "profit" | "loss";
}

export function bankSentence(report: BankReport): BankSentence {
  if (report.recordedMonths === 0) return { state: "none" };
  return { state: report.averageRealProfitCents < 0 ? "loss" : "profit" };
}
