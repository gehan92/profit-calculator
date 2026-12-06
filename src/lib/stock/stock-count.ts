import type { IsoDate } from "@/lib/dates";
import { MAX_QUANTITY } from "@/lib/entries/entry";
import { isQuantityInput } from "@/lib/products/quantity";
import { roundQuantity, type LooseUnit } from "./stock";

/** One batch on the Stock count screen: what the system says is on the shelf. */
export interface CountLine {
  batchId: string;
  productId: string;
  productName: string;
  unit: string;
  looseUnit: LooseUnit | null;
  packSize: number | null;
  receivedOn: IsoDate;
  /** What one pack cost (with extra costs). */
  costCents: number;
  qty: number;
  loose: number;
}

/** What the owner typed for one batch. `null` means the box was left empty (not counted). */
export interface CountEntry {
  counted: number | null;
  countedLoose: number | null;
}

/** The difference between the shelf and the system for one batch. */
export interface CountDifference {
  qty: number;
  loose: number;
  /** Negative when stock is missing. Worked out like the database does it. */
  valueCents: number;
}

/**
 * The difference a count would record for a batch, or `null` when the box was left empty or
 * nothing differs. Loose stock that was not typed stays as the system has it (as the database does).
 */
export function countDifference(line: CountLine, entry: CountEntry | undefined): CountDifference | null {
  if (!entry || entry.counted === null) return null;
  const qty = roundQuantity(entry.counted - line.qty);
  const loose = roundQuantity((entry.countedLoose ?? line.loose) - line.loose);
  if (qty === 0 && loose === 0) return null;
  return { qty, loose, valueCents: Math.round(qty * line.costCents + (loose * line.costCents) / (line.packSize ?? 1)) };
}

/** A batch whose count differs, ready to be saved. */
export interface CountChange {
  line: CountLine;
  counted: number;
  countedLoose: number | null;
  difference: CountDifference;
}

/** Every batch whose count differs from the system, in the order of the lines. */
export function countChanges(lines: readonly CountLine[], entries: Readonly<Record<string, CountEntry>>): CountChange[] {
  return lines.flatMap((line) => {
    const entry = entries[line.batchId];
    const difference = countDifference(line, entry);
    if (!entry || entry.counted === null || difference === null) return [];
    return [{ line, counted: entry.counted, countedLoose: entry.countedLoose, difference }];
  });
}

/** What the differences are worth together (negative when stock is missing). */
export function countValueCents(changes: readonly CountChange[]): number {
  return changes.reduce((sum, change) => sum + change.difference.valueCents, 0);
}

/**
 * The number typed in a "Counted" box: 0 is a real count (nothing left), an empty box is `null`
 * (not counted) and so is anything that is not a quantity.
 */
export function parseCounted(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (clean === "" || !isQuantityInput(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) && value >= 0 && value <= MAX_QUANTITY ? value : null;
}
