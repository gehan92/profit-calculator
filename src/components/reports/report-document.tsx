import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { choiceFor, type BusinessType } from "@/lib/business/business-types";
import type { CategoryRow } from "@/lib/categories/category";
import type { IsoDate } from "@/lib/dates";
import { monthPeriod, periodDays, type Period } from "@/lib/report-periods";
import { hasReportDetails, type ReportDetails } from "@/lib/reports/report-details";
import { isProReport } from "@/lib/reports/report-kinds";
import { isStockReport, type Report } from "@/lib/reports/report-types";
import { BankBody } from "./bank-body";
import type { BankCheckInfo } from "./bank-check-box";
import { DailyBody } from "./daily-body";
import { ExpensesBody } from "./expenses-body";
import { getReportText } from "./get-report-text";
import { MonthlyBody } from "./monthly-body";
import { PnlBody } from "./pnl-body";
import { ProductsBody } from "./products-body";
import { RealProfitBody } from "./real-profit-body";
import { StockBody } from "./stock-bodies";
import { YearEndBody } from "./year-end-body";

export interface ReportShop {
  name: string;
  type: BusinessType;
  currency: string;
  details: ReportDetails;
  /** The shop's logo as a picture ready to draw (Pro), or `null`. */
  logo: string | null;
}

interface ReportDocumentProps {
  locale: AppLocale;
  shop: ReportShop;
  report: Report;
  categories: CategoryRow[];
  /** More records than could be loaded: say that the figures may be incomplete. */
  truncated: boolean;
  /** Today in the reader's calendar, to count "records on N of M days" only up to today. */
  today: IsoDate;
  /** The bank check code of a Bank-ready report that was downloaded or printed. */
  bankCheck?: BankCheckInfo | null;
  /**
   * "screen": the page in the app. "print": the A4 page for printing and the PDF,
   * whose footer (the ID, the page number, "not audited") is repeated on every
   * page by the print page itself.
   */
  variant: "screen" | "print";
}

/** The days a report covers, whatever its kind. */
export function periodOfReport(report: Report): Period {
  return report.kind === "daily" ? { start: report.date, end: report.date } : report.kind === "monthly" ? monthPeriod(report.month) : report.period;
}

/**
 * One report as a sheet of paper (spec D10 "What makes every report
 * professional"): the shop (and its logo, on Pro) and the report's name at the
 * top, one plain sentence, the numbers, the record check, and the footer. The
 * screen, the print page and the PDF all draw this same component, so they
 * cannot disagree.
 */
export async function ReportDocument({ locale, shop, report, categories, truncated, today, bankCheck = null, variant }: ReportDocumentProps) {
  const [t, tWelcome, text] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "welcome" }),
    getReportText(locale, shop.currency),
  ]);

  const period = periodOfReport(report);
  const upTo: Period = { start: period.start, end: period.end > today ? today : period.end };
  // A month that is not over yet counts only the days that have come: "9 of 14", not "9 of 30".
  const daysSoFar = upTo.end >= upTo.start ? periodDays(upTo) : 0;
  const details = shop.details;
  const periodLine = (): string => {
    switch (report.kind) {
      case "stock_on_hand":
        return t("stock.asAt", { date: text.day(report.asOf) });
      case "stock_count":
        return t("stock.countOn", { date: text.day(report.date) });
      case "stock_slow":
        return t("stock.slowLine", { days: report.days, date: text.day(report.asOf) });
      case "stock_expiry":
        return t("stock.expiryLine", { days: report.days, date: text.day(report.asOf) });
      default:
        return text.period(period, (values) => t("doc.range", values));
    }
  };

  return (
    <article lang={locale} className="report-paper space-y-6 rounded-2xl border border-neutral-300 bg-white p-4 text-neutral-900 [color-scheme:light] sm:p-8">
      <header className="space-y-1 border-b-2 border-neutral-800 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-xl font-bold break-words">{shop.name}</p>
            <p className="text-sm text-neutral-700">{tWelcome(`types.${choiceFor(shop.type)}.label`)}</p>
          </div>
          {shop.logo && (
            // eslint-disable-next-line @next/next/no-img-element -- a small data-URL picture inside a printed page: nothing to optimise
            <img src={shop.logo} alt="" className="max-h-16 w-auto max-w-40 shrink-0 object-contain" />
          )}
        </div>
        {hasReportDetails(details) && (
          <p className="space-y-0.5 pt-1 text-sm text-neutral-700">
            {details.ownerName && <span className="block">{t("doc.owner", { name: details.ownerName })}</span>}
            {details.address && <span className="block break-words whitespace-pre-line">{details.address}</span>}
            {details.phone && <span className="block">{t("doc.phone", { phone: details.phone })}</span>}
            {details.registrationNo && <span className="block">{t("doc.registration", { no: details.registrationNo })}</span>}
          </p>
        )}
        <h1 className="pt-3 text-2xl font-bold tracking-tight text-balance">{t(`kinds.${report.kind}.name`)}</h1>
        <p className="text-base text-neutral-800">
          {periodLine()}
          <span className="px-2 text-neutral-400" aria-hidden="true">
            ·
          </span>
          <span className="text-sm text-neutral-700">{t("doc.currency", { currency: shop.currency })}</span>
        </p>
      </header>

      {report.kind === "daily" && (
        <DailyBody
          locale={locale}
          currency={shop.currency}
          text={text}
          report={report}
          categories={categories}
          includeNotes={details.includeNotes}
          entriesCut={truncated}
        />
      )}
      {report.kind === "monthly" && <MonthlyBody locale={locale} text={text} report={report} />}
      {report.kind === "expenses" && <ExpensesBody locale={locale} text={text} report={report} />}
      {report.kind === "real_profit" && <RealProfitBody locale={locale} text={text} report={report} />}
      {report.kind === "pnl" && <PnlBody locale={locale} text={text} report={report} />}
      {report.kind === "products" && <ProductsBody locale={locale} text={text} report={report} />}
      {report.kind === "year_end" && <YearEndBody locale={locale} text={text} report={report} />}
      {report.kind === "bank" && <BankBody locale={locale} text={text} report={report} check={bankCheck} />}
      {isStockReport(report) && <StockBody locale={locale} text={text} report={report} />}

      <footer className="space-y-1 break-inside-avoid border-t border-neutral-300 pt-3 text-sm text-neutral-700">
        {!isStockReport(report) && daysSoFar > 0 && <p>{t("doc.recordsOn", { days: Math.min(report.daysRecorded, daysSoFar), total: daysSoFar })}</p>}
        {truncated && report.kind !== "daily" && <p>{t("doc.truncated")}</p>}
        {variant === "screen" && (
          <>
            <p>{t("doc.source")}</p>
            {/* Free reports carry a small "Made with" line; Pro reports do not (spec D10). */}
            {!isProReport(report.kind) && <p className="text-xs text-neutral-600">{t("doc.madeWith")}</p>}
          </>
        )}
      </footer>
    </article>
  );
}
