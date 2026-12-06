import { monthOf, type IsoDate } from "@/lib/dates";
import type { EntryFields, EntryType } from "./entry";
import { stockCostsOfDay, stockCostsOfMonth, sumStockCosts, type StockCostDay } from "./stock-costs";

/**
 * Decides which expenses are hidden costs. The shop's `CategoryCatalog` is
 * the rule (the owner chooses in Settings → Categories); tests can pass a
 * simpler one.
 */
export interface HiddenCostRule {
  isHiddenCost(category: string, type: EntryType): boolean;
}

/**
 * Money in and out for some entries.
 *
 * - `expenseCents` are the shop's own costs (stock, rent, salary…).
 * - `hiddenCostCents` are the costs owners forget (family use, owner salary,
 *   wastage, transport by default): the categories marked "hidden cost".
 * - Profit = Income − Expenses (Part D1): the "cash profit".
 * - Real profit = Profit − hidden costs (Part D2 "Real profit"), so a hidden
 *   cost is subtracted once, never twice.
 *
 * Together, expenses + hidden costs are every expense entry: nothing is lost.
 *
 * A shop that keeps stock is the one exception (spec D11): the money paid for a
 * delivery or to a supplier is cash out but not a cost, so those entries are left
 * out, and the cost of the goods SOLD and the stock LOST come in as `StockCostDay`s
 * instead (cost of goods sold is an expense, stock lost is a hidden cost).
 */
export interface Totals {
  incomeCents: number;
  expenseCents: number;
  hiddenCostCents: number;
  profitCents: number;
  realProfitCents: number;
  count: number;
}

/** The fields that decide a total. */
export type TotalEntry = Pick<EntryFields, "type" | "category" | "amountCents"> & {
  /**
   * Money paid for stock (a delivery or a supplier payment): cash going out, but not a
   * cost until the goods are sold. It is still a record, so it is counted, not added up.
   */
  stockPayment?: boolean;
};

/** The fields a book needs from an entry; works for local and database entries alike. */
export type BookEntry = TotalEntry &
  Pick<EntryFields, "entryDate"> & {
    /** ISO time it was added, used to show the newest first within a day. */
    createdAt: string;
  };

export interface DayGroup<Entry extends BookEntry> {
  date: IsoDate;
  totals: Totals;
  /** Newest first. */
  entries: Entry[];
}

/**
 * Adds up a list of entries by day and by month: today's profit, the month's
 * profit and the "grouped by day, newest first, daily profit per day" list
 * (Part D2 "Home (today)" and "Entries list").
 *
 * Used by guest mode and by the Owner screens.
 */
export class EntryBook<Entry extends BookEntry> {
  /**
   * @param stockCosts The cost of the stock sold and lost, day by day, for the days these
   *   entries cover. Leave out for a shop that does not keep stock (and for guests).
   */
  constructor(
    private readonly entries: readonly Entry[],
    private readonly rule: HiddenCostRule,
    private readonly stockCosts: readonly StockCostDay[] = [],
  ) {}

  get size(): number {
    return this.entries.length;
  }

  /** Totals for one day, e.g. today. */
  forDay(date: IsoDate): Totals {
    return EntryBook.total(this.entries.filter((entry) => entry.entryDate === date), this.rule, stockCostsOfDay(this.stockCosts, date));
  }

  /** Totals for one month, e.g. "2026-11". */
  forMonth(month: string): Totals {
    return EntryBook.total(this.entries.filter((entry) => monthOf(entry.entryDate) === month), this.rule, stockCostsOfMonth(this.stockCosts, month));
  }

  /** Totals for everything in the book. */
  totalAll(): Totals {
    return EntryBook.total(this.entries, this.rule, this.stockCosts);
  }

  /** Every day that has entries or stock costs, newest day first. */
  days(): DayGroup<Entry>[] {
    const byDate = new Map<IsoDate, Entry[]>();
    for (const entry of this.entries) {
      const day = byDate.get(entry.entryDate);
      if (day) day.push(entry);
      else byDate.set(entry.entryDate, [entry]);
    }

    // A day with only a stock cost (stock counted, nothing sold) is still a day of the book.
    const dates = new Set<IsoDate>([...byDate.keys(), ...this.stockCosts.map((day) => day.date)]);
    return [...dates]
      .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
      .map((date) => {
        const entries = byDate.get(date) ?? [];
        return {
          date,
          totals: EntryBook.total(entries, this.rule, stockCostsOfDay(this.stockCosts, date)),
          entries: entries.toSorted((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
        };
      });
  }

  /**
   * Adds up entries. The rule says which expenses are hidden costs. `stockCosts` are the
   * days' cost of goods sold (an expense) and stock lost (a hidden cost), for a shop that keeps stock.
   */
  static total(entries: readonly TotalEntry[], rule: HiddenCostRule, stockCosts: readonly StockCostDay[] = []): Totals {
    const stock = sumStockCosts(stockCosts);
    let incomeCents = 0;
    let expenseCents = stock.costOfSalesCents;
    let hiddenCostCents = stock.lossCents;
    for (const entry of entries) {
      // Paid for stock: cash out, but the cost comes in when the goods are sold.
      if (entry.stockPayment) continue;
      if (entry.type === "income") incomeCents += entry.amountCents;
      else if (rule.isHiddenCost(entry.category, entry.type)) hiddenCostCents += entry.amountCents;
      else expenseCents += entry.amountCents;
    }
    const profitCents = incomeCents - expenseCents;
    return {
      incomeCents,
      expenseCents,
      hiddenCostCents,
      profitCents,
      realProfitCents: profitCents - hiddenCostCents,
      count: entries.length,
    };
  }
}
