import type { SupabaseClient } from "@supabase/supabase-js";
import type { IsoDate } from "@/lib/dates";
import type { Period } from "@/lib/report-periods";
import type { MovementKind, StockMovement } from "@/lib/stock/stock";
import { StockRepository } from "@/lib/stock/stock-repository";
import type { StockMovementReason } from "@/lib/stock/stock-input";
import type { Database } from "@/lib/supabase/types";
import type {
  BatchMovementSum,
  StockBatchProfitRow,
  StockChange,
  StockExpiryRow,
  StockFilters,
  StockOnHandRow,
  StockPurchaseRow,
  StockSlowRow,
  StockUnits,
} from "./stock-report-model";
import { ReportQueryError } from "./report-repository";

/** Rows per request (Supabase returns 1,000 at most) and the ids put in one web address. */
const PAGE_SIZE = 1000;
const ID_CHUNK = 150;

/** The most lines a report on the screen or the PDF loads, and the most an Excel file loads. */
export const STOCK_REPORT_LINES = { page: 2000, file: 20_000 } as const;
export type StockReportSize = keyof typeof STOCK_REPORT_LINES;

type PageQuery<Row> = (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;

/**
 * Reads what the 8 stock reports are made of (spec D11, migration 0017). Every call goes through the
 * person's own login, so Row Level Security and the role check inside each database function decide
 * what comes back: Owner and Viewer see their shop's stock and its costs, Staff and others get nothing.
 */
export class StockReportRepository {
  private readonly stock: StockRepository;

  constructor(private readonly db: SupabaseClient<Database>) {
    this.stock = new StockRepository(db);
  }

  /** Stock on hand on one day (the quantity and value at cost, worked out from the history). */
  async onHand(businessId: string, asOf: IsoDate): Promise<StockOnHandRow[]> {
    const { data, error } = await this.db.rpc("stock_on_hand", { b: businessId, p_at: asOf });
    if (error) throw new ReportQueryError("add up the stock on hand", error);
    return data.map((row) => ({ productId: row.product_id, name: row.name, qty: Number(row.qty), loose: Number(row.loose), valueCents: Number(row.value_cents) }));
  }

  /** Products in stock that did not sell for `days` days. */
  async slow(businessId: string, days: number): Promise<StockSlowRow[]> {
    const { data, error } = await this.db.rpc("slow_moving", { b: businessId, p_days: days });
    if (error) throw new ReportQueryError("find the slow-moving stock", error);
    return data.map((row) => ({
      productId: row.product_id,
      name: row.name,
      qty: Number(row.qty),
      loose: Number(row.loose),
      valueCents: Number(row.value_cents),
      lastSold: row.last_sold,
    }));
  }

  /** Batches that expired or expire within `days` days (the product is added by `withProducts`). */
  async expiry(businessId: string, days: number): Promise<Omit<StockExpiryRow, "productId">[]> {
    const { data, error } = await this.db.rpc("expiring_batches", { b: businessId, p_days: days });
    if (error) throw new ReportQueryError("find the batches that expire", error);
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

  /** Sales, cost and profit of each batch that sold in the period (the product is added by `withProducts`). */
  async batchProfit(businessId: string, period: Period): Promise<Omit<StockBatchProfitRow, "productId">[]> {
    const { data, error } = await this.db.rpc("batch_profit", { b: businessId, d1: period.start, d2: period.end });
    if (error) throw new ReportQueryError("add up the profit of each batch", error);
    return data.map((row) => ({
      batchId: row.batch_id,
      product: row.product,
      receivedOn: row.received_on,
      unitCostCents: Number(row.cost_cents),
      priceCents: Number(row.price_cents),
      packsSold: Number(row.packs_sold),
      looseSold: Number(row.loose_sold),
      salesCents: Number(row.sales_cents),
      costOfSalesCents: Number(row.cost_of_sales_cents),
      profitCents: Number(row.profit_cents),
    }));
  }

  /** Gives rows that only know a batch the id of its product, so their units can be looked up. */
  async withProducts<Row extends { batchId: string }>(rows: readonly Row[]): Promise<(Row & { productId: string | null })[]> {
    const products = await this.batchProducts(rows.map((row) => row.batchId));
    return rows.map((row) => ({ ...row, productId: products.get(row.batchId) ?? null }));
  }

  /** The product of each batch, by batch id. */
  async batchProducts(batchIds: readonly string[]): Promise<Map<string, string>> {
    const products = new Map<string, string>();
    const ids = [...new Set(batchIds)];
    for (let start = 0; start < ids.length; start += ID_CHUNK) {
      const { data, error } = await this.db.from("stock_batches").select("id, product_id").in("id", ids.slice(start, start + ID_CHUNK));
      if (error) throw new ReportQueryError("find the products of the batches", error);
      for (const row of data) products.set(row.id, row.product_id);
    }
    return products;
  }

  /** The loads bought in a period (opening stock is not a purchase, a cancelled load never happened), oldest first. */
  async purchases(businessId: string, period: Period, size: StockReportSize): Promise<{ rows: StockPurchaseRow[]; truncated: boolean }> {
    const { rows, truncated } = await this.paged(
      size,
      (from, to) =>
        this.db
          .from("stock_batches")
          .select("id, product_id, received_on, qty_in, cost_cents, total_cost_cents, paid_cents, supplier_id, bill_no")
          .eq("business_id", businessId)
          .eq("cancelled", false)
          .eq("is_opening", false)
          .gte("received_on", period.start)
          .lte("received_on", period.end)
          .order("received_on")
          .order("id")
          .range(from, to),
      "load the purchases",
    );
    return {
      rows: rows.map((row) => ({
        batchId: row.id,
        productId: row.product_id,
        receivedOn: row.received_on,
        qtyIn: Number(row.qty_in),
        unitCostCents: Number(row.cost_cents),
        totalCents: Number(row.total_cost_cents),
        paidCents: Number(row.paid_cents),
        supplierId: row.supplier_id,
        billNo: row.bill_no,
      })),
      truncated,
    };
  }

  /** The newest history lines of a period with the filters of the history screen, and whether there were more. */
  async movements(businessId: string, period: Period, filters: StockFilters, size: StockReportSize): Promise<{ movements: StockMovement[]; truncated: boolean }> {
    const { movements, complete } = await this.stock.historyForExport(
      businessId,
      { ...filters, period: "custom", from: period.start, to: period.end, search: "", page: 1 },
      period.end,
      STOCK_REPORT_LINES[size],
    );
    return { movements, truncated: !complete };
  }

  /** The adjustments and counts of a period, with who wrote each down, newest first. */
  async changes(businessId: string, period: Period, size: StockReportSize): Promise<{ changes: StockChange[]; truncated: boolean }> {
    const { rows, truncated } = await this.paged(
      size,
      (from, to) =>
        this.db
          .from("stock_movements")
          .select("id, product_id, batch_id, kind, reason, qty, loose_qty, value_cents, amount_cents, entry_id, supplier_id, bill_no, note, corrects_id, happened_on, created_at, created_by")
          .eq("business_id", businessId)
          .in("kind", ["adjust", "count"])
          .gte("happened_on", period.start)
          .lte("happened_on", period.end)
          .order("id", { ascending: false })
          .range(from, to),
      "load the losses",
    );
    return { changes: rows.map(toChange), truncated };
  }

  /** The count lines of one day, each with the day its batch was received. */
  async countsOn(businessId: string, date: IsoDate): Promise<(StockChange & { batch: { receivedOn: IsoDate } })[]> {
    const { rows } = await this.paged(
      "page",
      (from, to) =>
        this.db
          .from("stock_movements")
          .select("id, product_id, batch_id, kind, reason, qty, loose_qty, value_cents, amount_cents, entry_id, supplier_id, bill_no, note, corrects_id, happened_on, created_at, created_by")
          .eq("business_id", businessId)
          .eq("kind", "count")
          .eq("happened_on", date)
          .order("id")
          .range(from, to),
      "load the counts",
    );
    const changes = rows.map(toChange);
    const received = new Map<string, IsoDate>();
    const batchIds = [...new Set(changes.map(({ movement }) => movement.batchId))];
    for (let start = 0; start < batchIds.length; start += ID_CHUNK) {
      const { data, error } = await this.db.from("stock_batches").select("id, received_on").in("id", batchIds.slice(start, start + ID_CHUNK));
      if (error) throw new ReportQueryError("load the counted batches", error);
      for (const row of data) received.set(row.id, row.received_on);
    }
    return changes.map((change) => ({ ...change, batch: { receivedOn: received.get(change.movement.batchId) ?? date } }));
  }

  /** Which of these history lines were corrected by a later line. */
  async correctedAmong(ids: readonly number[]): Promise<Set<number>> {
    const corrected = new Set<number>();
    for (let start = 0; start < ids.length; start += ID_CHUNK) {
      const { data, error } = await this.db.from("stock_movements").select("corrects_id").in("corrects_id", ids.slice(start, start + ID_CHUNK));
      if (error) throw new ReportQueryError("find the corrected lines", error);
      for (const row of data) if (row.corrects_id !== null) corrected.add(Number(row.corrects_id));
    }
    return corrected;
  }

  /** The quantity change of every history line of these batches up to a line, to tell what a batch held at a count. */
  async batchHistory(batchIds: readonly string[], upToId: number): Promise<BatchMovementSum[]> {
    const history: BatchMovementSum[] = [];
    const ids = [...new Set(batchIds)];
    for (let start = 0; start < ids.length; start += ID_CHUNK) {
      const chunk = ids.slice(start, start + ID_CHUNK);
      const { rows } = await this.paged(
        "file",
        (from, to) => this.db.from("stock_movements").select("id, batch_id, qty, loose_qty").in("batch_id", chunk).lte("id", upToId).order("id").range(from, to),
        "load the history of the batches",
      );
      history.push(...rows.map((row) => ({ batchId: row.batch_id, id: Number(row.id), qty: Number(row.qty), loose: Number(row.loose_qty) })));
    }
    return history;
  }

  /** How each of these products is counted, and their names (also archived products). */
  async products(productIds: readonly string[]): Promise<{ names: Map<string, string>; units: Map<string, StockUnits> }> {
    const info = await this.stock.productInfo(productIds);
    const names = new Map<string, string>();
    const units = new Map<string, StockUnits>();
    for (const [id, product] of info) {
      names.set(id, product.name);
      units.set(id, { unit: product.unit, looseUnit: product.looseUnit });
    }
    return { names, units };
  }

  /** The products that keep stock and the suppliers of the shop, for the filters of the Stock movement report. */
  async choices(businessId: string): Promise<{ products: { id: string; name: string }[]; suppliers: { id: string; name: string }[] }> {
    const [products, suppliers] = await Promise.all([
      this.db.from("products").select("id, name").eq("business_id", businessId).eq("track_stock", true).order("name").limit(500),
      this.stock.allSuppliers(businessId),
    ]);
    if (products.error) throw new ReportQueryError("load the products", products.error);
    return { products: products.data, suppliers: suppliers.map((supplier) => ({ id: supplier.id, name: supplier.name })) };
  }

  /** The names of the shop's suppliers (also archived ones), by id. */
  async supplierNames(businessId: string): Promise<Map<string, string>> {
    return new Map((await this.stock.allSuppliers(businessId)).map((supplier) => [supplier.id, supplier.name]));
  }

  /** Reads pages of 1,000 up to the size's limit, and says when there was more. */
  private async paged<Row>(size: StockReportSize, query: PageQuery<Row>, action: string): Promise<{ rows: Row[]; truncated: boolean }> {
    const limit = STOCK_REPORT_LINES[size];
    const rows: Row[] = [];
    for (let from = 0; from < limit; from += PAGE_SIZE) {
      const to = Math.min(from + PAGE_SIZE, limit) - 1;
      const { data, error } = await query(from, to);
      if (error || !data) throw new ReportQueryError(action, error ?? { message: "no data" });
      rows.push(...data);
      if (data.length < to - from + 1) return { rows, truncated: false };
    }
    return { rows, truncated: true };
  }
}

type ChangeRow = Database["public"]["Tables"]["stock_movements"]["Row"];

function toChange(row: Pick<ChangeRow, "id" | "product_id" | "batch_id" | "kind" | "reason" | "qty" | "loose_qty" | "value_cents" | "amount_cents" | "entry_id" | "supplier_id" | "bill_no" | "note" | "corrects_id" | "happened_on" | "created_at" | "created_by">): StockChange {
  return {
    createdBy: row.created_by,
    movement: {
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
    },
  };
}
