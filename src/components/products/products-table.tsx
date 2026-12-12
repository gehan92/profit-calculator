"use client";

import { PackagePlusIcon, PencilIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Fragment, useId, useMemo, useState, type ReactNode } from "react";
import { useCalcFormat } from "@/components/calculators/use-calc-format";
import { useStock } from "@/components/shop-catalog-context";
import { useStockFormat } from "@/components/stock/use-stock-format";
import { Link } from "@/i18n/navigation";
import { marginAlert } from "@/lib/calc";
import type { IsoDate } from "@/lib/dates";
import { marginHealth, productMargin, type MarginHealth, type Product } from "@/lib/products/product";
import { dashboardRoutes } from "@/lib/roles";
import { groupBatchesByProduct } from "@/lib/stock/product-batches";
import type { SaleBatch } from "@/lib/stock/sale-quote";
import { cn } from "@/lib/utils";
import { BatchPanelRow, BatchToggle } from "./product-batches";

interface ProductsTableProps {
  /** Rows in groups: one per company, or a single group without a name. */
  groups: ReadonlyMap<string, readonly Product[]>;
  /** A heading row above each group (the "From a company" tab). */
  showGroups: boolean;
  /**
   * The shop's low-margin limit in % while the low-margin alert (D1.1) is on: rows show
   * "Low 4.0%" or "Loss −25.0%". `null` = the alert is off and the margin shows plainly.
   */
  lowMarginLimit: number | null;
  /** The shop's day, to tell which load sells first and which has expired. */
  today: IsoDate;
  onEdit: (product: Product) => void;
}

/** Below this many loads the row already says everything: no "batches" link. */
const BATCHES_FROM = 2;

// The header stays at the top and the product name at the left while the rest scrolls.
const HEAD_CELL = "sticky top-0 z-20 border-b bg-muted px-3 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-muted-foreground uppercase";
const CELL = "border-b px-3 py-3 align-top group-hover:bg-muted/60";
const NUM_CELL = cn(CELL, "money text-right whitespace-nowrap");
const NAME_CELL = "sticky left-0 z-10 w-40 min-w-40 border-r border-b bg-card px-4 py-3 text-left align-top font-normal group-hover:bg-muted @3xl:w-52 @3xl:min-w-52";
const SECOND_LINE = "block text-xs font-normal text-muted-foreground";

/**
 * The products as one table (Part D8): unit, cost, selling price, profit and
 * margin, with the loose unit (kg) under the pack (bag), and, in a shop that
 * counts stock, what is on the shelf with "Add stock". When a product has more
 * than one load on the shelf (a new delivery at a new price), "2 batches" opens
 * what is left of each one, with its own cost and price. It scrolls both ways, so
 * a long list and a small phone both work.
 */
