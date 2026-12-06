import { describe, expect, it } from "vitest";
import {
  batchState,
  batchValueCents,
  canCorrectMovement,
  describeQuantity,
  roundQuantity,
  sellableBatches,
  type StockBatch,
} from "./stock";
import { stockErrorFrom } from "./stock-errors";
import { adjustSchema, countSchema, paySupplierSchema, saleSchema, stockInSchema, stockInTotalCents, supplierSchema } from "./stock-input";

const count = (unit: string, amount: number) => `${amount} ${unit}`;
const ID = "11111111-1111-4111-8111-111111111111";
const BATCH = "22222222-2222-4222-8222-222222222222";
const today = "2026-12-06";

describe("describeQuantity", () => {
  it("writes packs and loose units together", () => {
    expect(describeQuantity({ qty: 96, loose: 43, unit: "bag", looseUnit: "kg" }, count)).toBe("96 bag + 43 kg");
  });

  it("names only what is there", () => {
    expect(describeQuantity({ qty: 12, loose: 0, unit: "bag", looseUnit: "kg" }, count)).toBe("12 bag");
    expect(describeQuantity({ qty: 0, loose: 43, unit: "bag", looseUnit: "kg" }, count)).toBe("43 kg");
    expect(describeQuantity({ qty: 0, loose: 0, unit: "bag", looseUnit: "kg" }, count)).toBe("0 bag");
  });

  it("ignores loose units for a product that has none", () => {
    expect(describeQuantity({ qty: 5, loose: 0, unit: "piece", looseUnit: null }, count)).toBe("5 piece");
  });

  it("rounds away decimal noise", () => {
    expect(roundQuantity(43.00000001)).toBe(43);
    expect(describeQuantity({ qty: 1, loose: 0.30000000004, unit: "bag", looseUnit: "kg" }, count)).toBe("1 bag + 0.3 kg");
  });
});

describe("batchState", () => {
  const batch = { qtyLeft: 5, looseLeft: 0, expiryDate: null as string | null, cancelled: false };

  it("is ok without an expiry date", () => expect(batchState(batch, today)).toBe("ok"));
  it("is empty when nothing is left or it was cancelled", () => {
    expect(batchState({ ...batch, qtyLeft: 0 }, today)).toBe("empty");
    expect(batchState({ ...batch, cancelled: true }, today)).toBe("empty");
  });
  it("keeps a batch with only loose stock", () => expect(batchState({ ...batch, qtyLeft: 0, looseLeft: 3 }, today)).toBe("ok"));
  it("is expired the day after its date, and fine on the date itself", () => {
    expect(batchState({ ...batch, expiryDate: "2026-12-05" }, today)).toBe("expired");
    expect(batchState({ ...batch, expiryDate: "2026-12-06" }, today)).toBe("soon");
  });
  it("is soon within 30 days and ok after", () => {
    expect(batchState({ ...batch, expiryDate: "2027-01-05" }, today)).toBe("soon");
    expect(batchState({ ...batch, expiryDate: "2027-01-06" }, today)).toBe("ok");
  });
});

describe("batch money", () => {
  it("values whole packs and loose units at cost", () => {
    // 96 bags at Rs 1,075 + 43 kg of a 50 kg bag = 10,320,000 + 92,450 cents
    expect(batchValueCents({ qtyLeft: 96, looseLeft: 43, costCents: 107_500 }, 50)).toBe(10_320_000 + 92_450);
  });
});

describe("sellableBatches", () => {
  const make = (id: string, receivedOn: string, expiryDate: string | null, qtyLeft = 5): StockBatch => ({
    id, productId: ID, receivedOn, qtyIn: 10, qtyLeft, looseLeft: 0, costCents: 100, priceCents: 150, loosePriceCents: null,
    expiryDate, supplierId: null, billNo: null, totalCostCents: 1000, paidCents: 1000, dueDate: null, isOpening: false, cancelled: false,
  });

  it("lists the oldest first and skips expired and empty batches", () => {
    const list = [make("b", "2026-11-20", null), make("a", "2026-11-01", null), make("x", "2026-10-01", "2026-11-30"), make("e", "2026-09-01", null, 0)];
    expect(sellableBatches(list, today).map((b) => b.id)).toEqual(["a", "b"]);
  });

  it("brings expired ones back when asked", () => {
    const list = [make("a", "2026-11-01", null), make("x", "2026-10-01", "2026-11-30")];
    expect(sellableBatches(list, today, true).map((b) => b.id)).toEqual(["x", "a"]);
  });
});

describe("canCorrectMovement", () => {
  it("allows a stock in that was not fixed", () => expect(canCorrectMovement({ id: 1, kind: "in", correctsId: null }, new Set())).toBe(true));
  it("refuses sales (use Undo sale), fixed lines and the fixes themselves", () => {
    expect(canCorrectMovement({ id: 1, kind: "sale", correctsId: null }, new Set())).toBe(false);
    expect(canCorrectMovement({ id: 1, kind: "in", correctsId: null }, new Set([1]))).toBe(false);
    expect(canCorrectMovement({ id: 2, kind: "in", correctsId: 1 }, new Set())).toBe(false);
  });
});

