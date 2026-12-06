import { describe, expect, it } from "vitest";
import { stockLeftFor } from "./stock-sale";

const urea = { qty: 96, loose: 43, packSize: 50 };

describe("stockLeftFor", () => {
  it("sells whole bags from the bags on the shelf", () => expect(stockLeftFor(urea, { loose: false, openPacks: true })).toBe(96));
  it("sells kilos from what is loose plus the bags that could be opened", () => {
    expect(stockLeftFor(urea, { loose: true, openPacks: true })).toBe(43 + 96 * 50);
  });
  it("sells only what is loose when packs may not be opened", () => {
    expect(stockLeftFor(urea, { loose: true, openPacks: false })).toBe(43);
  });
  it("has nothing to open for a product without a pack size", () => {
    expect(stockLeftFor({ qty: 5, loose: 0, packSize: null }, { loose: true, openPacks: true })).toBe(0);
  });
});
