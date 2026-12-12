import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { IsoDate } from "@/lib/dates";
import type { Database } from "@/lib/supabase/types";
import { StockRepository } from "./stock-repository";

/** What one stock sale cost, in the form a page can hand to the browser (a Map cannot cross). */
export interface SaleCost {
  entryId: string;
  costCents: number;
}

/**
 * The cost of every stock sale since `from`, for the "What you sold" card on Home.
 *
 * Like `loadStockCosts` it ignores the stock switches (the history is there even if the admin
 * later switches stock off) and never throws: a failed lookup gives an empty list, and the
 * card then falls back to each product's cost price, marked as an estimate.
 */
export async function loadSaleCosts(
  supabase: SupabaseClient<Database>,
  businessId: string,
  from: IsoDate,
): Promise<SaleCost[]> {
  try {
    const costs = await new StockRepository(supabase).saleCostsByEntry(businessId, from);
    return [...costs].map(([entryId, costCents]) => ({ entryId, costCents }));
  } catch {
    return [];
  }
}
