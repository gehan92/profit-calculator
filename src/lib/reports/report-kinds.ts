/**
 * The reports of spec D10 (8 money reports) and D11 (8 stock reports), with the
 * plan and the feature switch of each. A report shows only while the admin has its
 * switch On (Admin → Features); the Pro reports also need the Pro plan. The 8 stock
 * reports share one switch (`stock_reports`) and a shop must keep stock to see them.
 */
export const MONEY_REPORT_KINDS = [
  "daily",
  "monthly",
  "expenses",
  "real_profit",
  "pnl",
  "bank",
  "products",
  "year_end",
] as const;

export const STOCK_REPORT_KINDS = [
  "stock_on_hand",
  "stock_movement",
  "stock_purchases",
  "stock_batch_profit",
  "stock_slow",
  "stock_expiry",
  "stock_losses",
  "stock_count",
] as const;

export const REPORT_KINDS = [...MONEY_REPORT_KINDS, ...STOCK_REPORT_KINDS] as const;

export type ReportKind = (typeof REPORT_KINDS)[number];
export type ReportPlan = "free" | "pro";

export interface ReportKindInfo {
  kind: ReportKind;
  /** The text in the address: `/dashboard/reports/real-profit`. */
  slug: string;
  /** The feature switch in Admin → Features. */
  switchKey: string;
  plan: ReportPlan;
  /** The report's name in a file name ("MonthlyReport"): plain English letters in every language. */
  fileTitle: string;
}

/** The one switch of the 8 stock reports (Admin → Features). */
export const STOCK_REPORTS_SWITCH = "stock_reports";

export const REPORT_KIND_INFO: Readonly<Record<ReportKind, ReportKindInfo>> = {
  daily: { kind: "daily", slug: "daily", switchKey: "report_daily", plan: "free", fileTitle: "DailyReport" },
  monthly: { kind: "monthly", slug: "monthly", switchKey: "report_monthly", plan: "free", fileTitle: "MonthlyReport" },
  expenses: { kind: "expenses", slug: "expenses", switchKey: "report_expenses", plan: "free", fileTitle: "ExpenseReport" },
  real_profit: { kind: "real_profit", slug: "real-profit", switchKey: "report_real_profit", plan: "free", fileTitle: "RealProfitReport" },
  pnl: { kind: "pnl", slug: "profit-and-loss", switchKey: "report_pnl", plan: "pro", fileTitle: "ProfitLoss" },
  bank: { kind: "bank", slug: "bank", switchKey: "report_bank", plan: "pro", fileTitle: "BankReport" },
  products: { kind: "products", slug: "products", switchKey: "report_products", plan: "pro", fileTitle: "ProductReport" },
  year_end: { kind: "year_end", slug: "year-end", switchKey: "report_year_end", plan: "pro", fileTitle: "YearEndReport" },
  stock_on_hand: { kind: "stock_on_hand", slug: "stock-on-hand", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "StockOnHand" },
  stock_movement: { kind: "stock_movement", slug: "stock-movement", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "StockMovement" },
  stock_purchases: { kind: "stock_purchases", slug: "stock-purchases", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "PurchaseReport" },
  stock_batch_profit: { kind: "stock_batch_profit", slug: "stock-batch-profit", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "BatchProfit" },
  stock_slow: { kind: "stock_slow", slug: "slow-moving-stock", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "SlowMovingStock" },
  stock_expiry: { kind: "stock_expiry", slug: "stock-expiry", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "ExpiryReport" },
  stock_losses: { kind: "stock_losses", slug: "stock-losses", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "LossesReport" },
  stock_count: { kind: "stock_count", slug: "stock-count-report", switchKey: STOCK_REPORTS_SWITCH, plan: "pro", fileTitle: "StockCountReport" },
};

/** The switch for PDF downloads (free for ever, spec D10). */
export const PDF_SWITCH = "pdf_reports";

/** The switch for Excel downloads (Pro). */
export const EXCEL_SWITCH = "report_excel";

/** The switch for the monthly report by email (Pro). */
export const EMAIL_SWITCH = "report_email";

export function isReportKind(value: unknown): value is ReportKind {
  return typeof value === "string" && (REPORT_KINDS as readonly string[]).includes(value);
}

/** True for the 8 stock reports (spec D11). */
export function isStockKind(kind: ReportKind): kind is (typeof STOCK_REPORT_KINDS)[number] {
  return (STOCK_REPORT_KINDS as readonly string[]).includes(kind);
}

/** True for the reports that belong to the Pro plan (4 money reports and all 8 stock reports). */
export function isProReport(kind: ReportKind): boolean {
  return REPORT_KIND_INFO[kind].plan === "pro";
}

/** The report for an address text such as "real-profit"; `null` for anything else. */
export function kindFromSlug(slug: string): ReportKind | null {
  return REPORT_KINDS.find((kind) => REPORT_KIND_INFO[kind].slug === slug) ?? null;
}

export function slugOf(kind: ReportKind): string {
  return REPORT_KIND_INFO[kind].slug;
}
