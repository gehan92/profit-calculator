import type { SupabaseClient } from "@supabase/supabase-js";
import { EntryRepository } from "@/lib/entries/entry-repository";
import type { IsoDate } from "@/lib/dates";
import {
  monthPeriod,
  previousMonth,
  previousPeriod,
  sameDayLastWeek,
  sameDaysLastYear,
} from "@/lib/report-periods";
import type { Database } from "@/lib/supabase/types";
import {
  buildBankReport,
  buildPnlReport,
  buildProductsReport,
  buildYearEndReport,
} from "./pro-report-model";
import {
  buildDailyReport,
  buildExpenseReport,
  buildMonthlyReport,
  buildRealProfitReport,
  type DayEntry,
} from "./report-model";
import type { ReportKind } from "./report-kinds";
import { parseReportRequest, type ReportRequest, type SearchParams } from "./report-params";
import { ReportRepository, type ShopReportSettings } from "./report-repository";
import type { Report } from "./report-types";
import { loadStockReport } from "./stock-report-loader";
import type { StockReportSize } from "./stock-report-repository";

/** A report and a flag saying the numbers are not complete (a day with more records than one page holds). */
export interface LoadedReport {
  report: Report;
  truncated: boolean;
}

/** What the shop says that some reports need: its low-margin limit, its tax year and the day it started. */
export interface ReportShopFacts {
  /** The shop's "Low margin" limit in percent (Settings). */
  lowMarginPct: number;
  /** 1 = January … 12 = December. */
  yearStartMonth: number;
  startedOn: IsoDate;
  /** The shop's owner, to say whether the owner or somebody else wrote a stock line down. */
  ownerId: string;
}

/**
 * Collects what one report needs and builds it. Everything is asked in parallel
 * through the person's own login (so Row Level Security and the role check in the
 * database apply), and the numbers come from the same report functions for the
 * screen, the print page, the PDF and the Excel file. `size` is how many lines a
 * stock report may load (an Excel file takes more than the screen).
 */
export async function loadReport(
  db: SupabaseClient<Database>,
  businessId: string,
  request: ReportRequest,
  facts: ReportShopFacts,
  size: StockReportSize = "page",
): Promise<LoadedReport> {
  const reports = new ReportRepository(db);
  const { period } = request;

  switch (request.kind) {
    case "daily": {
      const [today, lastWeek, categories, day] = await Promise.all([
        reports.totals(businessId, period),
        reports.totals(businessId, { start: sameDayLastWeek(request.date), end: sameDayLastWeek(request.date) }),
        reports.categories(businessId, period),
        new EntryRepository(db).listDay(businessId, request.date),
      ]);
      const entries: DayEntry[] = day.entries.map((entry) => ({
        id: entry.id,
        type: entry.type,
        categoryRef: entry.category,
        amountCents: entry.amountCents,
        note: entry.note,
        createdAt: entry.createdAt,
      }));
      return {
        report: buildDailyReport({ date: request.date, today, lastWeek, categories, entries }),
        truncated: day.truncated,
      };
    }

    case "monthly": {
      const [current, previous, byDay, categories] = await Promise.all([
        reports.totals(businessId, period),
        reports.totals(businessId, monthPeriod(previousMonth(request.month))),
        reports.series(businessId, period, "day"),
        reports.categories(businessId, period),
      ]);
      return {
        report: buildMonthlyReport({ month: request.month, current, previous, byDay, categories }),
        truncated: false,
      };
    }

    case "expenses": {
      const [totals, categories, previousCategories] = await Promise.all([
        reports.totals(businessId, period),
        reports.categories(businessId, period),
        reports.categories(businessId, previousPeriod(period)),
      ]);
      return {
        report: buildExpenseReport({ period, categories, previousCategories, daysRecorded: totals.daysRecorded }),
        truncated: false,
      };
    }

    case "real_profit": {
      const [totals, categories] = await Promise.all([
        reports.totals(businessId, period),
        reports.categories(businessId, period),
      ]);
      return { report: buildRealProfitReport({ period, totals, categories }), truncated: false };
    }

    case "pnl": {
      const comparePeriod =
        request.compare === "before" ? previousPeriod(period) : request.compare === "year" ? sameDaysLastYear(period) : null;
      const [current, categories, previous, previousCategories] = await Promise.all([
        reports.totals(businessId, period),
        reports.categories(businessId, period),
        comparePeriod ? reports.totals(businessId, comparePeriod) : null,
        comparePeriod ? reports.categories(businessId, comparePeriod) : null,
      ]);
      return {
        report: buildPnlReport({ period, compare: request.compare, comparePeriod, current, previous, categories, previousCategories }),
        truncated: false,
      };
    }

    case "products": {
      const [totals, rows] = await Promise.all([reports.totals(businessId, period), reports.products(businessId, period)]);
      return { report: buildProductsReport({ period, rows, totals, lowMarginPct: facts.lowMarginPct }), truncated: false };
    }

    case "year_end": {
      const [totals, categories, byMonth, rows] = await Promise.all([
        reports.totals(businessId, period),
        reports.categories(businessId, period),
        reports.series(businessId, period, "month"),
        reports.products(businessId, period),
      ]);
      const products = buildProductsReport({ period, rows, totals, lowMarginPct: facts.lowMarginPct });
      return {
        report: buildYearEndReport({
          period,
          startYear: request.year,
          startMonth: facts.yearStartMonth,
          totals,
          categories,
          byMonth,
          products,
        }),
        truncated: false,
      };
    }

    case "bank": {
      const [totals, categories, byMonth] = await Promise.all([
        reports.totals(businessId, period),
        reports.categories(businessId, period),
        reports.series(businessId, period, "month"),
      ]);
      return {
        report: buildBankReport({ months: request.months, period, totals, categories, byMonth, startedOn: facts.startedOn }),
        truncated: false,
      };
    }

    case "stock_on_hand":
    case "stock_movement":
    case "stock_purchases":
    case "stock_batch_profit":
    case "stock_slow":
    case "stock_expiry":
    case "stock_losses":
    case "stock_count":
      return loadStockReport(db, businessId, request, facts, size);
  }
}

/** What a page, a print page or a download needs before it can build a report. */
export interface PreparedReport {
  request: ReportRequest;
  settings: ShopReportSettings;
  facts: ReportShopFacts;
}

/**
 * Reads the shop's report settings (its tax year, report details, logo) and, with
 * them, works out which report and which days the address asks for. The settings
 * come first because the tax year of a Year-end report depends on them.
 */
export async function prepareReport(
  db: SupabaseClient<Database>,
  business: { id: string; low_margin_pct: number },
  kind: ReportKind,
  search: SearchParams,
  today: IsoDate,
): Promise<PreparedReport> {
  const settings = await new ReportRepository(db).settings(business.id);
  return {
    settings,
    request: parseReportRequest(kind, search, today, { yearStartMonth: settings.yearStartMonth }),
    facts: {
      lowMarginPct: business.low_margin_pct,
      yearStartMonth: settings.yearStartMonth,
      startedOn: settings.startedOn,
      ownerId: settings.ownerId,
    },
  };
}
