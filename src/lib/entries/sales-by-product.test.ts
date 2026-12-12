import { describe, expect, it } from "vitest";
import {
  estimateCost,
  isComplete,
  lineProfit,
  summarizeSales,
  type CostedProduct,
  type SoldEntry,
} from "./sales-by-product";

const TODAY = "2026-12-12";

const urea: CostedProduct = { id: "urea", costCents: 600_000, packSize: 50 }; // a 50 kg bag costs 6,000.00
const soap: CostedProduct = { id: "soap", costCents: 8_000, packSize: null };
const noPrice: CostedProduct = { id: "gift", costCents: 0, packSize: null };

const products = new Map([urea, soap, noPrice].map((product) => [product.id, product]));

function sale(fields: Partial<SoldEntry> & { amountCents: number }): SoldEntry {
  return { id: null, type: "income", entryDate: TODAY, ...fields };
}

function summarize(entries: SoldEntry[], saleCosts: Record<string, number> = {}, keep: (e: SoldEntry) => boolean = () => true) {
  return summarizeSales(entries, { saleCosts: new Map(Object.entries(saleCosts)), products, keep });
}

describe("estimateCost", () => {
  it("multiplies the cost price by the quantity", () => {
    expect(estimateCost(soap, 3, false)).toBe(24_000);
  });

  it("splits a pack's cost over its loose units", () => {
    // 5 kg of a 50 kg bag that cost 6,000.00 = 600.00
    expect(estimateCost(urea, 5, true)).toBe(60_000);
  });

  it("is unknown without a product or without a cost price", () => {
    expect(estimateCost(undefined, 1, false)).toBeNull();
    expect(estimateCost(noPrice, 1, false)).toBeNull();
  });
});

describe("summarizeSales", () => {
  it("uses the exact cost of a stock sale (the urea example: 5 kg for 750.00 that cost 600.00)", () => {
    const { lines, totals } = summarize(
      [sale({ id: "e1", amountCents: 75_000, productId: "urea", quantity: 5, soldLoose: true })],
      { e1: 60_000 },
    );

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ productId: "urea", looseQuantity: 5, quantity: 0, salesCents: 75_000, costCents: 60_000, estimated: false });
    expect(lineProfit(lines[0]!)).toBe(15_000);
    expect(isComplete(lines[0]!)).toBe(true);
    expect(lineProfit(totals)).toBe(15_000);
  });

  it("counts a stock sale that cost nothing as a known cost of 0", () => {
    const { lines } = summarize([sale({ id: "e1", amountCents: 5_000, productId: "soap", quantity: 1 })], { e1: 0 });

    expect(lines[0]).toMatchObject({ costCents: 0, unknownCount: 0, estimated: false });
    expect(lineProfit(lines[0]!)).toBe(5_000);
  });

  it("estimates the cost from the product's cost price when there is no stock cost, and says so", () => {
    const { lines, totals } = summarize([sale({ id: "e1", amountCents: 12_000, productId: "soap", quantity: 2 })]);

    expect(lines[0]).toMatchObject({ costCents: 16_000, estimated: true, unknownCount: 0 });
    expect(lineProfit(lines[0]!)).toBe(-4_000);
    expect(totals.estimated).toBe(true);
  });

  it("estimates a sale still waiting on the phone (it has no id yet)", () => {
    const { lines } = summarize([sale({ id: null, amountCents: 20_000, productId: "soap", quantity: 1 })], { anything: 1 });

    expect(lines[0]).toMatchObject({ costCents: 8_000, estimated: true });
  });

  it("leaves a sale without a cost out of the profit but keeps it in the sales", () => {
    const { lines, totals } = summarize([
      sale({ id: "e1", amountCents: 10_000, productId: "gift", quantity: 1 }),
      sale({ id: "e2", amountCents: 30_000, productId: "soap", quantity: 2 }),
    ]);

    const gift = lines.find((line) => line.productId === "gift")!;
    expect(gift).toMatchObject({ salesCents: 10_000, knownSalesCents: 0, costCents: 0, unknownCount: 1 });
    expect(isComplete(gift)).toBe(false);
    expect(totals).toMatchObject({ salesCents: 40_000, knownSalesCents: 30_000, costCents: 16_000, unknownCount: 1 });
    expect(lineProfit(totals)).toBe(14_000);
  });

  it("puts sales with no product last and never knows their cost", () => {
    const { lines } = summarize([
      sale({ id: "e1", amountCents: 900_000 }),
      sale({ id: "e2", amountCents: 1_000, productId: "soap", quantity: 1 }),
    ]);

    expect(lines.map((line) => line.productId)).toEqual(["soap", null]);
    expect(lines[1]).toMatchObject({ salesCents: 900_000, unknownCount: 1, count: 1 });
  });

  it("lists the biggest sales first", () => {
    const { lines } = summarize([
      sale({ id: "e1", amountCents: 1_000, productId: "soap", quantity: 1 }),
      sale({ id: "e2", amountCents: 9_000, productId: "urea", quantity: 1 }),
    ]);

    expect(lines.map((line) => line.productId)).toEqual(["urea", "soap"]);
  });

  it("adds up several sales of one product, in packs and loose separately, without floating point noise", () => {
    const { lines } = summarize([
      sale({ id: "e1", amountCents: 100, productId: "urea", quantity: 0.1, soldLoose: true }),
      sale({ id: "e2", amountCents: 100, productId: "urea", quantity: 0.2, soldLoose: true }),
      sale({ id: "e3", amountCents: 100, productId: "urea", quantity: 2 }),
    ]);

    expect(lines[0]).toMatchObject({ count: 3, quantity: 2, looseQuantity: 0.3, salesCents: 300 });
  });

  it("ignores expenses and entries the filter rejects", () => {
    const { lines, totals } = summarize(
      [
        sale({ id: "e1", amountCents: 5_000, productId: "soap", quantity: 1 }),
        sale({ id: "e2", type: "expense", amountCents: 99_000, productId: "soap", quantity: 1 }),
        sale({ id: "e3", entryDate: "2026-12-11", amountCents: 7_000, productId: "soap", quantity: 1 }),
      ],
      {},
      (entry) => entry.entryDate === TODAY,
    );

    expect(lines).toHaveLength(1);
    expect(totals.salesCents).toBe(5_000);
    expect(totals.count).toBe(1);
  });

  it("gives an empty summary when nothing was sold", () => {
    const { lines, totals } = summarize([]);

    expect(lines).toEqual([]);
    expect(totals).toMatchObject({ count: 0, salesCents: 0, costCents: 0 });
    expect(isComplete(totals)).toBe(false);
  });
});
