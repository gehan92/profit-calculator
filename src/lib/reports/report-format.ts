import type { AppLocale } from "@/i18n/config";
import { firstDayOfMonth, monthOf } from "@/lib/dates";
import { Money } from "@/lib/money";
import { isWholeMonth, lastDayOfMonth, type Period } from "@/lib/report-periods";

/**
 * How numbers look on a report (spec D10 "What makes every report professional"):
 * digits 0–9 in every language, thousands separators, a loss in brackets and red,
 * ".00" left out when the amount is whole.
 */

const plain = new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 });

/** 1_250_000 cents → "12,500"; 1_250_050 → "12,500.50". The sign is left out (see `reportAmount`). */
function digits(cents: number): string {
  const size = Math.abs(cents);
  return size % 100 === 0 ? whole.format(size / 100) : plain.format(size / 100);
}

/** A number in a table: "3,200" for a gain, "(3,200)" for a loss, "0" for nothing. */
export function reportAmount(cents: number): string {
  return cents < 0 ? `(${digits(cents)})` : digits(cents);
}

/** The same with the currency sign: "Rs 3,200", "(Rs 3,200)". The sign is the shop's, as on every other screen. */
export function reportMoney(cents: number, currency: string, locale: AppLocale): string {
  const text = Money.fromCents(Math.abs(cents), currency).format(locale, { trimZeroCents: true });
  return cents < 0 ? `(${text})` : text;
}

/** True for the amounts that are drawn in red. */
export function isLoss(cents: number): boolean {
  return cents < 0;
}

const quantity = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 3 });

/** How many were sold: "1,000", "1.5" (up to 3 decimals, never "1.500"). */
export function reportQuantity(value: number): string {
  return quantity.format(value);
}

/** "77.9%": one decimal, 0–9 digits; a whole number shows no decimal ("8%"). */
export function reportPercent(value: number, decimals = 1): string {
  const rounded = Number(value.toFixed(decimals));
  return `${rounded.toLocaleString("en-LK", { maximumFractionDigits: decimals })}%`;
}

/** "+12%" / "−5%" for a change; a real minus sign, never a hyphen. */
export function reportChange(value: number, decimals = 0): string {
  const rounded = Number(Math.abs(value).toFixed(decimals));
  const text = `${rounded.toLocaleString("en-LK", { maximumFractionDigits: decimals })}%`;
  if (rounded === 0) return text;
  return value < 0 ? `−${text}` : `+${text}`;
}

/** A report ID the reader can quote: the first 8 letters and digits of the id, "R-7F3A91C2". */
export function shortReportId(id: string): string {
  return `R-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

/** The file name of a download: "KamalaStores_ProfitLoss_2026-11.pdf" (spec D10). */
export function reportFileName(input: { shop: string; title: string; period: string; extension: "pdf" | "xlsx" }): string {
  const part = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      // A Sinhala or Tamil name has no letters we can keep: the file name still needs one.
      .replace(/[^A-Za-z0-9]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .map((word) => word[0]!.toUpperCase() + word.slice(1))
      .join("");
  const shop = part(input.shop) || "Shop";
  const title = part(input.title) || "Report";
  return `${shop}_${title}_${input.period}.${input.extension}`;
}

/**
 * The time zone to show clock times in, from the shop's currency. Only for
 * currencies that belong to one time zone; for the others (euro, dollar) no
 * time is shown on a report, because a wrong hour is worse than none. (A time
 * zone setting for every shop comes with the shop's country settings.)
 */
const TIME_ZONES: Readonly<Record<string, string>> = {
  LKR: "Asia/Colombo",
  INR: "Asia/Kolkata",
  AED: "Asia/Dubai",
  GBP: "Europe/London",
};

export function timeZoneOf(currency: string): string | null {
  return TIME_ZONES[currency] ?? null;
}

/** "10:32" in the 24-hour clock, with digits 0–9 in every language. */
export function reportTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(iso),
  );
}

/** The calendar day ("2026-11-14") of a moment in a time zone (UTC when none is known). */
export function reportDay(iso: string, timeZone: string | null): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone ?? "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

/**
 * The period part of a file name: "2026-11-14" for a day, "2026-11" for a month,
 * "2026-06_to_2026-11" for whole months (a bank report) and otherwise the first and
 * last day: "2026-04-05_to_2026-06-18".
 */
export function periodFileLabel(period: Period): string {
  if (period.start === period.end) return period.start;
  if (isWholeMonth(period)) return monthOf(period.start);
  const wholeMonths = period.start === firstDayOfMonth(monthOf(period.start)) && period.end === lastDayOfMonth(monthOf(period.end));
  return wholeMonths ? `${monthOf(period.start)}_to_${monthOf(period.end)}` : `${period.start}_to_${period.end}`;
}