describe("stockInTotalCents", () => {
  it("adds the extra cost per unit", () => expect(stockInTotalCents({ quantity: 10, unitCostCents: 1_000, extraCents: 50, extraPer: "unit" })).toBe(10_500));
  it("adds the extra cost once for the whole load", () => expect(stockInTotalCents({ quantity: 10, unitCostCents: 1_000, extraCents: 50, extraPer: "load" })).toBe(10_050));
  it("is the supplier's urea bill", () => {
    // 100 bags at Rs 11,020 = 1,102,000 rupees
    expect(stockInTotalCents({ quantity: 100, unitCostCents: 1_102_000, extraCents: 0, extraPer: "unit" })).toBe(110_200_000);
  });
});

describe("stockInSchema", () => {
  const base = { productId: ID, quantity: 100, unitCostCents: 1_000, priceCents: 1_500, paidCents: 100_000, date: today };

  it("accepts a plain stock in and fills in the defaults", () => {
    const parsed = stockInSchema.safeParse(base);
    expect(parsed.success && parsed.data).toMatchObject({ extraCents: 0, extraPer: "unit", paidCents: 100_000, opening: false, supplierId: null });
  });

  it("refuses paying more than the bill", () => {
    const parsed = stockInSchema.safeParse({ ...base, paidCents: 100_001, supplierId: ID });
    expect(!parsed.success && parsed.error.issues[0]?.message).toBe("paidTooMuch");
  });

  it("wants a supplier when part of the bill is still owed", () => {
    const parsed = stockInSchema.safeParse({ ...base, paidCents: 50_000 });
    expect(!parsed.success && parsed.error.issues[0]?.message).toBe("supplierRequired");
    expect(stockInSchema.safeParse({ ...base, paidCents: 50_000, supplierId: ID }).success).toBe(true);
  });

  it("lets opening stock through without any money", () => expect(stockInSchema.safeParse({ ...base, paidCents: 0, opening: true }).success).toBe(true));
  it("refuses a quantity of 0 or with 4 decimals", () => {
    expect(stockInSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(stockInSchema.safeParse({ ...base, quantity: 1.2345 }).success).toBe(false);
  });
  it("refuses an invented date", () => expect(stockInSchema.safeParse({ ...base, date: "2026-02-30" }).success).toBe(false));
});

describe("the other stock forms", () => {
  it("a sale defaults to whole packs with no chosen batch or price", () => {
    const parsed = saleSchema.safeParse({ productId: ID, quantity: 5, date: today });
    expect(parsed.success && parsed.data).toMatchObject({ loose: false, batchId: null, priceCents: null, note: null });
  });

  it("an adjustment must lower stock for a loss, but may raise it for 'found'", () => {
    const lost = adjustSchema.safeParse({ batchId: BATCH, quantity: 2, reason: "damaged", date: today });
    expect(!lost.success && lost.error.issues[0]?.message).toBe("lossMustReduce");
    expect(adjustSchema.safeParse({ batchId: BATCH, quantity: -2, reason: "damaged", date: today }).success).toBe(true);
    expect(adjustSchema.safeParse({ batchId: BATCH, quantity: 2, reason: "found", date: today }).success).toBe(true);
    expect(adjustSchema.safeParse({ batchId: BATCH, reason: "found", date: today }).success).toBe(false);
  });

  it("a count may be zero", () => expect(countSchema.safeParse({ batchId: BATCH, counted: 0, date: today }).success).toBe(true));
  it("a supplier payment is more than zero", () => {
    expect(paySupplierSchema.safeParse({ supplierId: ID, amountCents: 0, date: today }).success).toBe(false);
    expect(paySupplierSchema.safeParse({ supplierId: ID, amountCents: 80_000_000, date: today }).success).toBe(true);
  });
  it("a supplier needs a name", () => {
    expect(supplierSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(supplierSchema.safeParse({ name: "Lanka Fertilizer", phone: "" })).toMatchObject({ success: true, data: { phone: null } });
  });
});

describe("stockErrorFrom", () => {
  it("finds the database code inside a longer message", () => {
    expect(stockErrorFrom("not_enough_stock")).toBe("notEnoughStock");
    expect(stockErrorFrom('P0001: raise exception "pro_required"')).toBe("proRequired");
    expect(stockErrorFrom("use_undo_sale")).toBe("useUndoSale");
  });
  it("treats anything unknown as a failed save", () => {
    expect(stockErrorFrom("connection reset")).toBe("saveFailed");
    expect(stockErrorFrom(undefined)).toBe("saveFailed");
  });
});
