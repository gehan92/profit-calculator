import type { CategoryRow } from "@/lib/categories/category";
import type { StoredEntry } from "@/lib/entries/entry";
import { Money } from "@/lib/money";
import type { Product } from "@/lib/products/product";
import type { StockExport } from "@/lib/stock/stock-repository";
import type { PaymentInfo, SubscriptionInfo } from "./billing";
import type { AccountProfile } from "./profile-repository";

/** One shop the person owns, with everything in it. */
export interface ShopData {
  name: string;
  currency: string;
  businessType: string | null;
  categories: readonly CategoryRow[];
  products: readonly Product[];
  entries: readonly StoredEntry[];
  /** The name of an entry's category in the person's language (its own name, or the translated default). */
  categoryLabel: (entry: StoredEntry) => string;
  /** True when the shop has more records than one export can hold. */
  entriesTruncated: boolean;
  /** The shop's stock (batches, history, suppliers), or `null` when it keeps none. */
  stock?: StockExport | null;
}

export interface MyDataInput {
  exportedAt: Date;
  /** The login: email (or phone) and when the person joined. */
  account: { email: string | null };
  profile: AccountProfile;
  shops: readonly ShopData[];
  subscription: SubscriptionInfo | null;
  payments: readonly PaymentInfo[];
  /** When our team looked at the account (times only). */
  supportAccessLog: readonly string[];
}

/**
 * "Download all my data" (Account → Privacy & data, spec D6): everything we
 * keep about the person, as one readable JSON document. Amounts come twice,
 * as cents (exact) and as a decimal number (easy to read in a spreadsheet).
 *
 * It holds nothing that belongs to somebody else: only the person's own
 * profile, the shops they OWN and their own billing. Staff and viewers get
 * their profile and billing only; the shop's records belong to its owner.
 */
export function buildMyDataExport(input: MyDataInput): Record<string, unknown> {
  const { profile } = input;

  return {
    exportedAt: input.exportedAt.toISOString(),
    account: { email: input.account.email },
    profile: {
      name: profile.fullName,
      photo: profile.avatarUrl,
      language: profile.locale,
      dateFormat: profile.dateFormat,
      defaultCurrency: profile.defaultCurrency,
      notifications: profile.notifications,
      supportAccessUntil: profile.supportAccessUntil,
    },
    shops: input.shops.map((shop) => {
      const productNames = new Map(shop.products.map((product) => [product.id, product.name]));
      return {
      name: shop.name,
      currency: shop.currency,
      businessType: shop.businessType,
      categories: shop.categories.map((category) => ({
        key: category.key,
        name: category.name,
        type: category.type,
        countsAs: category.countsAs,
        archived: category.archived,
      })),
      products: shop.products.map((product) => ({
        name: product.name,
        kind: product.kind,
        companyName: product.companyName,
        unit: product.unit,
        costCents: product.costCents,
        priceCents: product.priceCents,
        barcode: product.barcode,
        notes: product.notes,
        archived: product.archived,
        tracksStock: product.trackStock,
        packSize: product.packSize,
        looseUnit: product.looseUnit,
        loosePriceCents: product.loosePriceCents,
        lowStockLevel: product.lowStockLevel,
      })),
      entries: shop.entries.map((entry) => ({
        date: entry.entryDate,
        type: entry.type,
        category: shop.categoryLabel(entry),
        product: entry.productId ? (productNames.get(entry.productId) ?? null) : null,
        quantity: entry.quantity,
        amountCents: entry.amountCents,
        amount: Money.fromCents(entry.amountCents, shop.currency).toDecimalString(),
        note: entry.note,
        addedAt: entry.createdAt,
      })),
      entriesComplete: !shop.entriesTruncated,
      stock: shop.stock ? stockSection(shop.stock, productNames, shop.currency) : null,
      };
    }),
    plan: input.subscription,
    payments: input.payments.map((payment) => ({
      date: payment.paidAt,
      amountCents: payment.amountCents,
      amount: Money.fromCents(payment.amountCents, payment.currency).toDecimalString(),
      currency: payment.currency,
      status: payment.status,
    })),
    supportAccessLog: input.supportAccessLog,
  };
}

/** The stock of a shop as readable JSON: batches, the history (never edited) and who is owed what. Money as cents and as a decimal number. */
function stockSection(stock: StockExport, productNames: ReadonlyMap<string, string>, currency: string): Record<string, unknown> {
  const decimal = (cents: number) => Money.fromCents(cents, currency).toDecimalString();
  const supplierNames = new Map(stock.suppliers.map((supplier) => [supplier.id, supplier.name]));
  const productName = (id: string) => productNames.get(id) ?? null;
  // Batches are numbered 1, 2, 3 … in the order they came in, so the history can point at them without internal ids.
  const batchNumbers = new Map(stock.batches.map((batch, index) => [batch.id, index + 1]));

  return {
    suppliers: stock.suppliers.map((supplier) => ({ name: supplier.name, phone: supplier.phone, notes: supplier.notes, archived: supplier.archived })),
    batches: stock.batches.map((batch, index) => ({
      number: index + 1,
      product: productName(batch.productId),
      receivedOn: batch.receivedOn,
      quantityIn: batch.qtyIn,
      quantityLeft: batch.qtyLeft,
      looseLeft: batch.looseLeft,
      costCents: batch.costCents,
      cost: decimal(batch.costCents),
      priceCents: batch.priceCents,
      loosePriceCents: batch.loosePriceCents,
      expiryDate: batch.expiryDate,
      supplier: batch.supplierId ? (supplierNames.get(batch.supplierId) ?? null) : null,
      billNo: batch.billNo,
      totalCostCents: batch.totalCostCents,
      paidCents: batch.paidCents,
      dueDate: batch.dueDate,
      openingStock: batch.isOpening,
      cancelled: batch.cancelled,
    })),
    history: stock.movements.map((movement) => ({
      number: movement.id,
      date: movement.happenedOn,
      product: productName(movement.productId),
      batch: batchNumbers.get(movement.batchId) ?? null,
      type: movement.kind,
      reason: movement.reason,
      quantity: movement.qty,
      looseQuantity: movement.looseQty,
      valueCents: movement.valueCents,
      value: decimal(movement.valueCents),
      amountCents: movement.amountCents,
      supplier: movement.supplierId ? (supplierNames.get(movement.supplierId) ?? null) : null,
      billNo: movement.billNo,
      note: movement.note,
      correctsNumber: movement.correctsId,
      addedAt: movement.createdAt,
    })),
    supplierPayments: stock.payments.map((payment) => ({
      supplier: supplierNames.get(payment.supplierId) ?? null,
      date: payment.paidOn,
      amountCents: payment.amountCents,
      amount: decimal(payment.amountCents),
      note: payment.note,
    })),
    complete: stock.complete,
  };
}

/** The file name offered for the download, e.g. "profit-calculator-my-data-2026-11-23.json". */
export function myDataFilename(date: string): string {
  return `profit-calculator-my-data-${date}.json`;
}
