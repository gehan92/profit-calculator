import type { StockLevel } from "./stock";

/**
 * How much of a counted product can still be sold in one go (spec D11). By the pack:
 * the whole packs on the shelf. By the loose unit: what is loose now, plus every
 * pack that could still be opened when "Open packs" is on.
 */
export function stockLeftFor(
  level: Pick<StockLevel, "qty" | "loose" | "packSize">,
  options: { loose: boolean; openPacks: boolean },
): number {
  if (!options.loose) return level.qty;
  const openable = options.openPacks && level.packSize !== null ? level.qty * level.packSize : 0;
  return Math.round((level.loose + openable) * 1000) / 1000;
}
