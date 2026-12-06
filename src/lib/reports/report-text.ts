import type { AppLocale } from "@/i18n/config";
import type { DateLabels } from "@/lib/date-labels";
import { isWholeMonth, type Period } from "@/lib/report-periods";
import { monthOf } from "@/lib/dates";
import { reportAmount, reportChange, reportMoney, reportPercent, reportQuantity } from "./report-format";
import { describeQuantity, roundQuantity } from "@/lib/stock/stock";
import type { CategoryLine } from "./report-model";

/** The name a report uses for a category: the owner's own name, else the translated default. */
export interface CategoryNamed {
  name: string | null;
  key: string | null;
}

/**
 * Turns numbers, dates and categories into the words and figures a report
 * prints, in one language. Built once per report from the reader's messages, so
 * the screen, the print page and the PDF write every figure the same way.
 */
export function createReportText(input: {
  locale: AppLocale;
  currency: string;
  dates: DateLabels;
  /** The translated name of a default category key ("stock" → "Stock"). */
  defaultCategoryName: (key: string) => string;
  /** One amount of a unit in words ("bag", 2 → "2 bags"): the stock reports use it. */
  unitCount?: (unit: string, count: number) => string;
}) {
  const { locale, currency, dates } = input;
  const unitCount = input.unitCount ?? ((unit: string, count: number) => `${count} ${unit}`);

  /** A default category the shop does not know any more shows as "Other". */
  function categoryName(category: CategoryNamed): string {
    return category.name ?? input.defaultCategoryName(category.key ?? "other");
  }

  return {
    /** "Rs 72,000", "(Rs 3,200)" for a loss. */
    money: (cents: number) => reportMoney(cents, currency, locale),
    /** "72,000", "(3,200)": a number in a table. */
    amount: (cents: number) => reportAmount(cents),
    /** "1,000", "1.5": how many of a product were sold. */
    quantity: (value: number) => reportQuantity(value),
    percent: (value: number, decimals = 1) => reportPercent(value, decimals),
    change: (value: number, decimals = 0) => reportChange(value, decimals),
    categoryName,
    categoryLabel: (line: CategoryLine) => categoryName(line),

    /** "96 bags + 43 kg": what is in stock, packs first and then what is loose. */
    stock: (stock: { qty: number; loose: number; unit: string; looseUnit: string | null }) => describeQuantity(stock, unitCount),
    /** "+2 bags −5 kg": a change of stock, each part with its sign (the real minus sign). */
    stockChange(stock: { qty: number; loose: number; unit: string; looseUnit: string | null }): string {
      const part = (count: number, unit: string) => `${count > 0 ? "+" : "−"}${unitCount(unit, Math.abs(roundQuantity(count)))}`;
      const parts: string[] = [];
      if (roundQuantity(stock.qty) !== 0) parts.push(part(stock.qty, stock.unit));
      if (roundQuantity(stock.loose) !== 0 && stock.looseUnit !== null) parts.push(part(stock.loose, stock.looseUnit));
      return parts.length > 0 ? parts.join(" ") : unitCount(stock.unit, 0);
    },

    /** "November 14, 2026" (the order and names come from the language's messages). */
    day: (date: string) => dates.dayMonthYear(date),
    /** "Sat, Nov 14". */
    shortDay: (date: string) => dates.shortDay(date),
    month: (month: string) => dates.monthYear(month),
    monthName: (month: string) => dates.monthLong(month),
    /** "Oct", for the foot of a chart. */
    monthShort: (month: string) => dates.monthShort(month),

    /**
     * The period of a report as it is printed under the title: "November 2026"
     * for a whole month, "November 14, 2026" for one day, otherwise from–to.
     */
    period(period: Period, range: (values: { start: string; end: string }) => string): string {
      if (period.start === period.end) return dates.dayMonthYear(period.start);
      if (isWholeMonth(period)) return dates.monthYear(monthOf(period.start));
      return range({ start: dates.dayMonthYear(period.start), end: dates.dayMonthYear(period.end) });
    },
  };
}

export type ReportText = ReturnType<typeof createReportText>;
