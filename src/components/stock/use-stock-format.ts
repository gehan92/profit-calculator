"use client";

import { useTranslations } from "next-intl";
import { useCalcFormat } from "@/components/calculators/use-calc-format";
import { useDateLabels } from "@/components/use-date-labels";
import type { IsoDate } from "@/lib/dates";
import { describeQuantity } from "@/lib/stock/stock";

/** One unit key of the "unitCount" messages ("bag" → "1 bag", "2 bags"). */
type UnitKey = "piece";

/**
 * Writing stock in the person's language: "96 bags + 43 kg", money in the shop's
 * currency and dates in words. The unit names come from our own messages
 * (`unitCount`), so "1 bag" and "2 bags" read right.
 */
export function useStockFormat() {
  const { money } = useCalcFormat();
  const tCount = useTranslations("unitCount");
  const dates = useDateLabels();

  const amount = (unit: string, count: number): string => tCount(unit as UnitKey, { count });

  return {
    money,
    /** "50 kg". */
    amount,
    /** "96 bags + 43 kg". */
    quantity: (stock: { qty: number; loose: number; unit: string; looseUnit: string | null }): string => describeQuantity(stock, amount),
    /** "Sat, Nov 21, 2026". */
    date: (date: IsoDate): string => dates.shortDay(date, true),
  };
}
