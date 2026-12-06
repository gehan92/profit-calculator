import { describe, expect, it } from "vitest";
import {
  BUSINESS_TYPE_CHOICES,
  BUSINESS_TYPES,
  businessTypeOrDefault,
  choiceFor,
  DEFAULT_BUSINESS_TYPE,
  isBusinessType,
} from "./business-types";

describe("business types", () => {
  it("lists the 13 codes the database accepts (migrations 0005 + 0014)", () => {
    expect([...BUSINESS_TYPES].toSorted()).toEqual(
      ["agro", "bakery", "clothes", "grocery", "hardware", "home", "other", "pharmacy", "restaurant", "salon", "service", "shop", "transport"],
    );
  });

  it("offers the twelve choices of spec C1.7, in that order", () => {
    expect([...BUSINESS_TYPE_CHOICES]).toEqual([
      "shop", "grocery", "agro", "pharmacy", "hardware", "clothes", "restaurant", "bakery", "home", "salon", "transport", "other",
    ]);
  });

  it("only offers codes the database accepts, each once", () => {
    for (const code of BUSINESS_TYPE_CHOICES) expect(BUSINESS_TYPES).toContain(code);
    expect(new Set(BUSINESS_TYPE_CHOICES).size).toBe(BUSINESS_TYPE_CHOICES.length);
  });

  it("shows an old 'service' shop as 'Salon / service' and leaves every other type alone", () => {
    expect(choiceFor("service")).toBe("salon");
    for (const code of BUSINESS_TYPE_CHOICES) expect(choiceFor(code)).toBe(code);
  });

  it("accepts only the listed codes", () => {
    for (const code of BUSINESS_TYPES) expect(isBusinessType(code)).toBe(true);
    for (const bad of ["Shop", "bank", "", null, undefined, 3]) expect(isBusinessType(bad)).toBe(false);
  });

  it("treats a shop with no choice as a plain shop", () => {
    expect(DEFAULT_BUSINESS_TYPE).toBe("shop");
    expect(businessTypeOrDefault(null)).toBe("shop");
    expect(businessTypeOrDefault("nonsense")).toBe("shop");
    expect(businessTypeOrDefault("transport")).toBe("transport");
    expect(businessTypeOrDefault("bakery")).toBe("bakery");
  });
});
