"use client";

import { useTranslations } from "next-intl";
import type { StockActionError } from "@/actions/stock";

/** The words for a refused stock action, in the person's language. */
export function useStockError(): (error: StockActionError) => string {
  const t = useTranslations("stock.errors");
  return (error) => t(error);
}
