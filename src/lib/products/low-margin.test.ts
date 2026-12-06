import { describe, expect, it } from "vitest";
import { toLowMarginProduct } from "./low-margin";

describe("toLowMarginProduct", () => {
  it("turns a database row into a product, a loss stays a loss", () => {
    expect(toLowMarginProduct({ id: "a", name: "Pen", margin_pct: -25, level: "loss" })).toEqual({
      id: "a",
      name: "Pen",
      marginPct: -25,
      level: "loss",
    });
  });

  it("keeps the margin a number and counts any other level as low", () => {
    const product = toLowMarginProduct({ id: "b", name: "Milk", margin_pct: 4, level: "low" });
    expect(product.marginPct).toBe(4);
    expect(product.level).toBe("low");
    expect(toLowMarginProduct({ id: "c", name: "X", margin_pct: 1, level: "other" }).level).toBe("low");
  });
});
