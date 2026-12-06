import { isIsoDate, monthOf, type IsoDate } from "@/lib/dates";
import {
  isWholeMonth,
  lastFullMonths,
  monthOrDefault,
  monthPeriod,
  monthsOfPeriod,
  periodDays,
  previousMonth,
  taxYearOf,
  type Period,
} from "@/lib/report-periods";
import { BANK_MONTHS, bankPeriod, COMPARE_MODES, type BankMonths, type CompareMode } from "./pro-report-model";
import type { ReportKind } from "./report-kinds";

/**
 * Which report and which period a page was asked for, read from the address
 * (`?date=2026-11-14`, `?month=2026-11`, `?from=…&to=…`, `?months=12`, `?year=2026`,
 * `?compare=before`). A report address can
 * be shared, bookmarked or opened by the PDF maker, so anything odd falls back
 * to a safe default instead of an error.
 */

/** The longest period a report covers when the days are typed in (two years): a range cannot ask the database for everything. */
export const MAX_REPORT_DAYS = 731;

export type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export interface ReportRequest {
  kind: ReportKind;
  /** The days the report covers, both ends included. */
  period: Period;
  /** For the Daily report: the day. */
  date: IsoDate;
  /** For the Monthly report: the month ("2026-11"). */
  month: string;
  /** For the Profit & Loss: what the second column compares with. */
  compare: CompareMode;
  /** For the Bank-ready report: how many complete months it covers. */
  months: BankMonths;
  /** For the Year-end report: the calendar year the tax year starts in (2026 for 2026/27). */
  year: number;
}

/** What the shop says about its tax year (Settings → Report details). */
export interface ShopYear {
  /** 1 = January … 12 = December. */
  yearStartMonth: number;
}

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

/** The days of the address for a kind, with the page's default (today / this month / this tax year) for what is missing. */
export function parseReportRequest(
  kind: ReportKind,
  search: SearchParams,
  today: IsoDate,
  shop: ShopYear = { yearStartMonth: 1 },
): ReportRequest {
  const rawDate = first(search.date);
  const date = rawDate !== undefined && isIsoDate(rawDate) ? rawDate : today;
  const month = monthOrDefault(first(search.month), monthOf(today));

  const rawCompare = first(search.compare);
  const compare = COMPARE_MODES.find((mode) => mode === rawCompare) ?? "none";
  const rawMonths = Number(first(search.months));
  const months = BANK_MONTHS.find((count) => count === rawMonths) ?? BANK_MONTHS[0];
  const rawYear = Number(first(search.year));
  const year = Number.isInteger(rawYear) && rawYear >= MIN_YEAR && rawYear <= MAX_YEAR ? rawYear : taxYearOf(today, shop.yearStartMonth).startYear;

  let period: Period;
  switch (kind) {
    case "daily":
      period = { start: date, end: date };
      break;
    case "monthly":
      period = monthPeriod(month);
      break;
    case "bank":
      period = bankPeriod(lastFullMonths(today, months));
      break;
    case "year_end":
      period = taxYearOf(`${year}-${String(shop.yearStartMonth).padStart(2, "0")}-01`, shop.yearStartMonth).period;
      break;
    default:
      period = rangeOrDefault(first(search.from), first(search.to), monthPeriod(monthOf(today)));
  }

  return { kind, period, date, month, compare, months, year };
}

/** A typed-in range; a wrong, reversed or far too long one gives `fallback` (a reversed one is turned round). */
function rangeOrDefault(from: string | undefined, to: string | undefined, fallback: Period): Period {
  if (from === undefined || to === undefined || !isIsoDate(from) || !isIsoDate(to)) return fallback;
  const period = from <= to ? { start: from, end: to } : { start: to, end: from };
  return periodDays(period) > MAX_REPORT_DAYS ? fallback : period;
}

/** The query text of a request, to put on a link: only what the report needs. */
export function reportQuery(request: ReportRequest): string {
  const params = new URLSearchParams();
  switch (request.kind) {
    case "daily":
      params.set("date", request.date);
      break;
    case "monthly":
      params.set("month", request.month);
      break;
    case "bank":
      params.set("months", String(request.months));
      break;
    case "year_end":
      params.set("year", String(request.year));
      break;
    default:
      params.set("from", request.period.start);
      params.set("to", request.period.end);
      if (request.kind === "pnl" && request.compare !== "none") params.set("compare", request.compare);
  }
  return params.toString();
}

/**
 * The request that reopens a report which was made for these days (the "Recent
 * reports" list): a Bank-ready report keeps its number of months, a Year-end
 * report its tax year, and a comparison is not remembered.
 */
export function requestOf(kind: ReportKind, period: Period): ReportRequest {
  const count = monthsOfPeriod(period).length;
  return {
    kind,
    period,
    date: period.start,
    month: monthOf(period.start),
    compare: "none",
    months: BANK_MONTHS.find((months) => months === count) ?? BANK_MONTHS[0],
    // A tax year starts on the first day of the period.
    year: Number(period.start.slice(0, 4)),
  };
}

/** The quick choices above a report that covers any period (spec F4.1 "period chips"). */
export type PeriodChip = "today" | "thisMonth" | "lastMonth" | "thisYear";

export const PERIOD_CHIPS: readonly PeriodChip[] = ["today", "thisMonth", "lastMonth", "thisYear"];

/** The days a chip stands for, given the phone's date. "This year" is the calendar year up to today. */
export function chipPeriod(chip: PeriodChip, today: IsoDate): Period {
  switch (chip) {
    case "today":
      return { start: today, end: today };
    case "thisMonth":
      return monthPeriod(monthOf(today));
    case "lastMonth":
      return monthPeriod(previousMonth(monthOf(today)));
    case "thisYear":
      return { start: `${today.slice(0, 4)}-01-01`, end: today };
  }
}

/** Which chip, if any, a period is exactly (so that chip shows as chosen). */
export function chipOf(period: Period, today: IsoDate): PeriodChip | null {
  return PERIOD_CHIPS.find((chip) => {
    const candidate = chipPeriod(chip, today);
    return candidate.start === period.start && candidate.end === period.end;
  }) ?? null;
}

/** A word for the kind of period, to say "this month's" or "your 12 days": a month, a day or a run of days. */
export function periodShape(period: Period): "day" | "month" | "range" {
  if (period.start === period.end) return "day";
  return isWholeMonth(period) ? "month" : "range";
}
