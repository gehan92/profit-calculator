import { randomBytes } from "node:crypto";

/**
 * The bank check code printed on a Bank-ready report (spec D10): 10 letters and
 * digits that open a public page saying whether the paper is real. The code is
 * made on the server from random bytes, so it cannot be guessed, and it uses
 * only A–Z and 2–7 (no 0, 1, 8, 9) so it cannot be misread when typed from paper.
 */
export const BANK_CODE_LENGTH = 10;

/** 32 symbols: a random byte maps to one of them evenly (256 = 8 × 32). */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** How long a code opens the check page (spec D10: 90 days). */
export const BANK_CODE_DAYS = 90;

const PATTERN = /^[A-Z2-7]{10}$/;

/** A new random code. `bytes` is for tests. */
export function newBankCode(bytes: (size: number) => Uint8Array = randomBytes): string {
  const random = bytes(BANK_CODE_LENGTH);
  return Array.from(random, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

/** True when `value` has the shape of a code (any case: it is typed from paper). */
export function isBankCode(value: string): boolean {
  return PATTERN.test(value.trim().toUpperCase());
}

/** The code as stored and shown: capital letters, no spaces. */
export function normalizeBankCode(value: string): string {
  return value.replaceAll(/\s|-/g, "").toUpperCase();
}

/** "ABCDE FGHIJ": a code in two halves, easier to read and copy from paper. */
export function spacedBankCode(code: string): string {
  return `${code.slice(0, 5)} ${code.slice(5)}`;
}

/** When a code made at `now` stops working. */
export function bankCodeExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + BANK_CODE_DAYS * 86_400_000);
}
