import { addDays, daysInMonth, firstDayOfMonth, isMonth, monthOf, shiftMonth, type IsoDate } from "@/lib/dates";

/**
 * Periods for reports (spec F4.1): one month, the last complete months, a tax
 * year, "the period before", and the percent change between two numbers. Pure
 * date arithmetic on "2026-11-21" / "2026-11" text, so the server, the PDF and
 * the tests all agree; no clock and no time zone is involved.
 */

/** A run of whole days, both ends included. */
export interface Period {
  start: IsoDate;
  end: IsoDate;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The last day of a month: "2026-11" → "2026-11-30". */
export function lastDayOfMonth(month: string): IsoDate {
  return `${month}-${pad(daysInMonth(month))}`;
}

/** Every day of a month: "2026-11" → 2026-11-01 … 2026-11-30. */
export function monthPeriod(month: string): Period {
  return { start: firstDayOfMonth(month), end: lastDayOfMonth(month) };
}

/** True when the period is exactly one calendar month. */
export function isWholeMonth(period: Period): boolean {
  const month = monthOf(period.start);
  return period.start === firstDayOfMonth(month) && period.end === lastDayOfMonth(month);
}

/** How many days the period covers: 1 January to 31 January = 31. */
export function periodDays(period: Period): number {
  const ms = Date.parse(`${period.end}T00:00:00Z`) - Date.parse(`${period.start}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/** "2026-11" → "2026-10". */
export function previousMonth(month: string): string {
  return shiftMonth(month, -1);
}

/** The same month a year earlier: "2026-11" → "2025-11". */
export function sameMonthLastYear(month: string): string {
  return shiftMonth(month, -12);
}

/**
 * The `count` complete months before the month of `today`, oldest first
 * ("2026-12-06", 3 → 2026-09, 2026-10, 2026-11). A bank-ready report covers
 * complete months only.
 */
export function lastFullMonths(today: IsoDate, count: number): string[] {
  const current = monthOf(today);
  return Array.from({ length: count }, (_, index) => shiftMonth(current, index - count));
}

/** The period just before this one, to compare with: last month for a whole month, otherwise the same number of days. */
export function previousPeriod(period: Period): Period {
  if (isWholeMonth(period)) return monthPeriod(previousMonth(monthOf(period.start)));
  const length = periodDays(period);
  return { start: addDays(period.start, -length), end: addDays(period.start, -1) };
}

/** The same days a year earlier: 1–30 November 2026 → 1–30 November 2025 (29 February becomes 28 February). */
export function sameDaysLastYear(period: Period): Period {
  const back = (date: IsoDate): IsoDate => {
    const month = shiftMonth(monthOf(date), -12);
    return `${month}-${pad(Math.min(Number(date.slice(8, 10)), daysInMonth(month)))}`;
  };
  return { start: back(period.start), end: back(period.end) };
}

/** Every calendar month a period touches, oldest first: 1 April 2026 – 31 March 2027 → 2026-04 … 2027-03. */
export function monthsOfPeriod(period: Period): string[] {
  const months: string[] = [];
  const last = monthOf(period.end);
  for (let month = monthOf(period.start); month <= last; month = shiftMonth(month, 1)) months.push(month);
  return months;
}

/** The same weekday one week earlier ("the same day last week"). */
export function sameDayLastWeek(date: IsoDate): IsoDate {
  return addDays(date, -7);
}

export interface TaxYear {
  /** The calendar year the tax year starts in (2026 for 2026/27). */
  startYear: number;
  period: Period;
}

/**
 * The tax (financial) year that holds `date`, for a year that starts on the 1st
 * of `startMonth` (Sri Lanka: April = 4, so 1 April to 31 March; January = 1
 * gives the calendar year).
 */
export function taxYearOf(date: IsoDate, startMonth: number): TaxYear {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const startYear = month >= startMonth ? year : year - 1;
  const start = `${startYear}-${pad(startMonth)}-01`;
  const endMonth = `${startMonth === 1 ? startYear : startYear + 1}-${pad(startMonth === 1 ? 12 : startMonth - 1)}`;
  return { startYear, period: { start, end: lastDayOfMonth(endMonth) } };
}

/** "2026/27" for a year that starts in April, "2026" for a calendar year. */
export function yearLabel(startYear: number, startMonth: number): string {
  return startMonth === 1 ? String(startYear) : `${startYear}/${pad((startYear + 1) % 100)}`;
}

/**
 * How much `current` is above (+) or below (−) `previous`, in percent of the
 * size of `previous`. `null` when there is nothing to compare with (previous
 * is 0): "12% more than October" can only be said when October had something.
 */
export function changePct(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/** Reads "2026-11"; anything else gives `fallback`. */
export function monthOrDefault(value: string | undefined, fallback: string): string {
  return value !== undefined && isMonth(value) ? value : fallback;
}
