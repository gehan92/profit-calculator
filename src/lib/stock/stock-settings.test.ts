import { describe, expect, it } from "vitest";
import { BUSINESS_TYPES } from "@/lib/business/business-types";
import { nextStockChoices, parseStockChoices, resolveStockSettings, stockDefaults } from "./stock-settings";

describe("stockDefaults", () => {
  it.each([
    ["agro", { stock: true, batches: true, open_packs: true, expiry: true }],
    ["pharmacy", { stock: true, batches: true, open_packs: true, expiry: true }],
    ["grocery", { stock: true, batches: true, open_packs: true, expiry: true }],
    ["hardware", { stock: true, batches: true, open_packs: true, expiry: false }],
    ["shop", { stock: true, batches: true, open_packs: false, expiry: false }],
    ["clothes", { stock: true, batches: true, open_packs: false, expiry: false }],
    ["home", { stock: false, batches: false, open_packs: true, expiry: true }],
    ["bakery", { stock: false, batches: false, open_packs: true, expiry: true }],
    ["restaurant", { stock: false, batches: false, open_packs: true, expiry: true }],
    ["salon", { stock: false, batches: false, open_packs: false, expiry: false }],
    ["service", { stock: false, batches: false, open_packs: false, expiry: false }],
    ["transport", { stock: false, batches: false, open_packs: false, expiry: false }],
    ["other", { stock: false, batches: false, open_packs: false, expiry: false }],
  ])("%s starts as the spec says", (type, expected) => {
    expect(stockDefaults(type)).toEqual({ ...expected, staff_stock_in: false });
  });

  it("covers every business type, and Staff may never add stock in by default", () => {
    for (const type of BUSINESS_TYPES) expect(stockDefaults(type).staff_stock_in).toBe(false);
  });

  it("treats a missing or unknown type as a plain shop", () => {
    expect(stockDefaults(null)).toEqual(stockDefaults("shop"));
    expect(stockDefaults("spaceship")).toEqual(stockDefaults("shop"));
  });
});

describe("resolveStockSettings", () => {
  it("lets the owner's choices win over the type", () => {
    expect(resolveStockSettings("salon", { stock: true }).stock).toBe(true);
    expect(resolveStockSettings("agro", { expiry: false }).expiry).toBe(false);
    expect(resolveStockSettings("agro", { expiry: false }).batches).toBe(true);
  });
});

describe("nextStockChoices", () => {
  it("keeps a choice that differs from the type", () => {
    expect(nextStockChoices("shop", {}, "expiry", true)).toEqual({ expiry: true });
  });

  it("forgets a choice that goes back to the type's default", () => {
    expect(nextStockChoices("shop", { expiry: true }, "expiry", false)).toEqual({});
  });

  it("leaves the other choices alone", () => {
    expect(nextStockChoices("shop", { expiry: true }, "open_packs", true)).toEqual({ expiry: true, open_packs: true });
  });
});

describe("parseStockChoices", () => {
  it("keeps only known keys with true or false", () => {
    expect(parseStockChoices({ stock: true, expiry: "yes", other: true, batches: false })).toEqual({ stock: true, batches: false });
  });

  it("returns nothing for anything that is not an object", () => {
    expect(parseStockChoices(null)).toEqual({});
    expect(parseStockChoices([true])).toEqual({});
    expect(parseStockChoices("stock")).toEqual({});
  });
});
