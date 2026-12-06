"use client";

import { BookOpenIcon, ChevronRightIcon, HistoryIcon, ClipboardCheckIcon, PackagePlusIcon, SearchIcon, ShoppingCartIcon, TruckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ChipGroup } from "@/components/my-business/chip-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { addDays, type IsoDate } from "@/lib/dates";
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
 * worth at cost. Staff see quantities and prices only.
 */
export function StockList({ levels, values, today, canOpenProduct, canAddStock, canSeeSuppliers, canCount }: StockListProps) {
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {canAddStock && (
          <Button asChild className="h-12 px-5 text-base">
            <Link href={dashboardRoutes.stockIn}>
              <PackagePlusIcon data-icon="inline-start" aria-hidden="true" />
              {t("stockIn")}
            </Link>
          </Button>
        )}
        {canCount && (
          <Button asChild variant="outline" className="h-12 bg-background px-5 text-base">
            <Link href={dashboardRoutes.stockCount}>
              <ClipboardCheckIcon data-icon="inline-start" aria-hidden="true" />
              {t("countScreen.open")}
            </Link>
          </Button>
        )}
        {canSeeSuppliers && (
          <Button asChild variant="outline" className="h-12 bg-background px-5 text-base">
            <Link href={dashboardRoutes.stockToBuy}>
              <ShoppingCartIcon data-icon="inline-start" aria-hidden="true" />
              {t("toBuy.open")}
            </Link>
          </Button>
        )}
        {canSeeSuppliers && (
          <Button asChild variant="outline" className="h-12 bg-background px-5 text-base">
            <Link href={dashboardRoutes.stockHistory}>
              <HistoryIcon data-icon="inline-start" aria-hidden="true" />
              {t("historyScreen.open")}
            </Link>
          </Button>
        )}
        {canSeeSuppliers && (
          <Button asChild variant="outline" className="h-12 bg-background px-5 text-base">
            <Link href={dashboardRoutes.suppliers}>
              <TruckIcon data-icon="inline-start" aria-hidden="true" />
              {t("suppliers.title")}
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" className="h-12 bg-background px-5 text-base">
          <Link href={dashboardRoutes.stockHelp}>
            <BookOpenIcon data-icon="inline-start" aria-hidden="true" />
            {t("help.open")}
          </Link>
        </Button>
      </div>

      {values.length > 0 && (
        <p className="rounded-2xl bg-primary-soft px-4 py-3 text-primary">
          <span className="block text-sm font-medium">{t("totalValue")}</span>
          <span className="money block text-2xl font-semibold">{format.money(total)}</span>
        </p>
      )}

      {levels.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-dashed p-6 text-center">
          <p className="font-semibold">{t("emptyTitle")}</p>
          <p className="text-sm text-pretty text-muted-foreground">{canAddStock ? t("emptyBody") : t("emptyBodyNoAdd")}</p>
        </div>
      ) : (
        <>
          <label className="relative block">
            <span className="sr-only">{t("searchLabel")}</span>
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="h-12 w-full rounded-xl border border-input bg-background pr-4 pl-11 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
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
            <p className="rounded-xl bg-muted/60 p-4 text-center text-muted-foreground">{t("nothingFound")}</p>
          ) : (
            <ul className="space-y-3">
              {shown.map((level) => {
                const value = valueOf.get(level.productId);
                const body = (
                  <>
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block font-semibold break-words">{level.name}</span>
                      <span className="money block text-lg">{format.quantity(level)}</span>
                      <span className="flex flex-wrap gap-1.5">
                        {isOut(level) && <Badge variant="destructive">{t("badge.out")}</Badge>}
                        {!isOut(level) && level.low && <Badge variant="destructive">{t("badge.low")}</Badge>}
                        {level.nextExpiry !== null && !isOut(level) && level.nextExpiry < today && <Badge variant="destructive">{t("badge.expired")}</Badge>}
                        {isExpiring(level, today) && level.nextExpiry !== null && level.nextExpiry >= today && (
                          <Badge variant="secondary">{t("badge.expiresOn", { date: format.date(level.nextExpiry) })}</Badge>
                        )}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {t("sellsFor", { price: format.money(level.priceCents), unit: format.amount(level.unit, 1) })}
                        {value ? ` · ${t("worth", { value: format.money(value.valueCents) })}` : ""}
                      </span>
                    </span>
                    {canOpenProduct && <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />}
                  </>
                );
                const rowClass = "flex items-center gap-3 rounded-2xl border bg-background p-4";
                return (
                  <li key={level.productId}>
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
    </div>
  );
}
