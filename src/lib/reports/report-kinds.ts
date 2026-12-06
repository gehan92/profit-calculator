/**
 * The 8 reports of spec D10, with the plan and the feature switch of each. A
 * report shows only while the admin has its switch On (Admin → Features); the
 * Pro reports also need the Pro plan.
 */
export const REPORT_KINDS = [
  "daily",
  "monthly",
  "expenses",
  "real_profit",
  "pnl",
  "bank",
  "products",
  "year_end",
] as const;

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

export const REPORT_KIND_INFO: Readonly<Record<ReportKind, ReportKindInfo>> = {
  daily: { kind: "daily", slug: "daily", switchKey: "report_daily", plan: "free", fileTitle: "DailyReport" },
  monthly: { kind: "monthly", slug: "monthly", switchKey: "report_monthly", plan: "free", fileTitle: "MonthlyReport" },
  expenses: { kind: "expenses", slug: "expenses", switchKey: "report_expenses", plan: "free", fileTitle: "ExpenseReport" },
  real_profit: { kind: "real_profit", slug: "real-profit", switchKey: "report_real_profit", plan: "free", fileTitle: "RealProfitReport" },
  pnl: { kind: "pnl", slug: "profit-and-loss", switchKey: "report_pnl", plan: "pro", fileTitle: "ProfitLoss" },
  bank: { kind: "bank", slug: "bank", switchKey: "report_bank", plan: "pro", fileTitle: "BankReport" },
  products: { kind: "products", slug: "products", switchKey: "report_products", plan: "pro", fileTitle: "ProductReport" },
  year_end: { kind: "year_end", slug: "year-end", switchKey: "report_year_end", plan: "pro", fileTitle: "YearEndReport" },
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

/** True for the 4 reports that belong to the Pro plan. */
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
