import { businessTypeOrDefault, type BusinessType } from "@/lib/business/business-types";

/**
 * Which stock features a shop uses (spec D11 "Stock settings"). Each business
 * type starts with its own defaults; the owner may switch any of them. Only the
 * owner's own choices are stored, so a shop that never changes anything keeps
 * following its type. The same rules live in the database (`stock_defaults()`).
 */

export const STOCK_SETTING_KEYS = ["stock", "batches", "open_packs", "expiry", "staff_stock_in"] as const;
export type StockSettingKey = (typeof STOCK_SETTING_KEYS)[number];

/** Every switch with its final value. */
export type StockSettings = Record<StockSettingKey, boolean>;

/** What the owner changed on purpose (a missing key follows the business type). */
export type StockSettingChoices = Partial<StockSettings>;

const ALL_ON = { stock: true, batches: true, open_packs: true, expiry: true, staff_stock_in: false } as const;
const NONE = { stock: false, batches: false, open_packs: false, expiry: false, staff_stock_in: false } as const;

/** The starting point of each business type. Staff may never add stock in unless the owner allows it. */
const DEFAULTS: Record<BusinessType, StockSettings> = {
  agro: ALL_ON,
  pharmacy: ALL_ON,
  grocery: ALL_ON,
  hardware: { ...ALL_ON, expiry: false },
  shop: { ...ALL_ON, open_packs: false, expiry: false },
  clothes: { ...ALL_ON, open_packs: false, expiry: false },
  // Made-to-order sellers count what they make, not what they buy, so batches stay off.
  home: { ...NONE, open_packs: true, expiry: true },
  bakery: { ...NONE, open_packs: true, expiry: true },
  restaurant: { ...NONE, open_packs: true, expiry: true },
  salon: NONE,
  service: NONE,
  transport: NONE,
  other: NONE,
};

/** What a business type starts with. */
export function stockDefaults(businessType: string | null | undefined): StockSettings {
  return { ...DEFAULTS[businessTypeOrDefault(businessType)] };
}

/** Keeps only the keys the database accepts, each a true or false. */
export function parseStockChoices(value: unknown): StockSettingChoices {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const choices: StockSettingChoices = {};
  for (const key of STOCK_SETTING_KEYS) {
    const flag = (value as Record<string, unknown>)[key];
    if (typeof flag === "boolean") choices[key] = flag;
  }
  return choices;
}

/** What really applies: the type's defaults, then the owner's own choices. */
export function resolveStockSettings(businessType: string | null | undefined, choices: StockSettingChoices): StockSettings {
  return { ...stockDefaults(businessType), ...choices };
}

/**
 * The choices to save after the owner flips one switch. A value that matches the
 * type's default is not kept, so the shop keeps following the type if it changes.
 */
export function nextStockChoices(
  businessType: string | null | undefined,
  current: StockSettingChoices,
  key: StockSettingKey,
  value: boolean,
): StockSettingChoices {
  const rest = { ...current };
  delete rest[key];
  return value === stockDefaults(businessType)[key] ? rest : { ...rest, [key]: value };
}
