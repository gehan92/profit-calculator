import type { SupabaseClient } from "@supabase/supabase-js";
import type { IsoDate } from "@/lib/dates";
import type { StockCostDay } from "@/lib/entries/stock-costs";
import type { Database, Tables } from "@/lib/supabase/types";
import {
  isLooseUnit,
  type LooseUnit,
  type MovementKind,
  type StockBatch,
  type StockLevel,
  type StockMovement,
  type StockValue,
  type Supplier,
  type SupplierBalance,
} from "./stock";
import type { ExpiringBatch } from "./stock-alerts";
import { firstPerProduct, type LastBuy } from "./to-buy";
import type { CountLine } from "./stock-count";
import { HISTORY_PAGE_SIZE, historyRange, searchTerm, type HistoryFilters } from "./history-filters";
import { stockErrorFrom, type StockErrorCode } from "./stock-errors";
import type { AdjustInput, CountInput, OpenPackInput, PaySupplierInput, SaleInput, StockInInput, StockMovementReason, SupplierInput } from "./stock-input";
import type { StockSettingChoices } from "./stock-settings";
import type { SaleBatch } from "./sale-quote";

/** Thrown when Supabase refuses or fails a stock query. `code` says which rule refused it, when the database named one. */
export class StockQueryError extends Error {
  readonly code: StockErrorCode;

  constructor(action: string, cause: { message: string; code?: string }) {
    super(`Could not ${action}: ${cause.message}`);
    this.name = "StockQueryError";
    // A name already used by another supplier.
    this.code = cause.code === "23505" ? "nameTaken" : stockErrorFrom(cause.message);
  }
}

type BatchRow = Tables<"stock_batches">;
type MovementRow = Tables<"stock_movements">;

/** Rows one request reads when working out what each sale cost (Supabase stops at 1,000), and how many requests at most. */
const SALE_COST_PAGE_SIZE = 1000;
const SALE_COST_MAX_PAGES = 20;

const BATCH_COLUMNS =
  "id, product_id, received_on, qty_in, qty_left, loose_left, cost_cents, price_cents, loose_price_cents, expiry_date, supplier_id, bill_no, total_cost_cents, paid_cents, due_date, is_opening, cancelled" as const;
const MOVEMENT_COLUMNS =
  "id, product_id, batch_id, kind, reason, qty, loose_qty, value_cents, amount_cents, entry_id, supplier_id, bill_no, note, corrects_id, happened_on, created_at" as const;

function toBatch(row: Pick<BatchRow, "id" | "product_id" | "received_on" | "qty_in" | "qty_left" | "loose_left" | "cost_cents" | "price_cents" | "loose_price_cents" | "expiry_date" | "supplier_id" | "bill_no" | "total_cost_cents" | "paid_cents" | "due_date" | "is_opening" | "cancelled">): StockBatch {
  return {
    id: row.id,
    productId: row.product_id,
    receivedOn: row.received_on,
    qtyIn: Number(row.qty_in),
    qtyLeft: Number(row.qty_left),
    looseLeft: Number(row.loose_left),
    costCents: Number(row.cost_cents),
    priceCents: Number(row.price_cents),
    loosePriceCents: row.loose_price_cents === null ? null : Number(row.loose_price_cents),
    expiryDate: row.expiry_date,
    supplierId: row.supplier_id,
    billNo: row.bill_no,
    totalCostCents: Number(row.total_cost_cents),
    paidCents: Number(row.paid_cents),
    dueDate: row.due_date,
    isOpening: row.is_opening,
    cancelled: row.cancelled,
  };
}

function toMovement(row: Pick<MovementRow, "id" | "product_id" | "batch_id" | "kind" | "reason" | "qty" | "loose_qty" | "value_cents" | "amount_cents" | "entry_id" | "supplier_id" | "bill_no" | "note" | "corrects_id" | "happened_on" | "created_at">): StockMovement {
  return {
    id: Number(row.id),
    productId: row.product_id,
    batchId: row.batch_id,
    kind: row.kind as MovementKind,
    reason: row.reason as StockMovementReason | null,
    qty: Number(row.qty),
    looseQty: Number(row.loose_qty),
    valueCents: Number(row.value_cents),
    amountCents: row.amount_cents === null ? null : Number(row.amount_cents),
    entryId: row.entry_id,
    supplierId: row.supplier_id,
    billNo: row.bill_no,
    note: row.note,
    correctsId: row.corrects_id === null ? null : Number(row.corrects_id),
    happenedOn: row.happened_on,
    createdAt: row.created_at,
  };
}

