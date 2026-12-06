import { addDays, isoDateToDate, type IsoDate } from "@/lib/dates";
import type { Period } from "@/lib/report-periods";
import { MOVEMENT_KINDS, roundQuantity, SLOW_MOVING_DAYS, type MovementKind, type StockMovement } from "@/lib/stock/stock";
import type { StockMovementReason } from "@/lib/stock/stock-input";

/**
 * What the 8 stock reports say (spec D11 "Stock reports", Pro): plain numbers in cents and plain
 * quantities, built from what the database gives back. Words are made by the components, in the
 * reader's language. Every value is at cost.
 */

/** The choices for "not sold for 30, 60 or 90 days" and for "expires within 30, 60 or 90 days". */
export const STOCK_DAYS = [30, 60, 90] as const;
export type StockDays = (typeof STOCK_DAYS)[number];

export const DEFAULT_SLOW_DAYS: StockDays = SLOW_MOVING_DAYS;
export const DEFAULT_EXPIRY_DAYS: StockDays = 30;

/** The filters of the Stock movement report: the same as the history screen's. */
export interface StockFilters {
  /** A product's id, or all. */
  product: string | null;
  kind: MovementKind | null;
  reason: StockMovementReason | null;
  /** A supplier's id, or all. */
  supplier: string | null;
}

export const NO_STOCK_FILTERS: StockFilters = { product: null, kind: null, reason: null, supplier: null };

/** How a product is counted: the pack, and what the pack is opened into. */
export interface StockUnits {
  unit: string;
  looseUnit: string | null;
}

/** An amount of one product: whole packs and loose units. */
export interface StockQuantity extends StockUnits {
  qty: number;
  loose: number;
}

/** Who wrote a line down: the shop's owner, somebody else (Staff), or nobody is known. */
export type StockPerson = "owner" | "staff" | null;

