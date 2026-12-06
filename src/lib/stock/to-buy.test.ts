import { describe, expect, it } from "vitest";
import type { StockLevel } from "./stock";
import { buildToBuyList, firstPerProduct, isOutOfStock, type LastBuy } from "./to-buy";

const level = (name: string, over: Partial<StockLevel> = {}): StockLevel => ({
  productId: name,
  name,
  unit: "bag",
  looseUnit: null,
  packSize: null,
  qty: 50,
  loose: 0,
  priceCents: 100,
  loosePriceCents: null,
  low: false,
  nextExpiry: null,
  ...over,
});

const buy = (productId: string, over: Partial<LastBuy> = {}): LastBuy => ({
  productId,
  supplierId: "s1",
  costCents: 1_078_000,
  receivedOn: "2026-12-01",
  ...over,
});

const suppliers = new Map([["s1", "Lanka Fertilizer"]]);

describe("buildToBuyList", () => {
  it("lists the low products and the ones that ran out, and nothing else", () => {
    const list = buildToBuyList(
      [level("Plenty"), level("Low", { qty: 3, low: true }), level("Gone", { qty: 0, loose: 0 })],
      [],
      suppliers,
    );
    expect(list.map((item) => item.name)).toEqual(["Gone", "Low"]);
  });

  it("puts what ran out first, then sorts by name", () => {
    const list = buildToBuyList(
      [level("Zinc", { qty: 1, low: true }), level("Alum", { qty: 2, low: true }), level("Mud", { qty: 0 })],
      [],
      suppliers,
    );
    expect(list.map((item) => [item.name, item.out])).toEqual([["Mud", true], ["Alum", false], ["Zinc", false]]);
  });

  it("counts loose units as stock: a product with only an opened pack has not run out", () => {
    expect(isOutOfStock({ qty: 0, loose: 12 })).toBe(false);
    expect(isOutOfStock({ qty: 0, loose: 0 })).toBe(true);
    expect(buildToBuyList([level("Urea", { qty: 0, loose: 12, looseUnit: "kg" })], [], suppliers)).toEqual([]);
  });

  it("carries the last buying price, supplier and day", () => {
    const [item] = buildToBuyList([level("Urea", { qty: 3, low: true })], [buy("Urea")], suppliers);
    expect(item).toMatchObject({ lastCostCents: 1_078_000, lastSupplier: "Lanka Fertilizer", lastBoughtOn: "2026-12-01", out: false });
  });

  it("has no price for a product that was never bought, and no supplier name for an unknown or missing supplier", () => {
    const list = buildToBuyList(
      [level("A", { qty: 0 }), level("B", { qty: 0 }), level("C", { qty: 0 })],
      [buy("B", { supplierId: null }), buy("C", { supplierId: "gone" })],
      suppliers,
    );
    expect(list[0]).toMatchObject({ name: "A", lastCostCents: null, lastSupplier: null, lastBoughtOn: null });
    expect(list[1]).toMatchObject({ name: "B", lastCostCents: 1_078_000, lastSupplier: null });
    expect(list[2]).toMatchObject({ name: "C", lastSupplier: null });
  });
});

describe("firstPerProduct", () => {
  it("keeps the first (newest) row of each product", () => {
    const rows = [buy("A", { costCents: 3 }), buy("B", { costCents: 2 }), buy("A", { costCents: 1 })];
    expect(firstPerProduct(rows).map((row) => [row.productId, row.costCents])).toEqual([["A", 3], ["B", 2]]);
  });
});