/** What a history line needs to know about its product: the name and how it is counted. */
export interface StockProductInfo {
  id: string;
  name: string;
  unit: string;
  looseUnit: LooseUnit | null;
  /** How many loose units one pack opens into (a 50 kg bag), or `null`. */
  packSize: number | null;
}

/** True when a shop has any stock record at all (a shop that never kept stock has none to export). */
export function hasStockRecords(stock: Pick<StockExport, "suppliers" | "batches" | "movements" | "payments">): boolean {
  return stock.suppliers.length + stock.batches.length + stock.movements.length + stock.payments.length > 0;
}

/** The bill price and extra cost of one pack in a product's newest load. */
export interface LastLoad {
  productId: string;
  unitCostCents: number;
  extraCents: number;
}

/** The most history lines one screen loads. */
export const MOVEMENT_PAGE_SIZE = 100;

/** The most batches the Stock count screen lists (a shop with more counts product by product). */
export const COUNT_MAX_BATCHES = 500;

/** The most products the To buy list asks the last price of in one request (a long list in a web address would be refused). */
const LAST_BUY_PRODUCTS = 150;

/** Rows per request when everything is exported, and how many requests per table (Supabase returns 1,000 at most). */
const EXPORT_PAGE_SIZE = 1000;
const EXPORT_MAX_PAGES = 100;

/** Everything about a shop's stock, as "Download all my data" writes it. */
export interface StockExport {
  suppliers: Supplier[];
  batches: StockBatch[];
  movements: StockMovement[];
  payments: { supplierId: string; amountCents: number; paidOn: IsoDate; note: string | null }[];
  /** False when a table had more rows than one export holds. */
  complete: boolean;
}

/**
 * Reads and writes a shop's stock (spec D11). It uses the logged-in person's own
 * client, so the database decides: Owner and Viewer read batches, history and
 * costs; Staff get quantities and prices from `stock_levels` only; nobody writes
 * a table directly, every change goes through a database function that checks
 * the role, the switches and the plan again.
 */
export class StockRepository {
  constructor(private readonly db: SupabaseClient<Database>) {}

  // ----- reading -----------------------------------------------------------------

  /** What is on the shelf per product: quantities and prices, never costs (Staff may read it). */
  async levels(businessId: string): Promise<StockLevel[]> {
    const { data, error } = await this.db.rpc("stock_levels", { b: businessId });
    if (error) throw new StockQueryError("load the stock", error);
    return data.map((row) => ({
      productId: row.product_id,
      name: row.name,
      unit: row.unit,
      looseUnit: isLooseUnit(row.loose_unit) ? row.loose_unit : null,
      packSize: row.pack_size === null ? null : Number(row.pack_size),
      qty: Number(row.qty),
      loose: Number(row.loose),
      priceCents: Number(row.price_cents),
      loosePriceCents: row.loose_price_cents === null ? null : Number(row.loose_price_cents),
      low: row.low,
      nextExpiry: row.next_expiry,
    }));
  }

  /** What the stock is worth at cost per product. Owner and Viewer; Staff get an empty list. */
  async values(businessId: string): Promise<StockValue[]> {
    const { data, error } = await this.db.rpc("stock_overview", { b: businessId });
    if (error) throw new StockQueryError("load the stock value", error);
    return data.map((row) => ({
      productId: row.product_id,
      qty: Number(row.qty),
      loose: Number(row.loose),
      valueCents: Number(row.value_cents),
      batches: Number(row.batches),
    }));
  }

