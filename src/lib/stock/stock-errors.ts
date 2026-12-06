/**
 * The reasons a stock action can be refused, in plain words the screens can show.
 * The database raises short codes (`not_enough_stock`); `stockErrorFrom` finds
 * which one is in an error message. Anything else is "saveFailed".
 */
export const STOCK_DB_ERRORS = [
  "forbidden",
  "feature_off",
  "stock_off",
  "pro_required",
  "open_packs_off",
  "no_loose_unit",
  "not_enough_stock",
  "product_not_in_shop",
  "qty_must_be_positive",
  "bad_extra_per",
  "supplier_not_in_shop",
  "paid_out_of_range",
  "no_price",
  "batch_not_in_shop",
  "bad_reason",
  "loss_must_reduce_stock",
  "entry_not_in_shop",
  "not_a_stock_sale",
  "movement_not_in_shop",
  "use_undo_sale",
  "already_corrected",
  "stock_already_used",
] as const;

/** What a screen is told. Anything the person can fix has its own message. */
export type StockErrorCode =
  | "notLoggedIn"
  | "notAllowed"
  | "tooMany"
  | "invalid"
  | "stockOff"
  | "proRequired"
  | "openPacksOff"
  | "noLooseUnit"
  | "notEnoughStock"
  | "notFound"
  | "quantityRequired"
  | "paidTooMuch"
  | "noPrice"
  | "lossMustReduce"
  | "notAStockSale"
  | "useUndoSale"
  | "alreadyCorrected"
  | "stockAlreadyUsed"
  | "nameTaken"
  | "saveFailed";

const FROM_DB: Readonly<Record<(typeof STOCK_DB_ERRORS)[number], StockErrorCode>> = {
  forbidden: "notAllowed",
  feature_off: "stockOff",
  stock_off: "stockOff",
  pro_required: "proRequired",
  open_packs_off: "openPacksOff",
  no_loose_unit: "noLooseUnit",
  not_enough_stock: "notEnoughStock",
  product_not_in_shop: "notFound",
  qty_must_be_positive: "quantityRequired",
  bad_extra_per: "invalid",
  supplier_not_in_shop: "notFound",
  paid_out_of_range: "paidTooMuch",
  no_price: "noPrice",
  batch_not_in_shop: "notFound",
  bad_reason: "invalid",
  loss_must_reduce_stock: "lossMustReduce",
  entry_not_in_shop: "notFound",
  not_a_stock_sale: "notAStockSale",
  movement_not_in_shop: "notFound",
  use_undo_sale: "useUndoSale",
  already_corrected: "alreadyCorrected",
  stock_already_used: "stockAlreadyUsed",
};

/** The error a database message stands for. A message with no known code is `saveFailed`. */
export function stockErrorFrom(message: string | null | undefined): StockErrorCode {
  const text = message ?? "";
  const found = STOCK_DB_ERRORS.find((code) => text.includes(code));
  return found ? FROM_DB[found] : "saveFailed";
}
