import type { Report } from "./report-types";
import type { ReportText } from "./report-text";

/** The part of the translator for "reports.share" that this needs. */
export type ShareTranslator = (
  key:
    | "daily"
    | "dailyLoss"
    | "monthly"
    | "expenses"
    | "realProfit"
    | "pnl"
    | "products"
    | "yearEnd"
    | "bank"
    | "empty"
    | "link"
    | "stockOnHand"
    | "stockMovement"
    | "stockPurchases"
    | "stockBatchProfit"
    | "stockSlow"
    | "stockExpiry"
    | "stockLosses"
    | "stockCount",
  values?: Record<string, string | number>,
) => string;

/**
 * The few lines sent on WhatsApp (spec D10): the shop, the day or period and the
 * main figures, then "Made with Profit Calculator". Figures only: no notes and
 * no entries.
 *
 * "Kamala Stores, Nov 14: money in Rs 25,000, profit Rs 8,500 (34%)."
 */
export function shareTextOf(input: {
  report: Report;
  shop: string;
  /** The period as printed under the report's title. */
  periodText: string;
  t: ShareTranslator;
  text: ReportText;
}): string {
  const { report, shop, periodText, t, text } = input;
  const base = { shop, period: periodText };
  let line: string;

  switch (report.kind) {
    case "daily": {
      const { headline } = report;
      const day = text.shortDay(report.date);
      if (report.entries.length === 0) line = t("empty", base);
      else if (headline.profitCents < 0) {
        line = t("dailyLoss", { shop, date: day, income: text.money(headline.incomeCents), profit: text.money(Math.abs(headline.profitCents)) });
      } else {
        line = t("daily", {
          shop,
          date: day,
          income: text.money(headline.incomeCents),
          profit: text.money(headline.profitCents),
          pct: text.percent(headline.profitPct ?? 0, 0),
        });
      }
      break;
    }
    case "monthly": {
      const { headline } = report;
      line =
        report.daysRecorded === 0
          ? t("empty", base)
          : t("monthly", {
              shop,
              month: text.month(report.month),
              income: text.money(headline.incomeCents),
              profit: text.money(headline.profitCents),
              real: text.money(headline.realProfitCents),
            });
      break;
    }
    case "expenses": {
      const biggest = report.lines[0];
      line = biggest
        ? t("expenses", {
            ...base,
            total: text.money(report.totalCents),
            category: text.categoryLabel(biggest),
            pct: text.percent(biggest.sharePct ?? 0),
          })
        : t("empty", base);
      break;
    }
    case "real_profit":
      line =
        report.daysRecorded === 0
          ? t("empty", base)
          : t("realProfit", { ...base, real: text.money(report.realProfitCents), cash: text.money(report.cashProfitCents) });
      break;
    case "pnl":
      line =
        report.daysRecorded === 0
          ? t("empty", base)
          : t("pnl", { ...base, income: text.money(report.current.incomeCents), kept: text.money(report.current.keptCents) });
      break;
    case "products": {
      const best = report.best[0];
      line = best ? t("products", { ...base, name: best.name, profit: text.money(best.profitCents) }) : t("empty", base);
      break;
    }
    case "year_end":
      line =
        report.daysRecorded === 0
          ? t("empty", base)
          : t("yearEnd", { ...base, income: text.money(report.statement.incomeCents), kept: text.money(report.statement.keptCents) });
      break;
    case "bank":
      line =
        report.recordedMonths === 0
          ? t("empty", base)
          : t("bank", {
              ...base,
              months: String(report.months),
              income: text.money(report.averageIncomeCents),
              profit: text.money(report.averageRealProfitCents),
            });
      break;

    // The stock reports (spec D11): the shop and the main figure, in one line.
    case "stock_on_hand":
      line = report.lines.length === 0 ? t("empty", base) : t("stockOnHand", { shop, date: text.shortDay(report.asOf), count: report.lines.length, value: text.money(report.totalValueCents) });
      break;
    case "stock_movement":
      line = report.lines.length === 0 ? t("empty", base) : t("stockMovement", { ...base, received: text.money(report.receivedCents), sold: text.money(report.soldCents), cost: text.money(report.soldCostCents) });
      break;
    case "stock_purchases":
      line = report.lines.length === 0 ? t("empty", base) : t("stockPurchases", { ...base, total: text.money(report.totalCents), owed: text.money(report.owedCents) });
      break;
    case "stock_batch_profit":
      line = report.lines.length === 0 ? t("empty", base) : t("stockBatchProfit", { ...base, profit: text.money(report.profitCents), sales: text.money(report.salesCents) });
      break;
    case "stock_slow":
      line = report.lines.length === 0 ? t("empty", base) : t("stockSlow", { shop, count: report.lines.length, days: report.days, value: text.money(report.stuckCents) });
      break;
    case "stock_expiry":
      line =
        report.expired.length + report.soon.length === 0
          ? t("empty", base)
          : t("stockExpiry", { shop, expired: report.expired.length, expiredValue: text.money(report.expiredCents), soon: report.soon.length, days: report.days });
      break;
    case "stock_losses":
      line = report.lines.length === 0 ? t("empty", base) : t("stockLosses", { ...base, total: text.money(report.totalLossCents) });
      break;
    case "stock_count":
      line = report.lines.length === 0 ? t("empty", base) : t("stockCount", { shop, date: text.shortDay(report.date), count: report.lines.length, value: text.money(report.differenceCents) });
      break;
  }

  return `${line}\n${t("link")}`;
}