  /** Every batch of a product that was not cancelled, oldest first. Owner and Viewer. */
  async batches(productId: string): Promise<StockBatch[]> {
    const { data, error } = await this.db
      .from("stock_batches")
      .select(BATCH_COLUMNS)
      .eq("product_id", productId)
      .eq("cancelled", false)
      .order("received_on")
      .order("created_at");
    if (error) throw new StockQueryError("load the batches", error);
    return data.map(toBatch);
  }

  /**
   * Every load of the shop that still has stock, oldest first within a product (the order
   * a sale takes them in). Owner and Viewer; the database gives Staff no rows.
   */
  async saleBatches(businessId: string): Promise<SaleBatch[]> {
    const { data, error } = await this.db
      .from("stock_batches")
      .select("id, product_id, received_on, qty_left, loose_left, cost_cents, price_cents, loose_price_cents, expiry_date")
      .eq("business_id", businessId)
      .eq("cancelled", false)
      .or("qty_left.gt.0,loose_left.gt.0")
      .order("received_on")
      .order("created_at")
      .limit(EXPORT_PAGE_SIZE);
    if (error) throw new StockQueryError("load the stock to sell", error);
    return data.map((row) => ({
      id: row.id,
      productId: row.product_id,
      receivedOn: row.received_on,
      qtyLeft: Number(row.qty_left),
      looseLeft: Number(row.loose_left),
      costCents: Number(row.cost_cents),
      priceCents: Number(row.price_cents),
      loosePriceCents: row.loose_price_cents === null ? null : Number(row.loose_price_cents),
      expiryDate: row.expiry_date,
    }));
  }

