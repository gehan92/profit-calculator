import { addDays, type IsoDate } from "@/lib/dates";
import type { StockMovementReason } from "./stock-input";

/**
 * Stock as the screens use it (spec D11). Quantities are in packs (a bag) plus,
 * when a pack was opened, loose units (43 kg). Money is in cents.
 */

/** The units a pack can be opened into: 1 bag → 50 kg. */
export const LOOSE_UNITS = ["kg", "g", "litre", "ml", "piece", "metre", "dozen"] as const;
export type LooseUnit = (typeof LOOSE_UNITS)[number];

export function isLooseUnit(value: unknown): value is LooseUnit {
  return typeof value === "string" && (LOOSE_UNITS as readonly string[]).includes(value);
}

/** What anybody in the shop may see about a product's stock (Staff too): quantities and prices, never costs. */
export interface StockLevel {
  productId: string;
  name: string;
  unit: string;
  looseUnit: LooseUnit | null;
  packSize: number | null;
  /** Whole packs on the shelf. */
  qty: number;
  /** Loose units from opened packs. */
  loose: number;
  priceCents: number;
  loosePriceCents: number | null;
  /** At or under the low-stock level the owner set. */
  low: boolean;
  /** The soonest expiry of the batches that still have stock. */
  nextExpiry: IsoDate | null;
}

/** What the stock is worth at cost (Owner and Viewer only). */
export interface StockValue {
  productId: string;
  qty: number;
  loose: number;
  valueCents: number;
  /** Batches that still have stock. */
  batches: number;
}

/** One load of stock with its own cost and price. */
export interface StockBatch {
  id: string;
  productId: string;
  receivedOn: IsoDate;
  qtyIn: number;
  qtyLeft: number;
  looseLeft: number;
  /** What one pack cost, with the extra cost (transport, labour) added. */
  costCents: number;
  priceCents: number;
  loosePriceCents: number | null;
  expiryDate: IsoDate | null;
  supplierId: string | null;
  billNo: string | null;
  totalCostCents: number;
  paidCents: number;
  dueDate: IsoDate | null;
  isOpening: boolean;
  cancelled: boolean;
}

export const MOVEMENT_KINDS = ["in", "sale", "open", "adjust", "count"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/** One line of the stock history. The history is never edited or deleted: a mistake is fixed by a correction line. */
export interface StockMovement {
  id: number;
  productId: string;
  batchId: string;
  kind: MovementKind;
  reason: StockMovementReason | null;
  qty: number;
  looseQty: number;
  valueCents: number;
  amountCents: number | null;
  entryId: string | null;
  supplierId: string | null;
  billNo: string | null;
  note: string | null;
  /** The line this one corrects. */
  correctsId: number | null;
  happenedOn: IsoDate;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  archived: boolean;
}

/** What a supplier is owed. */
export interface SupplierBalance {
  supplierId: string;
  name: string;
  phone: string | null;
  boughtCents: number;
  paidCents: number;
  owedCents: number;
  nextDue: IsoDate | null;
}

/** Days ahead that count as "expires soon". */
export const EXPIRY_SOON_DAYS = 30;

/** A product that has not sold for this many days is slow-moving (spec D11 "Alerts"). */
export const SLOW_MOVING_DAYS = 60;

/** A payment due within this many days is shown as due soon on Home. */
export const DUE_SOON_DAYS = 7;

export type BatchState = "empty" | "expired" | "soon" | "ok";

/** Where a batch stands today: used up, past its date, close to it, or fine. */
export function batchState(batch: Pick<StockBatch, "qtyLeft" | "looseLeft" | "expiryDate" | "cancelled">, today: IsoDate): BatchState {
  if (batch.cancelled || (batch.qtyLeft <= 0 && batch.looseLeft <= 0)) return "empty";
  if (batch.expiryDate === null) return "ok";
  if (batch.expiryDate < today) return "expired";
  return batch.expiryDate <= addDays(today, EXPIRY_SOON_DAYS) ? "soon" : "ok";
}

/** Rounds away the tiny errors of decimal quantities ("43.00000001" → 43). */
export function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * "96 bags + 43 kg": packs first, then what is loose. Only what exists is named;
 * nothing at all reads "0 bags". `count` writes one amount with its unit in the
 * person's language.
 */
export function describeQuantity(
  stock: { qty: number; loose: number; unit: string; looseUnit: string | null },
  count: (unit: string, amount: number) => string,
): string {
  const packs = roundQuantity(stock.qty);
  const loose = roundQuantity(stock.loose);
  const parts: string[] = [];
  if (packs !== 0 || loose === 0 || stock.looseUnit === null) parts.push(count(stock.unit, packs));
  if (loose !== 0 && stock.looseUnit !== null) parts.push(count(stock.looseUnit, loose));
  return parts.join(" + ");
}

/** The value of the stock of a batch at its cost: whole packs plus loose units (a share of a pack). */
export function batchValueCents(batch: Pick<StockBatch, "qtyLeft" | "looseLeft" | "costCents">, packSize: number | null): number {
  return Math.round(batch.qtyLeft * batch.costCents + (batch.looseLeft * batch.costCents) / (packSize ?? 1));
}

/** What one batch earns when everything left is sold at its prices, minus its cost. */
export function batchPotentialProfitCents(
  batch: Pick<StockBatch, "qtyLeft" | "costCents" | "priceCents">,
): number {
  return Math.round(batch.qtyLeft * (batch.priceCents - batch.costCents));
}

/** True when a history line can still be corrected: not a sale (that is "Undo sale"), not already fixed, not itself a fix. */
export function canCorrectMovement(movement: Pick<StockMovement, "id" | "kind" | "correctsId">, correctedIds: ReadonlySet<number>): boolean {
  return movement.kind !== "sale" && movement.correctsId === null && !correctedIds.has(movement.id);
}

/** The batches a sale can use, oldest first (the order the database sells in). Expired ones only when `includeExpired`. */
export function sellableBatches(batches: readonly StockBatch[], today: IsoDate, includeExpired = false): StockBatch[] {
  return batches
    .filter((batch) => batchState(batch, today) !== "empty" && (includeExpired || batchState(batch, today) !== "expired"))
    .toSorted((a, b) => a.receivedOn.localeCompare(b.receivedOn));
}
