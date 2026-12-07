"use client";

import {
  AlertTriangleIcon,
  BookOpenIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  HistoryIcon,
  HourglassIcon,
  PackageIcon,
  PackagePlusIcon,
  PackageXIcon,
  SearchIcon,
  ShoppingCartIcon,
  TruckIcon,
  WarehouseIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChipGroup } from "@/components/my-business/chip-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { StatCard } from "@/components/ui/stat-card";
import type { Tone } from "@/components/ui/tone";
import { Link } from "@/i18n/navigation";
import { addDays, type IsoDate } from "@/lib/dates";
import type { Product } from "@/lib/products/product";
import { dashboardRoutes } from "@/lib/roles";
import { EXPIRY_SOON_DAYS, type StockLevel, type StockValue } from "@/lib/stock/stock";
import { cn } from "@/lib/utils";
import { useStockFormat } from "./use-stock-format";

type Filter = "all" | "low" | "expiring" | "out";

interface StockListProps {
  levels: readonly StockLevel[];
  /** What the stock is worth, per product. Empty for Staff, who never see costs. */
  values: readonly StockValue[];
  today: IsoDate;
  /** Owner and Viewer open a product to see its batches and history. */
  canOpenProduct: boolean;
  canAddStock: boolean;
  canSeeSuppliers: boolean;
  /** Only the Owner counts stock. */
  canCount: boolean;
  /** Products with no stock record yet: listed with "Add stock" (empty for someone who may not add). */
  uncounted: readonly Product[];
  /** The shop is not on Pro: nothing can be saved. */
  needsPro: boolean;
}

function isOut(level: StockLevel): boolean {
  return level.qty <= 0 && level.loose <= 0;
}

function isExpiring(level: StockLevel, today: IsoDate): boolean {
  return level.nextExpiry !== null && !isOut(level) && level.nextExpiry <= addDays(today, EXPIRY_SOON_DAYS);
}

/**
 * Stock (spec D11): every product that is counted, with what is on the shelf, a
 * warning when it is low, expiring or out, and (for Owner and Viewer) what it is
 * worth at cost. Staff see quantities and prices only. Products that are not
 * counted yet follow, so nothing added on the Products screen seems to be missing.
 */