  /** What the newest load of each product was bought for (bill price and extra cost kept apart). Owner. */
  async lastLoads(businessId: string): Promise<LastLoad[]> {
    const { data, error } = await this.db
      .from("stock_batches")
      .select("product_id, unit_cost_cents, extra_cost_cents")
      .eq("business_id", businessId)
      .eq("cancelled", false)
      .order("is_opening")
      .order("received_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(EXPORT_PAGE_SIZE);
    if (error) throw new StockQueryError("load what was paid last time", error);
    return firstPerProduct(
      data.map((row) => ({ productId: row.product_id, unitCostCents: Number(row.unit_cost_cents), extraCents: Number(row.extra_cost_cents) })),
    );
  }

  /** The newest history lines of a product, and which of them have been corrected. Owner and Viewer. */
  async history(productId: string): Promise<{ movements: StockMovement[]; correctedIds: Set<number> }> {
    const { data, error } = await this.db
      .from("stock_movements")
      .select(MOVEMENT_COLUMNS)
      .eq("product_id", productId)
      .order("id", { ascending: false })
      .limit(MOVEMENT_PAGE_SIZE);
    if (error) throw new StockQueryError("load the stock history", error);
    const movements = data.map(toMovement);
    const correctedIds = new Set(movements.flatMap((movement) => (movement.correctsId === null ? [] : [movement.correctsId])));
    return { movements, correctedIds };
  }

  async suppliers(businessId: string): Promise<Supplier[]> {
    const { data, error } = await this.db
      .from("suppliers")
      .select("id, name, phone, notes, archived")
      .eq("business_id", businessId)
      .eq("archived", false)
      .order("name");
    if (error) throw new StockQueryError("load the suppliers", error);
    return data;
  }

  /**
   * The batches that still have stock, for the Stock count screen: what the system says is on the shelf
   * (whole packs and loose units) and what a pack cost. At most `COUNT_MAX_BATCHES`, oldest first within a product. Owner.
   */
  async countLines(businessId: string): Promise<CountLine[]> {
    const { data, error } = await this.db
      .from("stock_batches")
      .select("id, product_id, received_on, cost_cents, qty_left, loose_left")
      .eq("business_id", businessId)
      .eq("cancelled", false)
      .or("qty_left.gt.0,loose_left.gt.0")
      .order("received_on")
      .order("created_at")
      .limit(COUNT_MAX_BATCHES);
    if (error) throw new StockQueryError("load the batches to count", error);
    const info = await this.productInfo(data.map((row) => row.product_id));
    return data
      .flatMap((row): CountLine[] => {
        const product = info.get(row.product_id);
        if (!product) return [];
        return [{ batchId: row.id, productId: row.product_id, productName: product.name, unit: product.unit, looseUnit: product.looseUnit, packSize: product.packSize, receivedOn: row.received_on, costCents: Number(row.cost_cents), qty: Number(row.qty_left), loose: Number(row.loose_left) }];
      })
      .toSorted((a, b) => a.productName.localeCompare(b.productName) || a.receivedOn.localeCompare(b.receivedOn));
  }

  /** Every supplier including the ones put away: the history still names them. */
  async allSuppliers(businessId: string): Promise<Supplier[]> {
    const { data, error } = await this.db
      .from("suppliers")
      .select("id, name, phone, notes, archived")
      .eq("business_id", businessId)
      .order("name");
    if (error) throw new StockQueryError("load the suppliers", error);
    return data;
  }

  /**
   * What the goods sold cost and what stock was lost, day by day, from `from` to `to` (both
   * included). Home, Entries and Summary add these to the money entries of a shop that keeps
   * stock. Owner and Viewer; nobody else gets rows, and a shop without stock gets none.
   */
  async costsByDay(businessId: string, from: IsoDate, to: IsoDate): Promise<StockCostDay[]> {
    const { data, error } = await this.db.rpc("stock_costs_by_day", { b: businessId, d1: from, d2: to });
    if (error) throw new StockQueryError("load the cost of the stock sold", error);
    return data.map((row) => ({ date: row.day, costOfSalesCents: Number(row.cost_of_sales), lossCents: Number(row.losses) }));
  }

  /**
   * What each stock sale dated `from` or later cost, one number per sale entry (a sale that
   * took from two loads has two history rows; they are added up here). The cost of the goods
   * on the "What you sold" card. Owner and Viewer only: Staff get no rows (RLS), so they never
   * see a cost. A sale that was undone has no entry any more, so it is not in the list.
   */
  async saleCostsByEntry(businessId: string, from: IsoDate): Promise<Map<string, number>> {
    const costs = new Map<string, number>();

    for (let page = 0; page < SALE_COST_MAX_PAGES; page += 1) {
      const start = page * SALE_COST_PAGE_SIZE;
      const { data, error } = await this.db
        .from("stock_movements")
        .select("entry_id, value_cents")
        .eq("business_id", businessId)
        .eq("kind", "sale")
        .not("entry_id", "is", null)
        .gte("happened_on", from)
        .order("id")
        .range(start, start + SALE_COST_PAGE_SIZE - 1);
      if (error) throw new StockQueryError("load what the sales cost", error);

      for (const row of data) {
        if (row.entry_id) costs.set(row.entry_id, (costs.get(row.entry_id) ?? 0) - Number(row.value_cents));
      }
      if (data.length < SALE_COST_PAGE_SIZE) break;
    }
    return costs;
  }

  /** What each supplier is owed, the biggest debt first. Owner and Viewer see every supplier; Staff see names only. */
  async balances(businessId: string): Promise<SupplierBalance[]> {
    const { data, error } = await this.db.rpc("supplier_balances", { b: businessId });
    if (error) throw new StockQueryError("load what suppliers are owed", error);
    return data.map((row) => ({
      supplierId: row.supplier_id,
      name: row.name,
      phone: row.phone,
      boughtCents: Number(row.bought_cents),
      paidCents: Number(row.paid_cents),
      owedCents: Number(row.owed_cents),
      nextDue: row.next_due,
    }));
  }

  /**
   * One page of the stock history of the whole shop, newest first, with the filters of the
   * History screen (spec D11). `total` is the number of lines that match, whatever the page.
   * Owner and Viewer.
   */
  async historyPage(businessId: string, filters: HistoryFilters, today: IsoDate): Promise<{ movements: StockMovement[]; total: number }> {
    const from = (filters.page - 1) * HISTORY_PAGE_SIZE;
    const { rows, total } = await this.filteredMovements(businessId, filters, today, from, from + HISTORY_PAGE_SIZE - 1);
    return { movements: rows, total };
  }

  /** Every line that matches the filters, for the export: pages of 1,000, at most `maxRows`; `complete` is false when there were more. */
  async historyForExport(businessId: string, filters: HistoryFilters, today: IsoDate, maxRows: number): Promise<{ movements: StockMovement[]; complete: boolean }> {
    const movements: StockMovement[] = [];
    for (let from = 0; from < maxRows; from += EXPORT_PAGE_SIZE) {
      const to = Math.min(from + EXPORT_PAGE_SIZE, maxRows) - 1;
      const { rows, total } = await this.filteredMovements(businessId, filters, today, from, to);
      movements.push(...rows);
      if (movements.length >= total) return { movements, complete: true };
    }
    return { movements, complete: false };
  }

  /** The names and units of these products (also archived ones), by id. */
  async productInfo(productIds: readonly string[]): Promise<Map<string, StockProductInfo>> {
    const ids = [...new Set(productIds)];
    const info = new Map<string, StockProductInfo>();
    for (let start = 0; start < ids.length; start += LAST_BUY_PRODUCTS) {
      const { data, error } = await this.db.from("products").select("id, name, unit, loose_unit, pack_size").in("id", ids.slice(start, start + LAST_BUY_PRODUCTS));
      if (error) throw new StockQueryError("load the product names", error);
      for (const row of data) info.set(row.id, { id: row.id, name: row.name, unit: row.unit, looseUnit: isLooseUnit(row.loose_unit) ? row.loose_unit : null, packSize: row.pack_size === null ? null : Number(row.pack_size) });
    }
    return info;
  }

  private async filteredMovements(
    businessId: string,
    filters: HistoryFilters,
    today: IsoDate,
    from: number,
    to: number,
  ): Promise<{ rows: StockMovement[]; total: number }> {
    let query = this.db.from("stock_movements").select(MOVEMENT_COLUMNS, { count: "exact" }).eq("business_id", businessId);
    if (filters.product) query = query.eq("product_id", filters.product);
    if (filters.kind) query = query.eq("kind", filters.kind);
    if (filters.reason) query = query.eq("reason", filters.reason);
    if (filters.supplier) query = query.eq("supplier_id", filters.supplier);
    const range = historyRange(filters, today);
    if (range) query = query.gte("happened_on", range.start).lte("happened_on", range.end);

    // Search: the product name, the bill number or the supplier name.
    const term = searchTerm(filters.search);
    if (term) {
      const [products, suppliers] = await Promise.all([
        this.db.from("products").select("id").eq("business_id", businessId).ilike("name", `%${term}%`).limit(200),
        this.db.from("suppliers").select("id").eq("business_id", businessId).ilike("name", `%${term}%`).limit(200),
      ]);
      if (products.error) throw new StockQueryError("search the stock history", products.error);
      if (suppliers.error) throw new StockQueryError("search the stock history", suppliers.error);
      const conditions = [`bill_no.ilike.%${term}%`];
      if (products.data.length > 0) conditions.push(`product_id.in.(${products.data.map((row) => row.id).join(",")})`);
      if (suppliers.data.length > 0) conditions.push(`supplier_id.in.(${suppliers.data.map((row) => row.id).join(",")})`);
      query = query.or(conditions.join(","));
    }

    const { data, error, count } = await query.order("id", { ascending: false }).range(from, to);
    if (error) throw new StockQueryError("load the stock history", error);
    return { rows: data.map(toMovement), total: count ?? data.length };
  }

  /**
   * What each of these products cost the last time it was bought (real stock in first, the
   * opening stock only when that is all there is). Owner and Viewer. At most `LAST_BUY_PRODUCTS` products.
   */
  async lastBuys(productIds: readonly string[]): Promise<LastBuy[]> {
    if (productIds.length === 0) return [];
    const { data, error } = await this.db
      .from("stock_batches")
      .select("product_id, supplier_id, cost_cents, received_on")
      .in("product_id", productIds.slice(0, LAST_BUY_PRODUCTS))
      .eq("cancelled", false)
      .order("is_opening")
      .order("received_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new StockQueryError("load what was paid last time", error);
    return firstPerProduct(
      data.map((row) => ({ productId: row.product_id, supplierId: row.supplier_id, costCents: Number(row.cost_cents), receivedOn: row.received_on })),
    );
  }

  /** Batches that expire within `days` days, or already have, and still have stock. Owner and Viewer. */
  async expiring(businessId: string, days: number): Promise<ExpiringBatch[]> {
    const { data, error } = await this.db.rpc("expiring_batches", { b: businessId, p_days: days });
    if (error) throw new StockQueryError("load the batches that expire", error);
    return data.map((row) => ({
      batchId: row.batch_id,
      product: row.product,
      expiryDate: row.expiry_date,
      qty: Number(row.qty),
      loose: Number(row.loose),
      valueCents: Number(row.value_cents),
      status: row.status === "expired" ? "expired" : "soon",
    }));
  }

  /**
   * Everything the shop keeps about its stock, for "Download all my data": every supplier (also
   * archived ones), every batch, every history line and every supplier payment. Pages of
   * 1,000 rows, at most `EXPORT_MAX_PAGES` pages of each, and says so when there was more.
   */
  async listForExport(businessId: string): Promise<StockExport> {
    const suppliers = await this.pages("suppliers", (from, to) =>
      this.db.from("suppliers").select("id, name, phone, notes, archived").eq("business_id", businessId).order("name").order("id").range(from, to),
    );
    const batches = await this.pages("batches", (from, to) =>
      this.db.from("stock_batches").select(BATCH_COLUMNS).eq("business_id", businessId).order("received_on").order("id").range(from, to),
    );
    const movements = await this.pages("history", (from, to) =>
      this.db.from("stock_movements").select(MOVEMENT_COLUMNS).eq("business_id", businessId).order("id").range(from, to),
    );
    const payments = await this.pages("supplier payments", (from, to) =>
      this.db.from("supplier_payments").select("supplier_id, amount_cents, paid_on, note").eq("business_id", businessId).order("paid_on").order("id").range(from, to),
    );
    return {
      suppliers: suppliers.rows,
      batches: batches.rows.map(toBatch),
      movements: movements.rows.map(toMovement),
      payments: payments.rows.map((row) => ({ supplierId: row.supplier_id, amountCents: Number(row.amount_cents), paidOn: row.paid_on, note: row.note })),
      complete: suppliers.complete && batches.complete && movements.complete && payments.complete,
    };
  }

  /** Reads one table page by page until a short page comes back (or the page limit is reached). */
  private async pages<Row>(
    what: string,
    query: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string; code?: string } | null }>,
  ): Promise<{ rows: Row[]; complete: boolean }> {
    const rows: Row[] = [];
    for (let page = 0; page < EXPORT_MAX_PAGES; page++) {
      const from = page * EXPORT_PAGE_SIZE;
      const { data, error } = await query(from, from + EXPORT_PAGE_SIZE - 1);
      if (error || !data) throw new StockQueryError(`export the stock ${what}`, error ?? { message: "no data" });
      rows.push(...data);
      if (data.length < EXPORT_PAGE_SIZE) return { rows, complete: true };
    }
    return { rows, complete: false };
  }

