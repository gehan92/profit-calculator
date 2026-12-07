"use client";

import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { dashboardRoutes } from "@/lib/roles";
import {
  HISTORY_PAGE_SIZE,
  HISTORY_PERIODS,
  HISTORY_REASONS,
  HISTORY_SEARCH_MAX,
  hasHistoryFilters,
  historyQuery,
  type HistoryFilters,
} from "@/lib/stock/history-filters";
import { MOVEMENT_KINDS, type StockMovement, type Supplier } from "@/lib/stock/stock";
import type { StockProductInfo } from "@/lib/stock/stock-repository";
import { cn } from "@/lib/utils";
import { HistoryExportButton } from "./history-export-button";
import { useStockFormat } from "./use-stock-format";

const FIELD_CLASS = cn(
  "h-12 w-full rounded-xl border border-input bg-card px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

interface StockHistoryViewProps {
  filters: HistoryFilters;
  movements: readonly StockMovement[];
  /** How many lines match the filters, over all pages. */
  total: number;
  /** The products and suppliers the filters can choose from. */
  products: readonly StockProductInfo[];
  suppliers: readonly Supplier[];
  /** Names and units of the products on this page (also archived ones). */
  productInfo: readonly StockProductInfo[];
  /** The filters as they are in the page address: the Download button exports the same lines. */
  query: string;
  canOpenProduct: boolean;
}

/**
 * Stock history (spec D11 "History and filters"): every change to the shop's stock with
 * filters for product, type, reason, supplier and days, a search by product, bill or
 * supplier, and a download with the same filters. A plain form that reloads the page
 * with the filters in its address, so a filtered view can be shared with a Viewer.
 */
export function StockHistoryView({ filters, movements, total, products, suppliers, productInfo, query, canOpenProduct }: StockHistoryViewProps) {
  const t = useTranslations("stock");
  const tHistory = useTranslations("stock.historyScreen");
  const tKind = useTranslations("stock.kind");
  const tReason = useTranslations("stock.reason");
  const format = useStockFormat();

  const info = new Map(productInfo.map((product) => [product.id, product]));
  const supplierName = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]));
  const pages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));

  function movementText(movement: StockMovement): string {
    const base = movement.kind === "adjust" && movement.reason ? tReason(movement.reason) : tKind(movement.kind);
    return movement.correctsId !== null ? t("correctionOf", { what: base }) : base;
  }

  function change(movement: StockMovement): string {
    const product = info.get(movement.productId);
    const unit = product?.unit ?? "piece";
    const parts: string[] = [];
    if (movement.qty !== 0) parts.push(`${movement.qty > 0 ? "+" : "−"}${format.amount(unit, Math.abs(movement.qty))}`);
    if (movement.looseQty !== 0) {
      parts.push(`${movement.looseQty > 0 ? "+" : "−"}${product?.looseUnit ? format.amount(product.looseUnit, Math.abs(movement.looseQty)) : Math.abs(movement.looseQty)}`);
    }
    return parts.join(" ") || "0";
  }

  const pageLink = (page: number) => `${dashboardRoutes.stockHistory}${historyQuery(filters, { page }) ? `?${historyQuery(filters, { page })}` : ""}`;

  return (
    <div className="space-y-5">
      <form method="get" className="space-y-3 rounded-2xl border bg-card p-4" aria-label={tHistory("filters")}>
        <label className="relative block">
          <span className="sr-only">{tHistory("searchLabel")}</span>
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            name="q"
            defaultValue={filters.search}
            maxLength={HISTORY_SEARCH_MAX}
            placeholder={tHistory("searchPlaceholder")}
            className={cn(FIELD_CLASS, "pl-11")}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.6fr)]">
          <label className="block space-y-1">
            <span className="text-sm font-medium">{tHistory("product")}</span>
            <select name="product" defaultValue={filters.product ?? ""} className={FIELD_CLASS}>
              <option value="">{tHistory("allProducts")}</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{tHistory("kind")}</span>
            <select name="kind" defaultValue={filters.kind ?? ""} className={FIELD_CLASS}>
              <option value="">{tHistory("allKinds")}</option>
              {MOVEMENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {tKind(kind)}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{tHistory("reason")}</span>
            <select name="reason" defaultValue={filters.reason ?? ""} className={FIELD_CLASS}>
              <option value="">{tHistory("allReasons")}</option>
              {HISTORY_REASONS.map((reason) => (
                <option key={reason} value={reason}>
                  {tReason(reason)}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{tHistory("supplier")}</span>
            <select name="supplier" defaultValue={filters.supplier ?? ""} className={FIELD_CLASS}>
              <option value="">{tHistory("allSuppliers")}</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{tHistory("period")}</span>
            <select name="period" defaultValue={filters.period ?? ""} className={FIELD_CLASS}>
              <option value="">{tHistory("allDays")}</option>
              {HISTORY_PERIODS.map((period) => (
                <option key={period} value={period}>
                  {tHistory(`periods.${period}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-sm font-medium">{tHistory("from")}</span>
              <input type="date" name="from" defaultValue={filters.from ?? ""} className={FIELD_CLASS} />
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-medium">{tHistory("to")}</span>
              <input type="date" name="to" defaultValue={filters.to ?? ""} className={FIELD_CLASS} />
            </label>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{tHistory("customHint")}</p>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="px-6 text-base">
            {tHistory("apply")}
          </Button>
          {hasHistoryFilters(filters) && (
            <Button asChild variant="outline" className="bg-card px-5 text-base">
              <Link href={dashboardRoutes.stockHistory}>{tHistory("clear")}</Link>
            </Button>
          )}
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-medium" aria-live="polite">
          {tHistory("count", { count: total })}
        </p>
        <HistoryExportButton query={query} />
      </div>

      {movements.length === 0 ? (
        <p className="rounded-xl bg-muted/60 p-4 text-center text-muted-foreground">{hasHistoryFilters(filters) ? tHistory("nothingFound") : t("noHistory")}</p>
      ) : (
        <ul className="divide-y rounded-2xl border bg-card">
          {movements.map((movement) => {
            const product = info.get(movement.productId);
            return (
              <li key={movement.id} className="flex items-start gap-3 p-4">
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block font-medium break-words">
                    {canOpenProduct && product ? (
                      <Link href={`${dashboardRoutes.stock}/${product.id}`} className="underline-offset-4 hover:underline">
                        {product.name}
                      </Link>
                    ) : (
                      (product?.name ?? "")
                    )}
                    {product ? " · " : ""}
                    {movementText(movement)}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {format.date(movement.happenedOn)}
                    {movement.supplierId && supplierName.get(movement.supplierId) ? ` · ${supplierName.get(movement.supplierId)}` : ""}
                    {movement.billNo ? ` · ${t("billNo", { no: movement.billNo })}` : ""}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </span>
                </span>
                <span className="text-right">
                  <span className="money block font-semibold">{change(movement)}</span>
                  {movement.valueCents !== 0 && <span className="money block text-sm text-muted-foreground">{format.money(movement.valueCents)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label={tHistory("pages")} className="flex items-center justify-between gap-3">
          {filters.page > 1 ? (
            <Button asChild variant="outline" className="bg-card px-5">
              <Link href={pageLink(filters.page - 1)} rel="prev">
                <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" className="rtl:rotate-180" />
                {tHistory("newer")}
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">{tHistory("pageOf", { page: filters.page, pages })}</span>
          {filters.page < pages ? (
            <Button asChild variant="outline" className="bg-card px-5">
              <Link href={pageLink(filters.page + 1)} rel="next">
                {tHistory("older")}
                <ChevronRightIcon data-icon="inline-end" aria-hidden="true" className="rtl:rotate-180" />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
