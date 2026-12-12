"use client";

import { ArrowRightIcon, ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useStockFormat } from "@/components/stock/use-stock-format";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { IsoDate } from "@/lib/dates";
import type { Product } from "@/lib/products/product";
import { dashboardRoutes } from "@/lib/roles";
import { batchProfitCents, isExpiredBatch, sellsFirstBatchId } from "@/lib/stock/product-batches";
import type { SaleBatch } from "@/lib/stock/sale-quote";
import { cn } from "@/lib/utils";

type BatchProduct = Pick<Product, "id" | "name" | "unit" | "looseUnit">;

/**
 * "2 batches" under the quantity in the Products table. It opens the list of loads
 * (`BatchPanelRow`) right under the product, so the owner sees what is left of each
 * delivery and what each one cost, without leaving the page.
 */
export function BatchToggle({
  product,
  count,
  open,
  panelId,
  onToggle,
}: {
  product: BatchProduct;
  count: number;
  open: boolean;
  panelId: string;
  onToggle: () => void;
}) {
  const t = useTranslations("products.batchList");
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={panelId}
      aria-label={t("toggleFor", { count, name: product.name })}
      className="flex min-h-9 w-fit items-center gap-1 rounded-lg text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {t("toggle", { count })}
      <ChevronDownIcon aria-hidden="true" className={cn("size-4 transition-transform", open && "rotate-180")} />
    </button>
  );
}

/**
 * One full-width row under a product: every load that still has stock, oldest first,
 * each with its own cost, selling price and profit. The oldest good load is marked
 * "Sells first", because that is the one the next sale takes from. The text stays in
 * view while a small phone scrolls the table sideways.
 */
export function BatchPanelRow({
  id,
  product,
  batches,
  today,
  columns,
}: {
  id: string;
  product: BatchProduct;
  /** This product's loads, oldest first. */
  batches: readonly SaleBatch[];
  today: IsoDate;
  /** The table's column count, so the row spans it all. */
  columns: number;
}) {
  const t = useTranslations("products.batchList");
  const tProducts = useTranslations("products");
  const tUnits = useTranslations("units");
  const format = useStockFormat();
  const first = sellsFirstBatchId(batches, today);

  return (
    <tr id={id}>
      <td colSpan={columns} className="border-b bg-muted/40 p-0">
        <div className="sticky left-0 w-[min(calc(100cqw_-_2px),56rem)] space-y-3 px-4 py-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">{t("title")}</h3>
            <p className="text-xs text-pretty text-muted-foreground">{t("hint", { unit: tUnits(product.unit) })}</p>
          </div>

          <ul className="space-y-2">
            {batches.map((batch) => {
              const profit = batchProfitCents(batch);
              const expired = isExpiredBatch(batch, today);
              return (
                <li key={batch.id} className="rounded-xl border bg-card p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t("delivered", { date: format.date(batch.receivedOn) })}</span>
                    {batch.id === first && <Badge variant="secondary">{t("sellsFirst")}</Badge>}
                    {expired && <Badge variant="destructive">{t("expired")}</Badge>}
                    {!expired && batch.expiryDate && <Badge variant="outline">{t("expires", { date: format.date(batch.expiryDate) })}</Badge>}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                    <Figure label={t("left")}>
                      {format.quantity({ qty: batch.qtyLeft, loose: batch.looseLeft, unit: product.unit, looseUnit: product.looseUnit })}
                    </Figure>
                    <Figure label={t("cost")}>{format.money(batch.costCents)}</Figure>
                    <Figure label={t("price")}>
                      {batch.priceCents > 0 ? format.money(batch.priceCents) : <span className="font-normal text-muted-foreground">{tProducts("noPrice")}</span>}
                    </Figure>
                    <Figure label={t("profit")} tone={profit === null ? undefined : profit < 0 ? "loss" : "profit"}>
                      {profit === null ? <span className="font-normal text-muted-foreground">—</span> : format.money(profit)}
                    </Figure>
                  </dl>
                </li>
              );
            })}
          </ul>

          <Link
            href={`${dashboardRoutes.stock}/${product.id}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {t("fullDetails")}
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </td>
    </tr>
  );
}

function Figure({ label, tone, children }: { label: string; tone?: "profit" | "loss"; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("money font-semibold", tone === "profit" && "text-profit", tone === "loss" && "text-loss")}>{children}</dd>
    </div>
  );
}