  // ----- writing (each one is a database function) --------------------------------

  /** A new load of stock becomes a batch; returns its id. */
  async stockIn(businessId: string, input: StockInInput): Promise<string> {
    const { data, error } = await this.db.rpc("stock_in", {
      b: businessId,
      p_product: input.productId,
      p_qty: input.quantity,
      p_unit_cost: input.unitCostCents,
      p_price: input.priceCents,
      p_loose_price: input.loosePriceCents ?? undefined,
      p_extra: input.extraCents,
      p_extra_per: input.extraPer,
      p_supplier: input.supplierId ?? undefined,
      p_bill: input.billNo ?? undefined,
      p_expiry: input.expiryDate ?? undefined,
      p_paid: input.paidCents,
      p_due: input.dueDate ?? undefined,
      p_date: input.date,
      p_opening: input.opening,
      p_note: input.note ?? undefined,
    });
    if (error) throw new StockQueryError("add the stock", error);
    return data;
  }

  /** Sells from the oldest batch first; returns the id of the money-in entry. */
  async sell(businessId: string, input: SaleInput): Promise<string> {
    const { data, error } = await this.db.rpc("record_sale", {
      b: businessId,
      p_product: input.productId,
      p_qty: input.quantity,
      p_loose: input.loose,
      p_date: input.date,
      p_batch: input.batchId ?? undefined,
      p_price: input.priceCents ?? undefined,
      p_note: input.note ?? undefined,
    });
    if (error) throw new StockQueryError("record the sale", error);
    return data;
  }

