"use client";

import { ShoppingBagIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useCalcFormat } from "@/components/calculators/use-calc-format";
import { useProducts } from "@/components/shop-catalog-context";
import { SectionCard } from "@/components/ui/section-card";
import { addDays, monthOf, type IsoDate } from "@/lib/dates";
import {
  lineProfit,
  summarizeSales,
  type SalesLine,
  type SoldEntry,
} from "@/lib/entries/sales-by-product";
import { formatQuantity } from "@/lib/products/quantity";
import type { SaleCost } from "@/lib/stock/load-sale-costs";
import { cn } from "@/lib/utils";

const PERIODS = ["today", "yesterday", "month"] as const;
type Period = (typeof PERIODS)[number];

interface SoldItemsCardProps {
  /** The entries the Home screen loaded (this month and yesterday, plus the ones waiting on the phone). */
  entries: readonly SoldEntry[];
  /** What each stock sale cost (empty for a shop that keeps no stock). */
  saleCosts: readonly SaleCost[];
  /** The phone's date. */
  today: IsoDate;
}

/** A row's grid: the name, then three money columns from `sm` up (two lines in one cell on a phone). */
const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem_7rem] sm:gap-x-4";

/**
 * Home → "What you sold": the sales of today, yesterday or this month, product by product,
 * with what the goods cost and the profit on them. A shop that keeps stock gets the exact cost
 * of the batches it sold from; any other shop gets the product's cost price times the quantity,
 * marked as an estimate. Owner only (it shows costs). The profit here is the profit on the goods:
 * rent, wages and other costs are not in it, and the card says so.
 */
export function SoldItemsCard({ entries, saleCosts, today }: SoldItemsCardProps) {
  const t = useTranslations("soldItems");
  const tUnits = useTranslations("units");
  const { money } = useCalcFormat();
  const products = useProducts();
  const [period, setPeriod] = useState<Period>("today");

  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const costsByEntry = useMemo(() => new Map(saleCosts.map((cost) => [cost.entryId, cost.costCents])), [saleCosts]);

  const summary = useMemo(() => {
    const keep = (entry: SoldEntry): boolean =>
      period === "today"
        ? entry.entryDate === today
        : period === "yesterday"
          ? entry.entryDate === addDays(today, -1)
          : monthOf(entry.entryDate) === monthOf(today);
    return summarizeSales(entries, { saleCosts: costsByEntry, products: productsById, keep });
  }, [entries, costsByEntry, productsById, period, today]);

  const { lines, totals } = summary;
  const labels: Record<Period, string> = { today: t("today"), yesterday: t("yesterday"), month: t("month") };

  // A shop that has sold nothing yet has the "Add your first sale" prompt; an empty box would only add noise.
  if (!entries.some((entry) => entry.type === "income")) return null;

  function quantityText(line: SalesLine): string | null {
    const product = line.productId ? productsById.get(line.productId) : undefined;
    if (!product) return null;
    const parts: string[] = [];
    if (line.quantity > 0) parts.push(`${formatQuantity(line.quantity)} ${tUnits(product.unit)}`);
    if (line.looseQuantity > 0 && product.looseUnit) parts.push(`${formatQuantity(line.looseQuantity)} ${tUnits(product.looseUnit)}`);
    return parts.length > 0 ? parts.join(" + ") : null;
  }

  function profitText(line: SalesLine): { text: string; loss: boolean } | null {
    if (line.count === line.unknownCount) return null;
    const profit = lineProfit(line);
    return { text: `${profit < 0 ? "−" : "+"}${money(Math.abs(profit))}`, loss: profit < 0 };
  }

  return (
    <SectionCard
      title={t("title")}
      icon={ShoppingBagIcon}
      tone="profit"
      flush
      action={
        <fieldset>
          <legend className="sr-only">{t("period")}</legend>
          <div className="flex gap-1 rounded-xl bg-muted p-1">
            {PERIODS.map((value) => (
              <label
                key={value}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-3 text-sm leading-tight font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                  "has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                )}
              >
                <input
                  type="radio"
                  name="sold-items-period"
                  value={value}
                  checked={period === value}
                  onChange={() => setPeriod(value)}
                  className="sr-only"
                />
                {labels[value]}
              </label>
            ))}
          </div>
        </fieldset>
      }
    >
      {lines.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground sm:px-6 sm:pb-6">{t("empty")}</p>
      ) : (
        <div aria-live="polite">
          <div className={cn(ROW_GRID, "hidden border-y bg-muted/60 px-5 py-2 text-xs font-medium text-muted-foreground sm:grid sm:px-6")} aria-hidden="true">
            <span>{t("product")}</span>
            <span className="text-right">{t("sales")}</span>
            <span className="text-right">{t("cost")}</span>
            <span className="text-right">{t("profit")}</span>
          </div>

          <ul className="divide-y border-t sm:border-t-0">
            {lines.map((line) => {
              const product = line.productId ? productsById.get(line.productId) : undefined;
              const name = line.productId ? (product?.name ?? t("removedProduct")) : t("noProduct");
              const quantity = quantityText(line);
              const profit = profitText(line);

              return (
                <li key={line.productId ?? "none"} className={cn(ROW_GRID, "px-5 py-3 sm:px-6")}>
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{name}</p>
                    <p className="text-sm text-muted-foreground">
                      {quantity ? `${quantity} · ` : ""}
                      {t("salesCount", { count: line.count })}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="money font-semibold">{money(line.salesCents)}</p>
                    {/* A phone has no room for three columns: profit goes under the sales. */}
                    <p className={cn("money text-sm font-semibold sm:hidden", profit?.loss ? "text-loss" : "text-profit", !profit && "text-muted-foreground")}>
                      {profit ? t("profitShort", { amount: profit.text }) : t("noCost")}
                    </p>
                  </div>
                  <p className="money hidden text-right sm:block">{line.knownSalesCents > 0 || line.costCents > 0 ? money(line.costCents) : "—"}</p>
                  <p className={cn("money hidden text-right font-semibold sm:block", profit?.loss ? "text-loss" : "text-profit", !profit && "text-muted-foreground")}>
                    {profit ? profit.text : "—"}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="space-y-3 border-t bg-muted/40 px-5 py-4 sm:px-6">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:max-w-sm">
              <dt className="text-muted-foreground">{t("totalSales")}</dt>
              <dd className="money text-right font-semibold">{money(totals.salesCents)}</dd>
              <dt className="text-muted-foreground">{t("totalProfit")}</dt>
              <dd
                className={cn(
                  "money text-right text-lg font-bold",
                  totals.knownSalesCents === 0 ? "text-muted-foreground" : lineProfit(totals) < 0 ? "text-loss" : "text-profit",
                )}
              >
                {totals.knownSalesCents === 0
                  ? "—"
                  : `${lineProfit(totals) < 0 ? "−" : "+"}${money(Math.abs(lineProfit(totals)))}`}
              </dd>
            </dl>

            <ul className="space-y-1 text-sm text-pretty text-muted-foreground">
              <li>{t("noteGoodsOnly")}</li>
              {totals.estimated && <li>{t("noteEstimated")}</li>}
              {totals.unknownCount > 0 && <li>{t("noteMissing", { count: totals.unknownCount })}</li>}
            </ul>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
