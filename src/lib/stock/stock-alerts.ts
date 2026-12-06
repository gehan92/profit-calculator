import { dateParts, isoDateToDate, type IsoDate } from "@/lib/dates";
import type { StockLevel, SupplierBalance } from "./stock";

/** A batch that expires soon or already has (`expiring_batches`). */
export interface ExpiringBatch {
  batchId: string;
  product: string;
  expiryDate: IsoDate;
  qty: number;
  loose: number;
  valueCents: number;
  status: "soon" | "expired";
}

/** What the owner should look at today (spec D11 "Alerts"): shown as cards on Home. */
export interface StockAlerts {
  /** Products at or under their low-stock level. */
  lowCount: number;
  /** Batches that expire within the next 30 days and still have stock. */
  expiringCount: number;
  /** Batches already past their expiry date that still have stock. */
  expiredCount: number;
  /** What the shop owes its suppliers. */
  owedCents: number;
  /** The earliest due date among the suppliers that are owed money. */
  nextDue: IsoDate | null;
  /** Days from today to `nextDue`: 0 is today, below 0 has passed. `null` when nothing owed has a due date. */
  dueInDays: number | null;
  /** Products in stock that have not sold for 60 days. Only worked out on the weekly check day, 0 on the others. */
  slowCount: number;
  /** What those products cost, sitting on the shelf. */
  slowCents: number;
}

/** A slow-moving product: only what it is worth matters for the alert. */
export interface SlowItem {
  valueCents: number;
}

/** Slow-moving stock is looked at once a week (spec D11 "Alerts"), on Monday. */
export const SLOW_CHECK_WEEKDAY = 1;

/** True on the day of the week the slow-moving alert is worked out. */
export function isSlowCheckDay(today: IsoDate): boolean {
  return dateParts(today).weekday === SLOW_CHECK_WEEKDAY;
}

const DAY_MS = 86_400_000;

/** Works the alerts out of what the Stock screens already load. */
export function stockAlerts(
  levels: readonly StockLevel[],
  expiring: readonly ExpiringBatch[],
  balances: readonly SupplierBalance[],
  today: IsoDate,
  slow: readonly SlowItem[] = [],
): StockAlerts {
  const owing = balances.filter((balance) => balance.owedCents > 0);
  const dueDates = owing.flatMap((balance) => (balance.nextDue === null ? [] : [balance.nextDue])).toSorted();
  return {
    lowCount: levels.filter((level) => level.low).length,
    expiringCount: expiring.filter((batch) => batch.status === "soon").length,
    expiredCount: expiring.filter((batch) => batch.status === "expired").length,
    owedCents: owing.reduce((sum, balance) => sum + balance.owedCents, 0),
    nextDue: dueDates[0] ?? null,
    dueInDays: dueDates[0] === undefined ? null : Math.round((isoDateToDate(dueDates[0]).getTime() - isoDateToDate(today).getTime()) / DAY_MS),
    slowCount: slow.length,
    slowCents: slow.reduce((sum, item) => sum + item.valueCents, 0),
  };
}

/** True when there is anything to tell the owner. */
export function hasStockAlerts(alerts: StockAlerts): boolean {
  return alerts.lowCount > 0 || alerts.expiringCount > 0 || alerts.expiredCount > 0 || alerts.owedCents > 0 || alerts.slowCount > 0;
}