export function ProductsTable({ groups, showGroups, lowMarginLimit, today, onEdit }: ProductsTableProps) {
  const t = useTranslations("products");
  const stock = useStock();
  const columns = stock.on ? 8 : 7;
  const batchesByProduct = useMemo(() => groupBatchesByProduct(stock.batches), [stock.batches]);
  return (
    <div className="@container space-y-2">
      <p className="text-xs text-muted-foreground @4xl:hidden">{t("table.swipe")}</p>
      {/* Focusable, so the table can also be scrolled with the keyboard. */}
      <div
        role="region"
        aria-label={t("table.caption")}
        tabIndex={0}
        className="max-h-[70dvh] overflow-auto overscroll-x-contain rounded-2xl border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">{t("table.caption")}</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(HEAD_CELL, "left-0 z-30 border-r text-left")}>{t("table.product")}</th>
              <th scope="col" className={cn(HEAD_CELL, "text-left")}>{t("table.unit")}</th>
              <th scope="col" className={cn(HEAD_CELL, "text-right")}>{t("table.cost")}</th>
              <th scope="col" className={cn(HEAD_CELL, "text-right")}>{t("table.price")}</th>
              <th scope="col" className={cn(HEAD_CELL, "text-right")}>{t("table.profit")}</th>
              <th scope="col" className={cn(HEAD_CELL, "text-right")}>{t("table.margin")}</th>
              {stock.on && <th scope="col" className={cn(HEAD_CELL, "text-left")}>{t("table.stock")}</th>}
              <th scope="col" className={cn(HEAD_CELL, "text-right")}>
                <span className="sr-only">{t("table.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...groups.entries()].map(([company, items]) => (
              <Fragment key={company || "none"}>
                {showGroups && (
                  <tr>
                    <th scope="colgroup" colSpan={columns} className="border-b bg-primary-soft py-2 text-left text-sm font-semibold text-primary">
                      <span className="sticky left-0 px-4">{company || t("companyNone")}</span>
                    </th>
                  </tr>
                )}
                {items.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    batches={batchesByProduct.get(product.id) ?? NO_BATCHES}
                    columns={columns}
                    today={today}
                    lowMarginLimit={lowMarginLimit}
                    onEdit={() => onEdit(product)}
                  />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const HEALTH_CLASS: Record<MarginHealth, string> = {
  good: "bg-profit-soft text-profit",
  thin: "bg-warning-soft text-warning-foreground",
  loss: "bg-loss-soft text-loss",
  unknown: "bg-muted text-muted-foreground",
};

const NO_BATCHES: readonly SaleBatch[] = [];

function ProductRow({
  product,
  batches,
  columns,
  today,
  lowMarginLimit,
  onEdit,
}: {
  product: Product;
  /** This product's loads that still have stock, oldest first (the Owner only). */
  batches: readonly SaleBatch[];
  columns: number;
  today: IsoDate;
  lowMarginLimit: number | null;
  onEdit: () => void;
}) {
  const t = useTranslations("products");
  const tUnits = useTranslations("units");
  const { money } = useCalcFormat();
  const stock = useStock();
  const stockFormat = useStockFormat();
  const [batchesOpen, setBatchesOpen] = useState(false);
  const panelId = useId();

  const hasPrice = product.priceCents > 0;
  const profitCents = product.priceCents - product.costCents;
  // A pack sold loose too: what one kg costs, sells for and earns.
  const loose =
    product.packSize && product.looseUnit
      ? {
          unit: tUnits(product.looseUnit),
          size: stockFormat.amount(product.looseUnit, product.packSize),
          costCents: Math.round(product.costCents / product.packSize),
          priceCents: product.loosePriceCents,
        }
      : null;

  const countable = !product.archived && product.unit !== "service";
  const level = stock.levels.find((candidate) => candidate.productId === product.id);
  const hasBatchList = countable && batches.length >= BATCHES_FROM;

  return (
    <Fragment>
      <tr className="group">
        <th scope="row" className={NAME_CELL}>
          <button
            type="button"
            onClick={onEdit}
            className="min-h-6 text-left font-semibold wrap-anywhere text-foreground underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {product.name}
          </button>
          {product.archived && (
            <span className="ml-2 inline-block rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{t("putAwayBadge")}</span>
          )}
          {product.barcode && <span className={cn(SECOND_LINE, "money")}>{t("table.barcode", { code: product.barcode })}</span>}
          {product.notes && <span className={cn(SECOND_LINE, "line-clamp-2 wrap-anywhere")}>{product.notes}</span>}
        </th>

        <td className={cn(CELL, "whitespace-nowrap")}>
          {tUnits(product.unit)}
          {loose && <span className={SECOND_LINE}>{`${stockFormat.amount(product.unit, 1)} = ${loose.size}`}</span>}
        </td>

        <td className={NUM_CELL}>
          {money(product.costCents)}
          {loose && <span className={SECOND_LINE}>{`${money(loose.costCents)} / ${loose.unit}`}</span>}
        </td>

        <td className={cn(NUM_CELL, "font-semibold")}>
          {hasPrice ? money(product.priceCents) : <Dash />}
          {loose?.priceCents != null && <span className={SECOND_LINE}>{`${money(loose.priceCents)} / ${loose.unit}`}</span>}
        </td>

        <td className={cn(NUM_CELL, "font-semibold", hasPrice && (profitCents < 0 ? "text-loss" : "text-profit"))}>
          {hasPrice ? money(profitCents) : <Dash />}
          {loose?.priceCents != null && <span className={SECOND_LINE}>{`${money(loose.priceCents - loose.costCents)} / ${loose.unit}`}</span>}
        </td>

        <td className={NUM_CELL}>
          <MarginBadge product={product} lowMarginLimit={lowMarginLimit} />
        </td>

        {stock.on && (
          <td className={cn(CELL, "money whitespace-nowrap")}>
            {!countable ? (
              <Dash />
            ) : level ? (
              <span className={cn("font-semibold", level.low && "text-loss")}>{stockFormat.quantity(level)}</span>
            ) : (
              <span className="text-muted-foreground">{t("noStock")}</span>
            )}
            {countable && product.lowStockLevel != null && (
              <span className={SECOND_LINE}>{t("table.warnAt", { quantity: stockFormat.amount(product.unit, product.lowStockLevel) })}</span>
            )}
            {hasBatchList && (
              <BatchToggle product={product} count={batches.length} open={batchesOpen} panelId={panelId} onToggle={() => setBatchesOpen((open) => !open)} />
            )}
            {countable && (
              <Link
                href={`${dashboardRoutes.stockIn}?product=${product.id}`}
                aria-label={t("addStockFor", { name: product.name })}
                className="flex min-h-11 w-fit items-center gap-1.5 rounded-lg font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <PackagePlusIcon aria-hidden="true" className="size-4" />
                {t("addStock")}
              </Link>
            )}
          </td>
        )}

        <td className={cn(CELL, "py-1.5 text-right")}>
          <button
            type="button"
            onClick={onEdit}
            aria-label={t("table.editFor", { name: product.name })}
            title={t("table.edit")}
            className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <PencilIcon aria-hidden="true" className="size-4" />
          </button>
        </td>
      </tr>
      {hasBatchList && batchesOpen && <BatchPanelRow id={panelId} product={product} batches={batches} today={today} columns={columns} />}
    </Fragment>
  );
}

function Dash(): ReactNode {
  return <span className="font-normal text-muted-foreground">—</span>;
}

/** The margin in colour: healthy, thin or a loss. */
function MarginBadge({ product, lowMarginLimit }: { product: Product; lowMarginLimit: number | null }) {
  const t = useTranslations("products");
  const format = useFormatter();
  const { percent } = useCalcFormat();

  let health = marginHealth(product);
  const { marginPct } = productMargin(product);
  let text = health === "unknown" ? t("noPrice") : health === "loss" ? t("loss") : percent(marginPct ?? 0);

  // The low-margin alert (D1.1) uses the shop's own limit instead of the fixed 10%.
  if (lowMarginLimit !== null && health !== "unknown") {
    const alert = marginAlert(product.costCents, product.priceCents, lowMarginLimit);
    if (alert) {
      const pct = format.number(alert.marginPct / 100, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
      health = alert.level === "loss" ? "loss" : "thin";
      text = t(alert.level === "loss" ? "lossBadge" : "lowBadge", { percent: pct });
    } else {
      health = "good";
      text = percent(marginPct ?? 0);
    }
  }

  return <span className={cn("money inline-block rounded-full px-2.5 py-1 text-xs font-semibold", HEALTH_CLASS[health])}>{text}</span>;
}
