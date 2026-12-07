import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { categoryNameOf } from "@/lib/categories/category-labels";
import { createDateLabels, type DatesTranslator } from "@/lib/date-labels";
import { stockCostMessageKey } from "@/lib/entries/stock-costs";
import { createReportText } from "@/lib/reports/report-text";

/** The report's figures, dates and category names in one language, from our own messages (see `createDateLabels`). */
export async function getReportText(locale: AppLocale, currency: string) {
  const [tDates, tCategory, tCount, tSummary] = await Promise.all([
    getTranslations({ locale, namespace: "dates" }),
    getTranslations({ locale, namespace: "categories" }),
    getTranslations({ locale, namespace: "unitCount" }),
    getTranslations({ locale, namespace: "summary" }),
  ]);
  return createReportText({
    locale,
    currency,
    dates: createDateLabels(tDates as DatesTranslator),
    // A shop that keeps stock has two cost lines that are not categories ("Cost of the stock you sold").
    defaultCategoryName: (key) => {
      const stockCost = stockCostMessageKey(key);
      return stockCost ? tSummary(stockCost) : categoryNameOf(tCategory, key);
    },
    unitCount: (unit, count) => tCount(unit as "piece", { count }),
  });
}
