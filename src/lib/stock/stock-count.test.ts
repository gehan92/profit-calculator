import { describe, expect, it } from "vitest";
import { countChanges, countDifference, countValueCents, parseCounted, type CountLine } from "./stock-count";

const urea: CountLine = {
  batchId: "b1",
  productId: "p1",
  productName: "Urea",
  unit: "bag",
  looseUnit: "kg",
  packSize: 50,
  receivedOn: "2026-12-05",
  costCents: 1_102_000,
  qty: 97,
  loose: 0,
};
const sugar: CountLine = { ...urea, batchId: "b2", productId: "p2", productName: "Sugar", unit: "piece", looseUnit: null, packSize: null, costCents: 20_000, qty: 10, loose: 0 };

describe("countDifference", () => {
  it("the document's example: the shelf has 96, the system says 97, so 1 bag (11,020) is missing", () => {
    expect(countDifference(urea, { counted: 96, countedLoose: null })).toEqual({ qty: -1, loose: 0, valueCents: -1_102_000 });
  });

  it("is nothing when the box was left empty or the number is the same", () => {
    expect(countDifference(urea, undefined)).toBeNull();
    expect(countDifference(urea, { counted: null, countedLoose: null })).toBeNull();
    expect(countDifference(urea, { counted: 97, countedLoose: null })).toBeNull();
  });

  it("loose stock that was not typed stays as the system has it", () => {
    const opened = { ...urea, qty: 9, loose: 45 };
    expect(countDifference(opened, { counted: 9, countedLoose: null })).toBeNull();
    // 43 kg on the shelf: 2 kg missing at 22,040 a kg (1,102,000 / 50).
    expect(countDifference(opened, { counted: 9, countedLoose: 43 })).toEqual({ qty: 0, loose: -2, valueCents: -44_080 });
  });

  it("found stock is a positive difference", () => {
    expect(countDifference(sugar, { counted: 12, countedLoose: null })).toEqual({ qty: 2, loose: 0, valueCents: 40_000 });
  });

  it("does not make decimals up (2.5 kg is 2.5 kg)", () => {
    const loose = { ...urea, qty: 0, loose: 2.7 };
    expect(countDifference(loose, { counted: 0, countedLoose: 2.5 })?.loose).toBe(-0.2);
  });
});

describe("parseCounted", () => {
  it("reads what was typed, with 0 as a real count and an empty box as not counted", () => {
    expect(parseCounted("97")).toBe(97);
    expect(parseCounted(" 2,5 ")).toBe(2.5);
    expect(parseCounted("0")).toBe(0);
    expect(parseCounted("")).toBeNull();
    expect(parseCounted("abc")).toBeNull();
    expect(parseCounted("1.2345")).toBeNull();
    expect(parseCounted("9999999")).toBeNull();
  });
});

describe("countChanges", () => {
  const lines = [urea, sugar];

  it("keeps only the batches that differ, in order, with what they are worth together", () => {
    const changes = countChanges(lines, { b1: { counted: 96, countedLoose: null }, b2: { counted: 10, countedLoose: null } });
    expect(changes.map((change) => change.line.productName)).toEqual(["Urea"]);
    expect(countValueCents(changes)).toBe(-1_102_000);
  });

  it("adds missing and found stock together", () => {
    const changes = countChanges(lines, { b1: { counted: 96, countedLoose: null }, b2: { counted: 12, countedLoose: null } });
    expect(changes).toHaveLength(2);
    expect(countValueCents(changes)).toBe(-1_102_000 + 40_000);
  });

  it("is empty when nothing was typed", () => {
    expect(countChanges(lines, {})).toEqual([]);
    expect(countValueCents([])).toBe(0);
  });
});
