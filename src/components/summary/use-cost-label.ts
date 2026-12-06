"use client";

import { useTranslations } from "next-intl";
import { useCategoryCatalog } from "@/components/shop-catalog-context";
import { STOCK_LOSSES_REF, STOCK_SOLD_REF } from "@/lib/entries/stock-costs";

/**
 * The name of a cost on the Summary: a category of the shop, or one of the two costs of a
 * shop that keeps stock ("Cost of the stock you sold", "Stock lost or damaged").
 */
export function useCostLabel(): (ref: string) => string {
  const t = useTranslations("summary");
  const catalog = useCategoryCatalog();
  return (ref) => {
    if (ref === STOCK_SOLD_REF) return t("stockSold");
    if (ref === STOCK_LOSSES_REF) return t("stockLosses");
    return catalog.label(ref, "expense");
  };
}
