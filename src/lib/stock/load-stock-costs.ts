import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { IsoDate } from "@/lib/dates";
import type { StockCostDay } from "@/lib/entries/stock-costs";
import type { Database } from "@/lib/supabase/types";
import { StockRepository } from "./stock-repository";

/**
 * The cost of the stock sold and lost, day by day, for Home, Entries and Summary.
 *
 * It does not look at the stock switches: the history is there even if the admin later
 * switches stock off or the shop leaves Pro, and the profit of those days must not jump.
 * A shop that never kept stock has no history, so it gets an empty list. A failed lookup
 * must not break these screens, so it also gives an empty list (profit is then the
 * cash profit, as before stock existed).
 */
export async function loadStockCosts(
  supabase: SupabaseClient<Database>,
  businessId: string,
  from: IsoDate,
  to: IsoDate,
): Promise<StockCostDay[]> {
  try {
    return await new StockRepository(supabase).costsByDay(businessId, from, to);
  } catch {
    return [];
  }
}
