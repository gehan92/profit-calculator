import { addDays, isIsoDate, monthOf, firstDayOfMonth, isoDateToDate, type IsoDate } from "@/lib/dates";
import { lastDayOfMonth } from "@/lib/report-periods";
import { MOVEMENT_KINDS, type MovementKind } from "./stock";
import { STOCK_ADJUST_REASONS, type StockMovementReason } from "./stock-input";

/**
 * What the Stock history screen shows (spec D11 "History and filters"). The choices
 * live in the page address (`?kind=sale&period=month&q=urea`), so a filtered view
 * can be reopened, exported with the same filters, or shared with a Viewer.
 */

/** Lines on one page of the history. */
export const HISTORY_PAGE_SIZE = 50;

/** The longest text a search can have. */
export const HISTORY_SEARCH_MAX = 60;

export const HISTORY_PERIODS = ["today", "week", "month", "custom"] as const;
export type HistoryPeriod = (typeof HISTORY_PERIODS)[number];

export const HISTORY_REASONS: readonly StockMovementReason[] = [...STOCK_ADJUST_REASONS, "count_difference"];

export interface HistoryFilters {
  /** One product (its id), or all. */
  product: string | null;
  kind: MovementKind | null;
  reason: StockMovementReason | null;
  /** One supplier (its id), or all. */
  supplier: string | null;
  /** `null` = all days. */
  period: HistoryPeriod | null;
  /** The days of a custom period. */
  from: IsoDate | null;
  to: IsoDate | null;
  /** Searches the product name, the bill number and the supplier name. */
  search: string;
  /** 1 = the newest lines. */
  page: number;
}

type Param = string | string[] | undefined;
export type HistoryParams = Record<string, Param>;

function first(value: Param): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the filters from a page address. Anything unknown is ignored, so a hand-typed or old link never breaks the page. */
export function parseHistoryFilters(params: HistoryParams): HistoryFilters {
  const product = first(params.product);
  const supplier = first(params.supplier);
  const kind = first(params.kind);
  const reason = first(params.reason);
  const period = first(params.period);
  const from = first(params.from);
  const to = first(params.to);
  const page = Number(first(params.page));

  const validFrom = from !== undefined && isIsoDate(from) ? from : null;
  const validTo = to !== undefined && isIsoDate(to) ? to : null;
  const named = (HISTORY_PERIODS as readonly string[]).includes(period ?? "") ? (period as HistoryPeriod) : null;
  // Two days typed in with no period chosen mean a custom period.
  const validPeriod = named ?? (validFrom !== null && validTo !== null ? "custom" : null);
  // A custom period needs both ends; a reversed one is turned round.
  const customDays = validPeriod === "custom" && validFrom !== null && validTo !== null;

  return {
    product: product !== undefined && UUID.test(product) ? product : null,
    supplier: supplier !== undefined && UUID.test(supplier) ? supplier : null,
    kind: (MOVEMENT_KINDS as readonly string[]).includes(kind ?? "") ? (kind as MovementKind) : null,
    reason: (HISTORY_REASONS as readonly string[]).includes(reason ?? "") ? (reason as StockMovementReason) : null,
    period: customDays || (validPeriod !== null && validPeriod !== "custom") ? validPeriod : null,
    from: customDays ? (validFrom! <= validTo! ? validFrom : validTo) : null,
    to: customDays ? (validFrom! <= validTo! ? validTo : validFrom) : null,
    search: (first(params.q) ?? "").trim().slice(0, HISTORY_SEARCH_MAX),
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

/** Monday of the week a day is in. */
export function weekStart(day: IsoDate): IsoDate {
  const weekday = isoDateToDate(day).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** The days a filter covers (both ends included), or `null` for all days. */
export function historyRange(filters: Pick<HistoryFilters, "period" | "from" | "to">, today: IsoDate): { start: IsoDate; end: IsoDate } | null {
  switch (filters.period) {
    case "today":
      return { start: today, end: today };
    case "week":
      return { start: weekStart(today), end: addDays(weekStart(today), 6) };
    case "month":
      return { start: firstDayOfMonth(monthOf(today)), end: lastDayOfMonth(monthOf(today)) };
    case "custom":
      return filters.from !== null && filters.to !== null ? { start: filters.from, end: filters.to } : null;
    default:
      return null;
  }
}

/** The page-address text for these filters (nothing that is "all"), with an optional page number. */
export function historyQuery(filters: HistoryFilters, overrides: Partial<HistoryFilters> = {}): string {
  const merged = { ...filters, ...overrides };
  const query = new URLSearchParams();
  if (merged.product) query.set("product", merged.product);
  if (merged.kind) query.set("kind", merged.kind);
  if (merged.reason) query.set("reason", merged.reason);
  if (merged.supplier) query.set("supplier", merged.supplier);
  if (merged.period) query.set("period", merged.period);
  if (merged.period === "custom" && merged.from && merged.to) {
    query.set("from", merged.from);
    query.set("to", merged.to);
  }
  if (merged.search) query.set("q", merged.search);
  if (merged.page > 1) query.set("page", String(merged.page));
  return query.toString();
}

/** True when any filter narrows the history down (so the screen can offer "Clear filters"). */
export function hasHistoryFilters(filters: HistoryFilters): boolean {
  return Boolean(filters.product || filters.kind || filters.reason || filters.supplier || filters.period || filters.search);
}

/**
 * The text a search is turned into for the database: letters, digits and spaces only, so what a person
 * typed can never change the meaning of the filter (the `%`, `,` and `(` of a PostgREST filter).
 */
export function searchTerm(text: string): string {
  // \p{M}: the vowel signs of Sinhala and Tamil are combining marks, not letters.
  return text.replace(/[^\p{L}\p{M}\p{N} .\-/]/gu, " ").replace(/\s+/g, " ").trim();
}