  async openPack(businessId: string, input: OpenPackInput): Promise<void> {
    const { error } = await this.db.rpc("open_pack", {
      b: businessId,
      p_product: input.productId,
      p_count: input.count,
      p_batch: input.batchId ?? undefined,
      p_date: input.date,
    });
    if (error) throw new StockQueryError("open the pack", error);
  }

  async adjust(businessId: string, input: AdjustInput): Promise<void> {
    const { error } = await this.db.rpc("adjust_stock", {
      b: businessId,
      p_batch: input.batchId,
      p_qty: input.quantity,
      p_loose: input.loose,
      p_reason: input.reason,
      p_date: input.date,
      p_note: input.note ?? undefined,
    });
    if (error) throw new StockQueryError("change the stock", error);
  }

  /** Sets what is really on the shelf; returns how far the system was off. */
  async count(businessId: string, input: CountInput): Promise<{ qtyDiff: number; looseDiff: number }> {
    const { data, error } = await this.db.rpc("count_stock", {
      b: businessId,
      p_batch: input.batchId,
      p_counted: input.counted,
      p_counted_loose: input.countedLoose ?? undefined,
      p_date: input.date,
      p_note: input.note ?? undefined,
    });
    if (error) throw new StockQueryError("save the count", error);
    const row = data[0];
    return { qtyDiff: Number(row?.qty_diff ?? 0), looseDiff: Number(row?.loose_diff ?? 0) };
  }

