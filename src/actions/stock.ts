"use server";

import { z } from "zod";
import { authorize } from "@/lib/auth/authorize";
import type { Membership } from "@/lib/business/business-repository";
import { refreshDashboard } from "@/lib/dashboard-cache";
import type { Permission } from "@/lib/roles";
import type { Supplier } from "@/lib/stock/stock";
import type { StockErrorCode } from "@/lib/stock/stock-errors";
import {
  adjustSchema,
  countSchema,
  openPackSchema,
  paySupplierSchema,
  saleSchema,
  stockInSchema,
  supplierSchema,
} from "@/lib/stock/stock-input";
import { StockQueryError, StockRepository } from "@/lib/stock/stock-repository";
import { nextStockChoices, parseStockChoices, STOCK_SETTING_KEYS } from "@/lib/stock/stock-settings";

/**
 * Stock Server Actions (spec D11). Each one: check what was sent with zod → check
 * the role → call the database function (which checks the role, the switches and
 * the plan again) → refresh the dashboard → return `{ ok, error? }`.
 */

/** A form field the person can fix. */
export type StockFieldError =
  | "quantityRequired"
  | "invalidAmount"
  | "invalidDate"
  | "futureDate"
  | "noteTooLong"
  | "billTooLong"
  | "paidTooMuch"
  | "supplierRequired"
  | "lossMustReduce"
  | "nameRequired"
  | "nameTooLong"
  | "phoneTooLong"
  | "notesTooLong";

export type StockActionError = StockErrorCode | StockFieldError;

export type StockActionResult<Value = undefined> =
  | (Value extends undefined ? { ok: true } : { ok: true; value: Value })
  | { ok: false; error: StockActionError };

const FIELD_ERRORS: ReadonlySet<string> = new Set<StockFieldError>([
  "quantityRequired",
  "invalidAmount",
  "invalidDate",
  "futureDate",
  "noteTooLong",
  "billTooLong",
  "paidTooMuch",
  "supplierRequired",
  "lossMustReduce",
  "nameRequired",
  "nameTooLong",
  "phoneTooLong",
  "notesTooLong",
]);

const idSchema = z.uuid();

/** The first thing wrong with what was sent, as a message key the screen can show. */
function fieldError(error: z.ZodError): StockActionError {
  const message = error.issues[0]?.message ?? "";
  return FIELD_ERRORS.has(message) ? (message as StockFieldError) : "invalid";
}

async function run<Value>(
  permission: Permission,
  action: (repository: StockRepository, businessId: string, membership: Membership) => Promise<Value>,
): Promise<StockActionResult<Value>> {
  try {
    const access = await authorize(permission, { limit: "entryChange" });
    if (!access.ok) return { ok: false, error: access.error };

    const value = await action(new StockRepository(access.supabase), access.membership.business.id, access.membership);
    refreshDashboard();
    return (value === undefined ? { ok: true } : { ok: true, value }) as StockActionResult<Value>;
  } catch (error) {
    return { ok: false, error: error instanceof StockQueryError ? error.code : "saveFailed" };
  }
}

/** A new load of stock becomes a batch. Staff only when Stock settings allow it (the database checks). */
export async function addStock(input: unknown): Promise<StockActionResult<{ batchId: string }>> {
  const parsed = stockInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("addStock", async (repository, businessId) => ({ batchId: await repository.stockIn(businessId, parsed.data) }));
}

/** Sells from stock: the oldest batch first, with its exact cost. */
export async function sellFromStock(input: unknown): Promise<StockActionResult<{ entryId: string }>> {
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("sellStock", async (repository, businessId) => ({ entryId: await repository.sell(businessId, parsed.data) }));
}

/** Opens packs by hand: 1 bag → 50 kg loose. */
export async function openPacks(input: unknown): Promise<StockActionResult> {
  const parsed = openPackSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("sellStock", (repository, businessId) => repository.openPack(businessId, parsed.data));
}

/** Damaged, expired, lost, own use, returned to the supplier, found, mistake. */
export async function adjustStock(input: unknown): Promise<StockActionResult> {
  const parsed = adjustSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("manageStock", (repository, businessId) => repository.adjust(businessId, parsed.data));
}

/** What is really on the shelf; returns how far the system was off. */
export async function countStock(input: unknown): Promise<StockActionResult<{ qtyDiff: number; looseDiff: number }>> {
  const parsed = countSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("manageStock", (repository, businessId) => repository.count(businessId, parsed.data));
}

/** Puts the stock of a sale back and removes the sale. Staff: their own sale from today (the database checks). */
export async function undoStockSale(entryId: string): Promise<StockActionResult> {
  if (!idSchema.safeParse(entryId).success) return { ok: false, error: "invalid" };
  return run("sellStock", (repository, businessId) => repository.undoSale(businessId, entryId));
}

/** Fixes a line of the stock history by adding the opposite line. */
export async function correctStockMovement(movementId: number, note: string | null): Promise<StockActionResult> {
  if (!Number.isSafeInteger(movementId) || movementId <= 0) return { ok: false, error: "invalid" };
  const cleanNote = typeof note === "string" && note.trim() !== "" ? note.trim().slice(0, 200) : null;
  return run("manageStock", (repository, businessId) => repository.correct(businessId, movementId, cleanNote));
}

/** Pays a supplier what is owed (a money-out record). */
export async function payTheSupplier(input: unknown): Promise<StockActionResult> {
  const parsed = paySupplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("manageStock", (repository, businessId) => repository.paySupplier(businessId, parsed.data));
}

/** Adds a supplier (`id` is `null`) or changes one. */
export async function saveSupplier(id: string | null, input: unknown): Promise<StockActionResult<{ supplier: Supplier }>> {
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "invalid" };
  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: fieldError(parsed.error) };
  return run("manageStock", async (repository, businessId) => ({ supplier: await repository.saveSupplier(businessId, id, parsed.data) }));
}

/** Puts a supplier away; their old bills and payments stay. */
export async function archiveSupplier(id: string): Promise<StockActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "invalid" };
  return run("manageStock", async (repository) => {
    if (!(await repository.archiveSupplier(id))) throw new StockQueryError("put the supplier away", { message: "supplier_not_in_shop" });
  });
}

const settingSchema = z.object({ key: z.enum(STOCK_SETTING_KEYS), value: z.boolean() });

/** Switches one Stock setting. The shop keeps only what differs from its business type. */
export async function saveStockSetting(key: string, value: boolean): Promise<StockActionResult> {
  const parsed = settingSchema.safeParse({ key, value });
  if (!parsed.success) return { ok: false, error: "invalid" };
  return run("manageStock", async (repository, businessId, { business }) => {
    const next = nextStockChoices(business.business_type, parseStockChoices(business.stock_settings), parsed.data.key, parsed.data.value);
    if (!(await repository.saveSettings(businessId, next))) throw new StockQueryError("save the stock settings", { message: "forbidden" });
  });
}
