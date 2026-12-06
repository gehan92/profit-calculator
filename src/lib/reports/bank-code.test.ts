import { describe, expect, it } from "vitest";
import { bankCodeExpiry, BANK_CODE_DAYS, isBankCode, newBankCode, normalizeBankCode, spacedBankCode } from "./bank-code";

describe("a new bank check code", () => {
  it("is 10 letters from A–Z and digits 2–7", () => {
    for (let i = 0; i < 200; i++) expect(newBankCode()).toMatch(/^[A-Z2-7]{10}$/);
  });

  it("is not the same twice (random)", () => {
    const codes = new Set(Array.from({ length: 500 }, () => newBankCode()));
    expect(codes.size).toBe(500);
  });

  it("maps every byte to one of the 32 symbols, evenly", () => {
    const counts = new Map<string, number>();
    for (let byte = 0; byte < 256; byte++) {
      for (const char of newBankCode(() => new Uint8Array(10).fill(byte))) counts.set(char, (counts.get(char) ?? 0) + 1);
    }
    expect(counts.size).toBe(32);
    expect(new Set(counts.values()).size).toBe(1);
  });

  it("never uses the characters that are easy to mix up when typed from paper", () => {
    const all = Array.from({ length: 300 }, () => newBankCode()).join("");
    expect(all).not.toMatch(/[01 89]/);
  });
});

describe("reading a code typed from paper", () => {
  it("accepts the right shape in any case, with spaces round it", () => {
    expect(isBankCode("ABCDEFGH23")).toBe(true);
    expect(isBankCode(" abcdefgh23 ")).toBe(true);
  });

  it("refuses the wrong length and the wrong characters", () => {
    expect(isBankCode("ABCDEFGH2")).toBe(false);
    expect(isBankCode("ABCDEFGH234")).toBe(false);
    expect(isBankCode("ABCDEFGH01")).toBe(false);
    expect(isBankCode("")).toBe(false);
    expect(isBankCode("ABCDE-FGH2")).toBe(false);
  });

  it("normalizes: capitals, no spaces or dashes", () => {
    expect(normalizeBankCode("abcde fghj-23")).toBe("ABCDEFGHJ23");
    expect(spacedBankCode("ABCDEFGH23")).toBe("ABCDE FGH23");
  });
});

describe("how long a code works", () => {
  it("stops working 90 days after it was made", () => {
    const made = new Date("2026-12-06T10:00:00Z");
    expect(BANK_CODE_DAYS).toBe(90);
    expect(bankCodeExpiry(made).toISOString()).toBe("2027-03-06T10:00:00.000Z");
  });
});
