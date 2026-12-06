import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { isLossLine } from "./stock-report-model";
import type { ReportRequest } from "./report-params";
import { StockReportRepository, type StockReportSize } from "./stock-report-repository";
import {
  buildStockBatchProfitReport,
  buildStockCountReport,
  buildStockExpiryReport,
  buildStockLossesReport,
  buildStockMovementReport,
  buildStockOnHandReport,
  buildStockPurchaseReport,
  buildStockSlowReport,
  type StockReport,
} from "./stock-report-model";

/** A stock report and a flag saying the figures are not complete (more lines than one report loads). */
export interface LoadedStockReport {
  report: StockReport;
  truncated: boolean;
}

/** What a stock report needs that is not in the address: who the shop's owner is (to say who wrote a line down). */
export interface StockReportFacts {
  ownerId: string;
}

/**
 * Collects what one stock report needs and builds it (spec D11 "Stock reports"). Everything is asked
 * through the person's own login, so Row Level Security and the role check in the database apply, and
 * the numbers come from the same functions for the screen, the print page, the PDF and the Excel file.
 * `size` says how many lines a report may load: the screen and the PDF load fewer than an Excel file.
 */
export async function loadStockReport(
  db: SupabaseClient<Database>,
  businessId: string,
  request: ReportRequest,
  facts: StockReportFacts,
  size: StockReportSize,
): Promise<LoadedStockReport> {
  const repository = new StockReportRepository(db);
  const { period } = request;

  switch (request.kind) {
    case "stock_on_hand": {
      const rows = await repository.onHand(businessId, request.date);
      const { units } = await repository.products(rows.map((row) => row.productId));
      return { report: buildStockOnHandReport({ asOf: request.date, rows, units }), truncated: false };
    }

    case "stock_movement": {
      const { movements, truncated } = await repository.movements(businessId, period, request.filters, size);
      const [{ names, units }, supplierNames] = await Promise.all([
        repository.products(movements.map((movement) => movement.productId)),
        repository.supplierNames(businessId),
      ]);
      return {
        report: buildStockMovementReport({ period, filters: request.filters, movements, truncated, productNames: names, units, supplierNames }),
        truncated,
      };
    }

    case "stock_purchases": {
      const { rows, truncated } = await repository.purchases(businessId, period, size);
      const [{ names, units }, supplierNames] = await Promise.all([
        repository.products(rows.map((row) => row.productId)),
        repository.supplierNames(businessId),
      ]);
      return { report: buildStockPurchaseReport({ period, rows, truncated, productNames: names, units, supplierNames }), truncated };
    }

    case "stock_batch_profit": {
      const rows = await repository.withProducts(await repository.batchProfit(businessId, period));
      const { units } = await repository.products(rows.flatMap((row) => (row.productId ? [row.productId] : [])));
      return { report: buildStockBatchProfitReport({ period, rows, units }), truncated: false };
    }

    case "stock_slow": {
      const rows = await repository.slow(businessId, request.days);
      const { units } = await repository.products(rows.map((row) => row.productId));
      return { report: buildStockSlowReport({ asOf: period.end, days: request.days, rows, units }), truncated: false };
    }

    case "stock_expiry": {
      const rows = await repository.withProducts(await repository.expiry(businessId, request.days));
      const { units } = await repository.products(rows.flatMap((row) => (row.productId ? [row.productId] : [])));
      return { report: buildStockExpiryReport({ asOf: period.start, days: request.days, rows, units }), truncated: false };
    }

    case "stock_losses": {
      const { changes, truncated } = await repository.changes(businessId, period, size);
      const losses = changes.filter(({ movement }) => isLossLine(movement) && movement.correctsId === null);
      const [corrected, { names, units }] = await Promise.all([
        repository.correctedAmong(losses.map(({ movement }) => movement.id)),
        repository.products(losses.map(({ movement }) => movement.productId)),
      ]);
      return {
        report: buildStockLossesReport({ period, changes: losses, corrected, ownerId: facts.ownerId, truncated, productNames: names, units }),
        truncated,
      };
    }

    case "stock_count": {
      const counts = await repository.countsOn(businessId, request.date);
      const last = counts.reduce((highest, { movement }) => Math.max(highest, movement.id), 0);
      const [corrected, history, { names, units }] = await Promise.all([
        repository.correctedAmong(counts.map(({ movement }) => movement.id)),
        counts.length > 0 ? repository.batchHistory(counts.map(({ movement }) => movement.batchId), last) : [],
        repository.products(counts.map(({ movement }) => movement.productId)),
      ]);
      return {
        report: buildStockCountReport({ date: request.date, counts, history, corrected, ownerId: facts.ownerId, productNames: names, units }),
        truncated: false,
      };
    }

    default:
      // The money reports are loaded by `loadReport`; a stock report never reaches here with another kind.
      throw new Error(`Not a stock report: ${request.kind}`);
  }
}