export function StockList({ levels, values, today, canOpenProduct, canAddStock, canSeeSuppliers, canCount, uncounted, needsPro }: StockListProps) {
  const t = useTranslations("stock");
  const format = useStockFormat();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const valueOf = new Map(values.map((value) => [value.productId, value]));
  const total = values.reduce((sum, value) => sum + value.valueCents, 0);
  const counts: Record<Filter, number> = {
    all: levels.length,
    low: levels.filter((level) => level.low).length,
    expiring: levels.filter((level) => isExpiring(level, today)).length,
    out: levels.filter(isOut).length,
  };
  const needle = search.trim().toLowerCase();
  const shown = levels.filter((level) => {
    if (needle && !level.name.toLowerCase().includes(needle)) return false;
    if (filter === "low") return level.low;
    if (filter === "expiring") return isExpiring(level, today);
    if (filter === "out") return isOut(level);
    return true;
  });
  // The filters (low, expiring, out) are about counted stock: the rest shows under "All" only.
  const notCounted = filter === "all" ? uncounted.filter((product) => !needle || product.name.toLowerCase().includes(needle)) : [];

  return (
    <div className="space-y-5">
      {needsPro && (
        <p role="status" className="rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm text-pretty">
          {t("needsPro")}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {canAddStock && (
          <Button asChild>
            <Link href={dashboardRoutes.stockIn}>
              <PackagePlusIcon data-icon="inline-start" aria-hidden="true" />
              {t("stockIn")}
            </Link>
          </Button>
        )}
        {canCount && (
          <Button asChild variant="outline">
            <Link href={dashboardRoutes.stockCount}>
              <ClipboardCheckIcon data-icon="inline-start" aria-hidden="true" />
              {t("countScreen.open")}
            </Link>
          </Button>
        )}
        {canSeeSuppliers && (
          <Button asChild variant="outline">
            <Link href={dashboardRoutes.stockToBuy}>
              <ShoppingCartIcon data-icon="inline-start" aria-hidden="true" />
              {t("toBuy.open")}
            </Link>
          </Button>
        )}
        {canSeeSuppliers && (
          <Button asChild variant="outline">
            <Link href={dashboardRoutes.stockHistory}>
              <HistoryIcon data-icon="inline-start" aria-hidden="true" />
              {t("historyScreen.open")}
            </Link>
          </Button>
        )}
        {canSeeSuppliers && (
          <Button asChild variant="outline">
            <Link href={dashboardRoutes.suppliers}>
              <TruckIcon data-icon="inline-start" aria-hidden="true" />
              {t("suppliers.title")}
            </Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href={dashboardRoutes.stockHelp}>
            <BookOpenIcon data-icon="inline-start" aria-hidden="true" />
            {t("help.open")}
          </Link>
        </Button>
      </div>

      {levels.length > 0 && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {values.length > 0 && (
            <StatCard
              highlight
              className="col-span-2 lg:col-span-1"
              label={t("totalValue")}
              value={format.money(total)}
              icon={WarehouseIcon}
            />
          )}
          <StatCard label={t("filter.low")} value={String(counts.low)} icon={AlertTriangleIcon} tone="warning" />
          <StatCard label={t("filter.expiring")} value={String(counts.expiring)} icon={HourglassIcon} tone="info" />
          <StatCard label={t("filter.out")} value={String(counts.out)} icon={PackageXIcon} tone="loss" />
        </div>
      )}

      {levels.length === 0 && uncounted.length === 0 ? (
        <EmptyState
          icon={PackageIcon}
          title={t("emptyTitle")}
          description={canAddStock ? t("emptyBody") : t("emptyBodyNoAdd")}
          action={
            canAddStock ? (
              <Button asChild>
                <Link href={dashboardRoutes.stockIn}>
                  <PackagePlusIcon data-icon="inline-start" aria-hidden="true" />
                  {t("stockIn")}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : levels.length === 0 ? null : (
        <>
          <label className="relative block">
            <span className="sr-only">{t("searchLabel")}</span>
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="h-12 w-full rounded-xl border border-input bg-card pr-4 pl-11 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </label>

          <ChipGroup
            name="stock-filter"
            legend={t("filterLegend")}
            options={(["all", "low", "expiring", "out"] as const).map((value) => ({
              value,
              label: `${t(`filter.${value}`)} (${counts[value]})`,
            }))}
            value={filter}
            onValueChange={setFilter}
          />

          {shown.length === 0 ? (
            notCounted.length > 0 ? null : <p className="rounded-xl bg-muted/60 p-4 text-center text-muted-foreground">{t("nothingFound")}</p>
          ) : (
            <ul className="grid-fit gap-4">
              {shown.map((level) => {
                const value = valueOf.get(level.productId);
                const expired = level.nextExpiry !== null && !isOut(level) && level.nextExpiry < today;
                const tone: Tone = isOut(level) || expired ? "loss" : level.low ? "warning" : isExpiring(level, today) ? "info" : "brand";
                const body = (
                  <>
                    <IconBox icon={PackageIcon} tone={tone} />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block font-semibold break-words">{level.name}</span>
                      <span className="money block text-xl font-bold">{format.quantity(level)}</span>
                      <span className="flex flex-wrap gap-1.5">
                        {isOut(level) && <Badge variant="destructive">{t("badge.out")}</Badge>}
                        {!isOut(level) && level.low && <Badge variant="destructive">{t("badge.low")}</Badge>}
                        {level.nextExpiry !== null && !isOut(level) && level.nextExpiry < today && <Badge variant="destructive">{t("badge.expired")}</Badge>}
                        {isExpiring(level, today) && level.nextExpiry !== null && level.nextExpiry >= today && (
                          <Badge variant="secondary" className="h-auto min-h-6 max-w-full whitespace-normal">{t("badge.expiresOn", { date: format.date(level.nextExpiry) })}</Badge>
                        )}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {t("sellsFor", { price: format.money(level.priceCents), unit: format.amount(level.unit, 1) })}
                        {value ? ` · ${t("worth", { value: format.money(value.valueCents) })}` : ""}
                      </span>
                    </span>
                    {canOpenProduct && <ChevronRightIcon aria-hidden="true" className="mt-2.5 size-5 shrink-0 text-muted-foreground" />}
                  </>
                );
                const rowClass = "flex h-full items-start gap-3 rounded-2xl border bg-card p-5";
                return (
                  <li key={level.productId} className="min-w-0">
                    {canOpenProduct ? (
                      <Link
                        href={`${dashboardRoutes.stock}/${level.productId}`}
                        className={cn(rowClass, "transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none")}
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className={rowClass}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {notCounted.length > 0 && (
        <section aria-labelledby="stock-not-counted" className="space-y-3">
          <div className="space-y-1">
            <h2 id="stock-not-counted" className="text-base font-semibold">
              {levels.length === 0 ? t("notCounted.startTitle") : t("notCounted.title")}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">{t("notCounted.body")}</p>
          </div>
          <ul className="grid-fit gap-4">
            {notCounted.map((product) => (
              <li key={product.id} className="flex h-full min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-dashed bg-card p-5">
                <IconBox icon={PackageIcon} tone="neutral" />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block font-semibold break-words">{product.name}</span>
                  <span className="money block text-xl font-bold text-muted-foreground">{format.amount(product.unit, 0)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {t("sellsFor", { price: format.money(product.priceCents), unit: format.amount(product.unit, 1) })}
                  </span>
                </span>
                <Button asChild variant="outline">
                  <Link href={`${dashboardRoutes.stockIn}?product=${product.id}`} aria-label={t("notCounted.addFor", { name: product.name })}>
                    <PackagePlusIcon data-icon="inline-start" aria-hidden="true" />
                    {t("notCounted.add")}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
