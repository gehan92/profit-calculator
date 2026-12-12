import { describe, expect, it } from "vitest";
import { batchProfitCents, groupBatchesByProduct, isExpiredBatch, sellsFirstBatchId } from "./product-batches";
import type { SaleBatch } from "./sale-quote";

function batch(overrides: Partial<SaleBatch> & Pick<SaleBatch, "id">): SaleBatch {
  return {
    productId: "urea",
    receivedOn: "2026-11-01",
    qtyLeft: 1,
    looseLeft: 0,
    costCents: 10_720_00,
    priceCents: 11_200_00,
    loosePriceCents: null,
    expiryDate: null,
    ...overrides,
  };
}

const OLD = batch({ id: "old", receivedOn: "2026-11-01", qtyLeft: 1, costCents: 10_720_00, priceCents: 11_200_00 });
const NEW = batch({ id: "new", receivedOn: "2026-12-10", qtyLeft: 20, costCents: 11_500_00, priceCents: 12_000_00 });

describe("groupBatchesByProduct", () => {
  it("groups the loads by product and keeps the oldest-first order", () => {
    const other = batch({ id: "mop", productId: "mop" });
    const grouped = groupBatchesByProduct([OLD, other, NEW]);

    expect(grouped.get("urea")?.map((load) => load.id)).toEqual(["old", "new"]);
    expect(grouped.get("mop")?.map((load) => load.id)).toEqual(["mop"]);
    expect(grouped.get("nothing")).toBeUndefined();
  });

  it("gives no groups when the shop has no loads or may not see them", () => {
    expect(groupBatchesByProduct([]).size).toBe(0);
    expect(groupBatchesByProduct(null).size).toBe(0);
  });
});

describe("sellsFirstBatchId", () => {
  it("is the oldest load with packs left", () => {
    expect(sellsFirstBatchId([OLD, NEW], "2026-12-12")).toBe("old");
  });

  it("moves on to the next load once the oldest is used up", () => {
    expect(sellsFirstBatchId([batch({ id: "old", qtyLeft: 0 }), NEW], "2026-12-12")).toBe("new");
  });

  it("skips a load past its date, as a sale does", () => {
    const expired = batch({ id: "expired", expiryDate: "2026-12-01" });
    expect(sellsFirstBatchId([expired, NEW], "2026-12-12")).toBe("new");
  });

  it("still sells from a load on the day it expires", () => {
    const lastDay = batch({ id: "last", expiryDate: "2026-12-12" });
    expect(sellsFirstBatchId([lastDay, NEW], "2026-12-12")).toBe("last");
  });

  it("falls back to a load with only loose stock when no whole packs are left", () => {
    const opened = batch({ id: "opened", qtyLeft: 0, looseLeft: 30 });
    expect(sellsFirstBatchId([opened], "2026-12-12")).toBe("opened");
  });

  it("is null when nothing can be sold", () => {
    expect(sellsFirstBatchId([], "2026-12-12")).toBeNull();
    expect(sellsFirstBatchId([batch({ id: "expired", expiryDate: "2026-01-01" })], "2026-12-12")).toBeNull();
  });
});

describe("isExpiredBatch", () => {
  it("is true only after the expiry date", () => {
    expect(isExpiredBatch({ expiryDate: null }, "2026-12-12")).toBe(false);
    expect(isExpiredBatch({ expiryDate: "2026-12-12" }, "2026-12-12")).toBe(false);
    expect(isExpiredBatch({ expiryDate: "2026-12-11" }, "2026-12-12")).toBe(true);
  });
});

describe("batchProfitCents", () => {
  it("is the selling price minus the cost of one pack", () => {
    expect(batchProfitCents(OLD)).toBe(480_00);
    expect(batchProfitCents(NEW)).toBe(500_00);
  });

  it("is a negative number when the pack sells below its cost", () => {
    expect(batchProfitCents({ costCents: 500, priceCents: 400 })).toBe(-100);
  });

  it("is null while the load has no selling price", () => {
    expect(batchProfitCents({ costCents: 500, priceCents: 0 })).toBeNull();
  });
});
