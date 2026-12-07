"use client";

import { useTranslations } from "next-intl";
import { useCategoryCatalog } from "@/components/shop-catalog-context";
import { stockCostMessageKey } from "@/lib/entries/stock-costs";

/**
 * The name of a cost on the Summary: a category of the shop, or one of the two costs of a
 * shop that keeps stock ("Cost of the stock you sold", "Stock lost or damaged").
 */
export function useCostLabel(): (ref: string) => string {
  const t = useTranslations("summary");
  const catalog = useCategoryCatalog();
  return (ref) => {
    const stockCost = stockCostMessageKey(ref);
    return stockCost ? t(stockCost) : catalog.label(ref, "expense");
  };
}
