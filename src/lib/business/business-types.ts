/**
 * The kinds of business a shop owner can pick (spec C1.7 and D11). The codes are
 * the ones the database accepts (`businesses.business_type`, migrations 0005 and
 * 0014) and the ones the default categories are listed for (migrations 0007 and
 * 0014).
 *
 * `service` is what shops that chose "Service" before the new types have stored.
 * It means the same as `salon`: the pickers show one choice, "Salon / service".
 */
export const BUSINESS_TYPES = [
  "shop",
  "grocery",
  "agro",
  "pharmacy",
  "hardware",
  "clothes",
  "restaurant",
  "bakery",
  "home",
  "salon",
  "service",
  "transport",
  "other",
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** What the pickers (shop setup, Account → Profile) offer: the twelve choices of spec C1.7, in that order. */
export type BusinessTypeChoice = Exclude<BusinessType, "service">;

export const BUSINESS_TYPE_CHOICES = [
  "shop",
  "grocery",
  "agro",
  "pharmacy",
  "hardware",
  "clothes",
  "restaurant",
  "bakery",
  "home",
  "salon",
  "transport",
  "other",
] as const satisfies readonly BusinessTypeChoice[];

/** A shop that has not chosen yet is treated as a plain shop (same rule as the database). */
export const DEFAULT_BUSINESS_TYPE: BusinessType = "shop";

export function isBusinessType(value: unknown): value is BusinessType {
  return typeof value === "string" && (BUSINESS_TYPES as readonly string[]).includes(value);
}

/** The stored value or, for shops made before the choice existed, the default. */
export function businessTypeOrDefault(value: string | null | undefined): BusinessType {
  return isBusinessType(value) ? value : DEFAULT_BUSINESS_TYPE;
}

/** The picker choice that stands for a stored type (an old "service" shows as "Salon / service"). */
export function choiceFor(type: BusinessType): BusinessTypeChoice {
  return type === "service" ? "salon" : type;
}
