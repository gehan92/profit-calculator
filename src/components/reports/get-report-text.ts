import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { categoryNameOf } from "@/lib/categories/category-labels";
import { createDateLabels, type DatesTranslator } from "@/lib/date-labels";
import { createReportText } from "@/lib/reports/report-text";

/** The report's figures, dates and category names in one language, from our own messages (see `createDateLabels`). */
export async function getReportText(locale: AppLocale, currency: string) {
  const [tDates, tCategory, tCount] = await Promise.all([
    getTranslations({ locale, namespace: "dates" }),
    getTranslations({ locale, namespace: "categories" }),
    getTranslations({ locale, namespace: "unitCount" }),
  ]);
  return createReportText({
    locale,
    currency,
    dates: createDateLabels(tDates as DatesTranslator),
    defaultCategoryName: (key) => categoryNameOf(tCategory, key),
    unitCount: (unit, count) => tCount(unit as "piece", { count }),
  });
}
