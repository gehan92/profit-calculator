import { describe, expect, it } from "vitest";
import { buildHistoryCsv, type HistoryCsvText } from "./history-csv";
import type { StockMovement } from "./stock";

const text: HistoryCsvText = {
  columns: { number: "No", date: "Date", product: "Product", type: "Type", reason: "Reason", packs: "Packs", loose: "Loose", value: "Value", amount: "Sold for", supplier: "Supplier", bill: "Bill", note: "Note", correction: "Corrects" },
  kind: (kind) => ({ in: "Stock in", sale: "Sale", open: "Opened", adjust: "Adjusted", count: "Counted" })[kind],
  reason: (reason) => reason,
  date: (date) => date,
};

const movement = (over: Partial<StockMovement>): StockMovement => ({
  id: 7,
  productId: "p1",
  batchId: "b1",
  kind: "sale",
  reason: null,
  qty: -5,
  looseQty: 0,
  valueCents: -107_200,
  amountCents: 120_000,
  entryId: null,
  supplierId: null,
  billNo: null,
  note: null,
  correctsId: null,
  happenedOn: "2026-12-02",
  createdAt: "2026-12-02T08:00:00Z",
  ...over,
});

const context = { currency: "LKR", productNames: new Map([["p1", "Urea"]]), supplierNames: new Map([["s1", "Lanka Fertilizer"]]), text };
const lines = (csv: string) => csv.replace(/^﻿/, "").trimEnd().split("\r\n");

describe("buildHistoryCsv", () => {
  it("starts with the column titles and writes one row per line", () => {
    const rows = lines(buildHistoryCsv([movement({}), movement({ id: 6, kind: "in", qty: 100, valueCents: 107_200_000, amountCents: null })], context));
    expect(rows[0]).toBe("No,Date,Product,Type,Reason,Packs,Loose,Value,Sold for,Supplier,Bill,Note,Corrects");
    expect(rows).toHaveLength(3);
  });

  it("writes quantities and money as plain numbers a spreadsheet can add up", () => {
    const [, row] = lines(buildHistoryCsv([movement({})], context));
    expect(row).toBe("7,2026-12-02,Urea,Sale,,-5,0,-1072.00,1200.00,,,,");
  });

  it("names the supplier, the bill, the reason and what a line corrects", () => {
    const [, row] = lines(buildHistoryCsv([movement({ id: 9, kind: "adjust", reason: "damaged", qty: 0, looseQty: -2.5, valueCents: -26_800, amountCents: null, supplierId: "s1", billNo: "A-17", correctsId: 8 })], context));
    expect(row).toBe("9,2026-12-02,Urea,Adjusted,damaged,0,-2.5,-268.00,,Lanka Fertilizer,A-17,,8");
  });

  it("cannot run a typed note as a spreadsheet formula, and quotes commas", () => {
    const [, row] = lines(buildHistoryCsv([movement({ note: "=HYPERLINK(1)", billNo: "A,1" })], context));
    expect(row).toContain("\"A,1\"");
    expect(row).toContain("'=HYPERLINK(1)");
  });

  it("has only the titles for an empty history", () => {
    expect(lines(buildHistoryCsv([], context))).toHaveLength(1);
  });
});