export function personOf(createdBy: string | null, ownerId: string): StockPerson {
  if (createdBy === null) return null;
  return createdBy === ownerId ? "owner" : "staff";
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Whole days from one day to another (negative when `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((isoDateToDate(to).getTime() - isoDateToDate(from).getTime()) / 86_400_000);
}

/** How many days a "not sold for" or "expires within" period holds, or `null` when it is not one of the choices. */
export function stockDaysOf(period: Period): StockDays | null {
  const days = Math.abs(daysBetween(period.start, period.end));
  return STOCK_DAYS.find((choice) => choice === days) ?? null;
}

// ------------------------------------------------------------------------ 1. stock on hand

export interface StockOnHandRow {
  productId: string;
  name: string;
  qty: number;
  loose: number;
  valueCents: number;
}

export interface StockOnHandLine extends StockQuantity {
  productId: string;
  name: string;
  valueCents: number;
  /** This product's share of all the stock, in percent. */
  sharePct: number;
}

/** Every product's quantity and value on one day (spec D11 "Stock on hand"). */
export interface StockOnHandReport {
  kind: "stock_on_hand";
  period: Period;
  asOf: IsoDate;
  /** The most valuable first. */
  lines: StockOnHandLine[];
  totalValueCents: number;
}

export function buildStockOnHandReport(input: {
  asOf: IsoDate;
  rows: readonly StockOnHandRow[];
  units: ReadonlyMap<string, StockUnits>;
}): StockOnHandReport {
  const total = sum(input.rows.map((row) => row.valueCents));
  const lines = input.rows
    .map((row): StockOnHandLine => ({
      productId: row.productId,
      name: row.name,
      qty: roundQuantity(row.qty),
      loose: roundQuantity(row.loose),
      ...unitsOf(input.units, row.productId),
      valueCents: row.valueCents,
      sharePct: total > 0 ? (row.valueCents / total) * 100 : 0,
    }))
    .toSorted((a, b) => b.valueCents - a.valueCents || a.name.localeCompare(b.name));
  return { kind: "stock_on_hand", period: { start: input.asOf, end: input.asOf }, asOf: input.asOf, lines, totalValueCents: total };
}

function unitsOf(units: ReadonlyMap<string, StockUnits>, productId: string): StockUnits {
  return units.get(productId) ?? { unit: "piece", looseUnit: null };
}

// ----------------------------------------------------------------------- 2. stock movement

export interface StockMovementLine extends StockQuantity {
  id: number;
  date: IsoDate;
  kind: MovementKind;
  reason: StockMovementReason | null;
  productName: string;
  /** The change in cost: plus for stock coming in, minus for stock going out. */
  valueCents: number;
  /** What a sale was sold for. */
  soldCents: number | null;
  supplierName: string | null;
  billNo: string | null;
  note: string | null;
  correctsId: number | null;
}

/** Everything in and out for a period, with the filters of the history screen (spec D11 "Stock movement"). */
export interface StockMovementReport {
  kind: "stock_movement";
  period: Period;
  filters: StockFilters;
  /** Oldest day first (and the order they were written down within a day). */
  lines: StockMovementLine[];
  /** There were more lines than were loaded: the figures are for the newest ones. */
  truncated: boolean;
  /** Stock bought, at cost. */
  receivedCents: number;
  /** What was sold, at cost. */
  soldCostCents: number;
  /** What it was sold for. */
  soldCents: number;
  /** Damaged, expired, lost, used and counted missing, at cost. */
  lossesCents: number;
  /** Found and counted extra, at cost. */
  gainsCents: number;
  /** How many lines of each kind. */
  countsByKind: Record<MovementKind, number>;
}

export function buildStockMovementReport(input: {
  period: Period;
  filters: StockFilters;
  /** The newest lines of the period, in any order. */
  movements: readonly StockMovement[];
  truncated: boolean;
  productNames: ReadonlyMap<string, string>;
  units: ReadonlyMap<string, StockUnits>;
  supplierNames: ReadonlyMap<string, string>;
}): StockMovementReport {
  const lines = input.movements
    .toSorted((a, b) => a.happenedOn.localeCompare(b.happenedOn) || a.id - b.id)
    .map((movement): StockMovementLine => ({
      id: movement.id,
      date: movement.happenedOn,
      kind: movement.kind,
      reason: movement.reason,
      productName: input.productNames.get(movement.productId) ?? "",
      ...unitsOf(input.units, movement.productId),
      qty: roundQuantity(movement.qty),
      loose: roundQuantity(movement.looseQty),
      valueCents: movement.valueCents,
      soldCents: movement.amountCents,
      supplierName: movement.supplierId ? (input.supplierNames.get(movement.supplierId) ?? null) : null,
      billNo: movement.billNo,
      note: movement.note,
      correctsId: movement.correctsId,
    }));

  const ofKind = (kind: MovementKind) => lines.filter((line) => line.kind === kind);
  const changes = lines.filter((line) => line.kind === "adjust" || line.kind === "count");
  const countsByKind = Object.fromEntries(MOVEMENT_KINDS.map((kind) => [kind, ofKind(kind).length])) as Record<MovementKind, number>;

  return {
    kind: "stock_movement",
    period: input.period,
    filters: input.filters,
    lines,
    truncated: input.truncated,
    receivedCents: sum(ofKind("in").map((line) => line.valueCents)),
    soldCostCents: -sum(ofKind("sale").map((line) => line.valueCents)),
    soldCents: sum(ofKind("sale").map((line) => line.soldCents ?? 0)),
    lossesCents: -sum(changes.filter((line) => line.valueCents < 0).map((line) => line.valueCents)),
    gainsCents: sum(changes.filter((line) => line.valueCents > 0).map((line) => line.valueCents)),
    countsByKind,
  };
}

// ---------------------------------------------------------------------- 3. purchase report

export interface StockPurchaseRow {
  batchId: string;
  productId: string;
  receivedOn: IsoDate;
  qtyIn: number;
  /** What one pack really cost (the price and the extra costs). */
  unitCostCents: number;
  totalCents: number;
  paidCents: number;
  supplierId: string | null;
  billNo: string | null;
}

export interface StockPurchaseLine {
  batchId: string;
  date: IsoDate;
  productName: string;
  unit: string;
  qty: number;
  unitCostCents: number;
  totalCents: number;
  paidCents: number;
  owedCents: number;
  supplierName: string | null;
  billNo: string | null;
}

/** One supplier's share of the purchases (a load bought from nobody is listed under no supplier). */
export interface StockPurchaseSupplier {
  supplierId: string | null;
  name: string | null;
  loads: number;
  totalCents: number;
  paidCents: number;
  owedCents: number;
}

/** What was bought, from which supplier, at what cost (spec D11 "Purchase report"). */
export interface StockPurchaseReport {
  kind: "stock_purchases";
  period: Period;
  /** Oldest first. */
  lines: StockPurchaseLine[];
  /** The biggest spend first. */
  suppliers: StockPurchaseSupplier[];
  totalCents: number;
  paidCents: number;
  owedCents: number;
  truncated: boolean;
}

export function buildStockPurchaseReport(input: {
  period: Period;
  rows: readonly StockPurchaseRow[];
  truncated: boolean;
  productNames: ReadonlyMap<string, string>;
  units: ReadonlyMap<string, StockUnits>;
  supplierNames: ReadonlyMap<string, string>;
}): StockPurchaseReport {
  const sorted = input.rows.toSorted((a, b) => a.receivedOn.localeCompare(b.receivedOn) || a.batchId.localeCompare(b.batchId));
  const lines = sorted.map((row): StockPurchaseLine => ({
    batchId: row.batchId,
    date: row.receivedOn,
    productName: input.productNames.get(row.productId) ?? "",
    unit: unitsOf(input.units, row.productId).unit,
    qty: roundQuantity(row.qtyIn),
    unitCostCents: row.unitCostCents,
    totalCents: row.totalCents,
    paidCents: row.paidCents,
    owedCents: Math.max(0, row.totalCents - row.paidCents),
    supplierName: row.supplierId ? (input.supplierNames.get(row.supplierId) ?? null) : null,
    billNo: row.billNo,
  }));

  const bySupplier = new Map<string | null, StockPurchaseSupplier>();
  for (const [index, row] of sorted.entries()) {
    const line = lines[index]!;
    const entry = bySupplier.get(row.supplierId) ?? { supplierId: row.supplierId, name: line.supplierName, loads: 0, totalCents: 0, paidCents: 0, owedCents: 0 };
    entry.loads += 1;
    entry.totalCents += line.totalCents;
    entry.paidCents += line.paidCents;
    entry.owedCents += line.owedCents;
    bySupplier.set(row.supplierId, entry);
  }

  return {
    kind: "stock_purchases",
    period: input.period,
    lines,
    suppliers: [...bySupplier.values()].toSorted((a, b) => b.totalCents - a.totalCents || (a.name ?? "").localeCompare(b.name ?? "")),
    totalCents: sum(lines.map((line) => line.totalCents)),
    paidCents: sum(lines.map((line) => line.paidCents)),
    owedCents: sum(lines.map((line) => line.owedCents)),
    truncated: input.truncated,
  };
}

// --------------------------------------------------------------------- 4. batch profit

export interface StockBatchProfitRow {
  batchId: string;
  productId: string | null;
  product: string;
  receivedOn: IsoDate;
  unitCostCents: number;
  priceCents: number;
  packsSold: number;
  looseSold: number;
  salesCents: number;
  costOfSalesCents: number;
  profitCents: number;
}

export interface StockBatchProfitLine extends StockUnits {
  batchId: string;
  productName: string;
  receivedOn: IsoDate;
  unitCostCents: number;
  priceCents: number;
  packsSold: number;
  looseSold: number;
  salesCents: number;
  costCents: number;
  profitCents: number;
  /** Profit ÷ sales × 100; `null` when nothing was sold for money. */
  marginPct: number | null;
}

/** Sales, cost and profit of each batch (spec D11 "Batch profit": old urea 3,548, new 1,740). */
export interface StockBatchProfitReport {
  kind: "stock_batch_profit";
  period: Period;
  /** By product, the oldest batch first. */
  lines: StockBatchProfitLine[];
  salesCents: number;
  costCents: number;
  profitCents: number;
  marginPct: number | null;
}

const marginOf = (profit: number, sales: number): number | null => (sales > 0 ? (profit / sales) * 100 : null);

export function buildStockBatchProfitReport(input: {
  period: Period;
  rows: readonly StockBatchProfitRow[];
  units: ReadonlyMap<string, StockUnits>;
}): StockBatchProfitReport {
  const lines = input.rows
    .map((row): StockBatchProfitLine => ({
      batchId: row.batchId,
      productName: row.product,
      ...(row.productId ? unitsOf(input.units, row.productId) : { unit: "piece", looseUnit: null }),
      receivedOn: row.receivedOn,
      unitCostCents: row.unitCostCents,
      priceCents: row.priceCents,
      packsSold: roundQuantity(row.packsSold),
      looseSold: roundQuantity(row.looseSold),
      salesCents: row.salesCents,
      costCents: row.costOfSalesCents,
      profitCents: row.profitCents,
      marginPct: marginOf(row.profitCents, row.salesCents),
    }))
    .toSorted((a, b) => a.productName.localeCompare(b.productName) || a.receivedOn.localeCompare(b.receivedOn));
  const sales = sum(lines.map((line) => line.salesCents));
  const profit = sum(lines.map((line) => line.profitCents));
  return { kind: "stock_batch_profit", period: input.period, lines, salesCents: sales, costCents: sum(lines.map((line) => line.costCents)), profitCents: profit, marginPct: marginOf(profit, sales) };
}

// ------------------------------------------------------------------ 5. slow-moving stock

export interface StockSlowRow {
  productId: string;
  name: string;
  qty: number;
  loose: number;
  valueCents: number;
  /** The last day it sold, or `null` when it never has. */
  lastSold: IsoDate | null;
}

export interface StockSlowLine extends StockQuantity {
  productId: string;
  name: string;
  valueCents: number;
  lastSold: IsoDate | null;
  /** Days since it last sold; `null` when it never sold. */
  daysSince: number | null;
}

/** In stock but not sold for 30, 60 or 90 days, and the money stuck (spec D11 "Slow-moving stock"). */
export interface StockSlowReport {
  kind: "stock_slow";
  /** From `days` days before `asOf` to `asOf`. */
  period: Period;
  asOf: IsoDate;
  days: StockDays;
  /** The most money stuck first. */
  lines: StockSlowLine[];
  stuckCents: number;
}

export function buildStockSlowReport(input: {
  asOf: IsoDate;
  days: StockDays;
  rows: readonly StockSlowRow[];
  units: ReadonlyMap<string, StockUnits>;
}): StockSlowReport {
  const lines = input.rows
    .map((row): StockSlowLine => ({
      productId: row.productId,
      name: row.name,
      qty: roundQuantity(row.qty),
      loose: roundQuantity(row.loose),
      ...unitsOf(input.units, row.productId),
      valueCents: row.valueCents,
      lastSold: row.lastSold,
      daysSince: row.lastSold === null ? null : daysBetween(row.lastSold, input.asOf),
    }))
    .toSorted((a, b) => b.valueCents - a.valueCents || a.name.localeCompare(b.name));
  return {
    kind: "stock_slow",
    period: { start: addDays(input.asOf, -input.days), end: input.asOf },
    asOf: input.asOf,
    days: input.days,
    lines,
    stuckCents: sum(lines.map((line) => line.valueCents)),
  };
}

// ----------------------------------------------------------------------- 6. expiry report

export interface StockExpiryRow {
  batchId: string;
  productId: string | null;
  product: string;
  expiryDate: IsoDate;
  qty: number;
  loose: number;
  valueCents: number;
  status: "expired" | "soon";
}

export interface StockExpiryLine extends StockQuantity {
  batchId: string;
  productName: string;
  expiryDate: IsoDate;
  valueCents: number;
  /** Days from `asOf` to the date: negative once it has passed. */
  daysLeft: number;
}

/** Batches that already expired, and those that expire in the next days (spec D11 "Expiry report"). */
export interface StockExpiryReport {
  kind: "stock_expiry";
  /** From `asOf` to `days` days ahead. */
  period: Period;
  asOf: IsoDate;
  days: StockDays;
  /** The longest ago first. */
  expired: StockExpiryLine[];
  /** The soonest first. */
  soon: StockExpiryLine[];
  expiredCents: number;
  soonCents: number;
}

export function buildStockExpiryReport(input: {
  asOf: IsoDate;
  days: StockDays;
  rows: readonly StockExpiryRow[];
  units: ReadonlyMap<string, StockUnits>;
}): StockExpiryReport {
  const lines = input.rows.map((row): { status: StockExpiryRow["status"]; line: StockExpiryLine } => ({
    status: row.status,
    line: {
      batchId: row.batchId,
      productName: row.product,
      ...(row.productId ? unitsOf(input.units, row.productId) : { unit: "piece", looseUnit: null }),
      qty: roundQuantity(row.qty),
      loose: roundQuantity(row.loose),
      expiryDate: row.expiryDate,
      valueCents: row.valueCents,
      daysLeft: daysBetween(input.asOf, row.expiryDate),
    },
  }));
  const pick = (status: StockExpiryRow["status"]) =>
    lines.filter((entry) => entry.status === status).map((entry) => entry.line).toSorted((a, b) => a.expiryDate.localeCompare(b.expiryDate) || a.productName.localeCompare(b.productName));
  const expired = pick("expired");
  const soon = pick("soon");
  return {
    kind: "stock_expiry",
    period: { start: input.asOf, end: addDays(input.asOf, input.days) },
    asOf: input.asOf,
    days: input.days,
    expired,
    soon,
    expiredCents: sum(expired.map((line) => line.valueCents)),
    soonCents: sum(soon.map((line) => line.valueCents)),
  };
}

// ----------------------------------------------------------------------- 7. losses report

/** The reasons that are losses (spec D11 "Losses report"); finding stock or fixing a mistake is not one. */
export const LOSS_REASONS = ["damaged", "expired", "lost", "own_use"] as const satisfies readonly StockMovementReason[];

/** What a stock line of the Losses and Count reports needs besides the movement itself. */
export interface StockChange {
  movement: StockMovement;
  createdBy: string | null;
}

export interface StockLossLine extends StockQuantity {
  id: number;
  date: IsoDate;
  productName: string;
  reason: StockMovementReason;
  /** Minus is a loss, plus (a count that found more) a gain. */
  valueCents: number;
  by: StockPerson;
  note: string | null;
}

export interface StockLossReason {
  reason: StockMovementReason;
  lines: number;
  /** The money lost for this reason (a positive number; a count that found more takes it down). */
  lossCents: number;
}

/** What was lost and why, with who wrote it down (spec D11 "Losses report"). */
export interface StockLossesReport {
  kind: "stock_losses";
  period: Period;
  /** Oldest day first (and the order they were written down within a day). */
  lines: StockLossLine[];
  /** The reasons with a line, the biggest loss first. */
  byReason: StockLossReason[];
  /** All losses minus what counts found extra. */
  totalLossCents: number;
  truncated: boolean;
}

/** True for the history lines the Losses report is made of. */
export function isLossLine(movement: Pick<StockMovement, "kind" | "reason">): boolean {
  if (movement.kind === "count") return true;
  return movement.kind === "adjust" && (LOSS_REASONS as readonly (string | null)[]).includes(movement.reason);
}

/**
 * Lines that were corrected, and the corrections themselves, are left out: a mistake that was
 * fixed is not a loss. `corrected` is the ids of the lines that have a correction.
 */
export function buildStockLossesReport(input: {
  period: Period;
  changes: readonly StockChange[];
  corrected: ReadonlySet<number>;
  ownerId: string;
  truncated: boolean;
  productNames: ReadonlyMap<string, string>;
  units: ReadonlyMap<string, StockUnits>;
}): StockLossesReport {
  const lines = input.changes
    .filter(({ movement }) => isLossLine(movement) && movement.correctsId === null && !input.corrected.has(movement.id))
    .map(({ movement, createdBy }): StockLossLine => ({
      id: movement.id,
      date: movement.happenedOn,
      productName: input.productNames.get(movement.productId) ?? "",
      ...unitsOf(input.units, movement.productId),
      reason: movement.kind === "count" ? "count_difference" : (movement.reason ?? "lost"),
      qty: roundQuantity(movement.qty),
      loose: roundQuantity(movement.looseQty),
      valueCents: movement.valueCents,
      by: personOf(createdBy, input.ownerId),
      note: movement.note,
    }))
    .toSorted((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

  const reasons = new Map<StockMovementReason, StockLossReason>();
  for (const line of lines) {
    const entry = reasons.get(line.reason) ?? { reason: line.reason, lines: 0, lossCents: 0 };
    entry.lines += 1;
    entry.lossCents -= line.valueCents;
    reasons.set(line.reason, entry);
  }

  return {
    kind: "stock_losses",
    period: input.period,
    lines,
    byReason: [...reasons.values()].toSorted((a, b) => b.lossCents - a.lossCents),
    totalLossCents: -sum(lines.map((line) => line.valueCents)),
    truncated: input.truncated,
  };
}

// -------------------------------------------------------------------- 8. stock count report

export interface StockCountLine extends StockUnits {
  /** The count's line in the history. */
  id: number;
  productName: string;
  receivedOn: IsoDate;
  /** What the system said before the count. */
  system: { qty: number; loose: number };
  /** What was counted. */
  counted: { qty: number; loose: number };
  difference: { qty: number; loose: number };
  /** The difference at cost: minus when stock was missing. */
  valueCents: number;
  by: StockPerson;
}

/** System against counted for each batch on a count day, and what the difference is worth (spec D11 "Stock count report"). */
export interface StockCountReport {
  kind: "stock_count";
  period: Period;
  date: IsoDate;
  lines: StockCountLine[];
  /** All the differences added up: minus when more was missing than found. */
  differenceCents: number;
}

/** What one batch held before each of its history lines, to tell what the system said at a count. */
export interface BatchMovementSum {
  batchId: string;
  id: number;
  qty: number;
  loose: number;
}

export function buildStockCountReport(input: {
  date: IsoDate;
  /** The count lines of that day. */
  counts: readonly (StockChange & { batch: { receivedOn: IsoDate } })[];
  /** Every history line of the batches that were counted, up to the last count of the day. */
  history: readonly BatchMovementSum[];
  corrected: ReadonlySet<number>;
  ownerId: string;
  productNames: ReadonlyMap<string, string>;
  units: ReadonlyMap<string, StockUnits>;
}): StockCountReport {
  const lines = input.counts
    .filter(({ movement }) => movement.kind === "count" && movement.correctsId === null && !input.corrected.has(movement.id))
    .toSorted((a, b) => a.movement.id - b.movement.id)
    .map(({ movement, createdBy, batch }): StockCountLine => {
      const before = input.history.filter((row) => row.batchId === movement.batchId && row.id < movement.id);
      const system = { qty: roundQuantity(sum(before.map((row) => row.qty))), loose: roundQuantity(sum(before.map((row) => row.loose))) };
      const difference = { qty: roundQuantity(movement.qty), loose: roundQuantity(movement.looseQty) };
      return {
        id: movement.id,
        productName: input.productNames.get(movement.productId) ?? "",
        ...unitsOf(input.units, movement.productId),
        receivedOn: batch.receivedOn,
        system,
        counted: { qty: roundQuantity(system.qty + difference.qty), loose: roundQuantity(system.loose + difference.loose) },
        difference,
        valueCents: movement.valueCents,
        by: personOf(createdBy, input.ownerId),
      };
    });
  return {
    kind: "stock_count",
    period: { start: input.date, end: input.date },
    date: input.date,
    lines,
    differenceCents: sum(lines.map((line) => line.valueCents)),
  };
}

// --------------------------------------------------------------------------------- the union

export type StockReport =
  | StockOnHandReport
  | StockMovementReport
  | StockPurchaseReport
  | StockBatchProfitReport
  | StockSlowReport
  | StockExpiryReport
  | StockLossesReport
  | StockCountReport;
