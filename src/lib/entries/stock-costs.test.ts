import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import si from "@/messages/si.json";
import ta from "@/messages/ta.json";
import { STOCK_LOSSES_REF, STOCK_SOLD_REF, stockCostMessageKey } from "./stock-costs";

describe("stockCostMessageKey", () => {
  it("names the two stock costs the database adds, in every language", () => {
    for (const ref of [STOCK_SOLD_REF, STOCK_LOSSES_REF]) {
      const key = stockCostMessageKey(ref);
      expect(key).not.toBeNull();
      for (const messages of [en, si, ta]) expect(messages.summary[key!]).toBeTruthy();
    }
  });

  it("leaves a category alone", () => {
    expect(stockCostMessageKey("stock")).toBeNull();
    expect(stockCostMessageKey("rent")).toBeNull();
  });
});