  /** Puts the stock back and removes the sale's money-in entry (it stays in the entry history). */
  async undoSale(businessId: string, entryId: string): Promise<void> {
    const { error } = await this.db.rpc("undo_sale", { b: businessId, p_entry: entryId });
    if (error) throw new StockQueryError("undo the sale", error);
  }

  /** Fixes a stock in, open, adjust or count line by adding the opposite line. */
  async correct(businessId: string, movementId: number, note: string | null): Promise<void> {
    const { error } = await this.db.rpc("correct_movement", { b: businessId, p_id: movementId, p_note: note ?? undefined });
    if (error) throw new StockQueryError("correct the stock history", error);
  }

  async paySupplier(businessId: string, input: PaySupplierInput): Promise<void> {
    const { error } = await this.db.rpc("pay_supplier", {
      b: businessId,
      p_supplier: input.supplierId,
      p_amount: input.amountCents,
      p_date: input.date,
      p_note: input.note ?? undefined,
    });
    if (error) throw new StockQueryError("save the payment", error);
  }

  async saveSupplier(businessId: string, id: string | null, input: SupplierInput): Promise<Supplier> {
    const values = { name: input.name, phone: input.phone, notes: input.notes };
    const query =
      id === null
        ? this.db.from("suppliers").insert({ business_id: businessId, ...values })
        : this.db.from("suppliers").update(values).eq("id", id);
    const { data, error } = await query.select("id, name, phone, notes, archived").single();
    if (error) throw new StockQueryError("save the supplier", error);
    return data;
  }

  /** Puts a supplier away (their old bills and payments stay). */
  async archiveSupplier(id: string): Promise<boolean> {
    const { data, error } = await this.db.from("suppliers").update({ archived: true }).eq("id", id).select("id");
    if (error) throw new StockQueryError("put the supplier away", error);
    return data.length > 0;
  }

  /** Saves the owner's own Stock settings (only what differs from the business type). */
  async saveSettings(businessId: string, choices: StockSettingChoices): Promise<boolean> {
    const { data, error } = await this.db.from("businesses").update({ stock_settings: choices }).eq("id", businessId).select("id");
    if (error) throw new StockQueryError("save the stock settings", error);
    return data.length > 0;
  }
}
