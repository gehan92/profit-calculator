import { z } from "zod";
import { addDays, isIsoDate, utcIsoDate } from "@/lib/dates";
import { MAX_AMOUNT_CENTS, MAX_QUANTITY } from "@/lib/entries/entry";

/**
 * What each stock form sends (spec D11), checked in the browser and again on the
 * server. Money is in cents, quantities have up to 3 decimals. The database checks
 * everything once more (`stock_in`, `record_sale`, …).
 */

export const STOCK_NOTE_MAX = 200;
export const BILL_NO_MAX = 40;
export const SUPPLIER_NAME_MAX = 80;
export const SUPPLIER_PHONE_MAX = 20;
export const SUPPLIER_NOTES_MAX = 200;

export const STOCK_LOSS_REASONS = ["damaged", "expired", "lost", "own_use", "returned_to_supplier"] as const;
export const STOCK_GAIN_REASONS = ["found", "mistake"] as const;
export const STOCK_ADJUST_REASONS = [...STOCK_LOSS_REASONS, ...STOCK_GAIN_REASONS] as const;
export type StockAdjustReason = (typeof STOCK_ADJUST_REASONS)[number];

export type StockMovementReason = StockAdjustReason | "count_difference";

function threeDecimals(value: number): boolean {
  return Math.abs(Math.round(value * 1000) - value * 1000) < 1e-6;
}

const quantity = z.number().positive("quantityRequired").max(MAX_QUANTITY, "quantityRequired").refine(threeDecimals, "quantityRequired");
const signedQuantity = z.number().min(-MAX_QUANTITY).max(MAX_QUANTITY).refine(threeDecimals, "quantityRequired");
const cents = z.number().int().min(0, "invalidAmount").max(MAX_AMOUNT_CENTS, "invalidAmount");

/** The day of the record: a real date, not before 2000 and not further ahead than the server's "tomorrow". */
const day = z
  .string()
  .refine(isIsoDate, "invalidDate")
  .refine((date) => date >= "2000-01-01", "invalidDate")
  .refine((date) => date <= addDays(utcIsoDate(), 1), "futureDate");

const optionalDate = day.nullable().default(null);
const note = z
  .string()
  .trim()
  .max(STOCK_NOTE_MAX, "noteTooLong")
  .nullable()
  .default(null)
  .transform((value) => value || null);

/** The whole cost of a load in cents: quantity × cost, plus the extra cost per unit or for the whole load. Same rounding as the database. */
export function stockInTotalCents(input: { quantity: number; unitCostCents: number; extraCents: number; extraPer: "unit" | "load" }): number {
  const extra = input.extraPer === "unit" ? input.quantity * input.extraCents : input.extraCents;
  return Math.round(input.quantity * input.unitCostCents + extra);
}

export const stockInSchema = z
  .object({
    productId: z.uuid(),
    quantity,
    unitCostCents: cents,
    priceCents: cents,
    loosePriceCents: cents.nullable().default(null),
    extraCents: cents.default(0),
    extraPer: z.enum(["unit", "load"]).default("unit"),
    supplierId: z.uuid().nullable().default(null),
    billNo: z
      .string()
      .trim()
      .max(BILL_NO_MAX, "billTooLong")
      .nullable()
      .default(null)
      .transform((value) => value || null),
    expiryDate: optionalDate,
    /** Paid now (a money-out record). The form starts it at the whole bill. */
    paidCents: cents,
    dueDate: optionalDate,
    date: day,
    /** Stock already on the shelf: no money is spent and nothing is owed. */
    opening: z.boolean().default(false),
    note,
  })
  .refine((input) => input.opening || input.paidCents <= stockInTotalCents(input), { message: "paidTooMuch", path: ["paidCents"] })
  // Some of the bill is still unpaid: a supplier must be named, or nobody knows who is owed.
  .refine((input) => input.opening || input.paidCents >= stockInTotalCents(input) || input.supplierId !== null, {
    message: "supplierRequired",
    path: ["supplierId"],
  });

export type StockInInput = z.output<typeof stockInSchema>;

export const saleSchema = z.object({
  productId: z.uuid(),
  quantity,
  /** Sold by the loose unit (kg) instead of whole packs (bags). */
  loose: z.boolean().default(false),
  date: day,
  /** A chosen batch (to sell an expired one on purpose); otherwise the oldest good batch is used. */
  batchId: z.uuid().nullable().default(null),
  /** A price agreed with the customer, per unit, instead of the batch's price. */
  priceCents: cents.nullable().default(null),
  note,
});

export type SaleInput = z.output<typeof saleSchema>;

export const openPackSchema = z.object({
  productId: z.uuid(),
  count: z.number().int().min(1, "quantityRequired").max(1000, "quantityRequired"),
  batchId: z.uuid().nullable().default(null),
  date: day,
});

export type OpenPackInput = z.output<typeof openPackSchema>;

export const adjustSchema = z
  .object({
    batchId: z.uuid(),
    /** The CHANGE in packs (negative lowers the stock). */
    quantity: signedQuantity.default(0),
    /** The CHANGE in loose units. */
    loose: signedQuantity.default(0),
    reason: z.enum(STOCK_ADJUST_REASONS),
    date: day,
    note,
  })
  .refine((input) => input.quantity !== 0 || input.loose !== 0, { message: "quantityRequired", path: ["quantity"] })
  .refine(
    (input) =>
      (STOCK_GAIN_REASONS as readonly string[]).includes(input.reason) || (input.quantity <= 0 && input.loose <= 0),
    { message: "lossMustReduce", path: ["quantity"] },
  );

export type AdjustInput = z.output<typeof adjustSchema>;

export const countSchema = z.object({
  batchId: z.uuid(),
  counted: z.number().min(0, "quantityRequired").max(MAX_QUANTITY, "quantityRequired").refine(threeDecimals, "quantityRequired"),
  /** What was counted loose, or `null` when the batch has no loose stock. */
  countedLoose: z.number().min(0, "quantityRequired").max(MAX_QUANTITY, "quantityRequired").refine(threeDecimals, "quantityRequired").nullable().default(null),
  date: day,
  note,
});

export type CountInput = z.output<typeof countSchema>;

export const paySupplierSchema = z.object({
  supplierId: z.uuid(),
  amountCents: cents.refine((value) => value > 0, "invalidAmount"),
  date: day,
  note,
});

export type PaySupplierInput = z.output<typeof paySupplierSchema>;

const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .nullable()
    .default(null)
    .transform((value) => value || null);

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "nameRequired").max(SUPPLIER_NAME_MAX, "nameTooLong"),
  phone: optionalText(SUPPLIER_PHONE_MAX, "phoneTooLong"),
  notes: optionalText(SUPPLIER_NOTES_MAX, "notesTooLong"),
});

export type SupplierInput = z.output<typeof supplierSchema>;
