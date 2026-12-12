"use client";

import { PackageIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { SegmentedControl } from "@/components/calculators/segmented-control";
import { useProducts } from "@/components/shop-catalog-context";
import { Button } from "@/components/ui/button";
import { EmptyState as EmptyPanel } from "@/components/ui/empty-state";
import type { IsoDate } from "@/lib/dates";
import {
  FREE_PRODUCT_LIMIT,
  groupByCompany,
  type Product,
  type ProductKind,
} from "@/lib/products/product";
import { ProductFormSheet } from "./product-form-sheet";
import { ProductsTable } from "./products-table";

interface ProductsViewProps {
  /** Company names used before (for the type-ahead). */
  companyNames: readonly string[];
  /** Pro has no limit on active products; Free stops at 20. */
  isPro: boolean;
  /**
   * The shop's low-margin limit in % while the low-margin alert (D1.1) is on: rows show
   * "Low 4.0%" or "Loss −25.0%". `null` = the alert is off and the margin shows plainly.
   */
  lowMarginLimit: number | null;
  /** The day, to tell which load of a product sells first and which has expired. */
  today: IsoDate;
}

/** Show the search box once the list is long enough to need it. */
const SEARCH_FROM = 8;

/**
 * The Products screen (Part D8, Owner): "Made by my shop" and "From a
 * company" tabs, a search box for long lists, the products in a table (see
 * `ProductsTable`), put-away products behind a switch, and the Free plan's
 * 20-product limit shown only when it matters (the upgrade message appears at
 * the limit, never before).
 */
export function ProductsView({ companyNames, isPro, lowMarginLimit, today }: ProductsViewProps) {
  const t = useTranslations("products");
  const products = useProducts();
  const [kind, setKind] = useState<ProductKind>("own");
  const [search, setSearch] = useState("");
  const [showPutAway, setShowPutAway] = useState(false);
  const [editing, setEditing] = useState<Product | "new" | null>(null);

  const activeCount = products.filter((product) => !product.archived).length;
  const limitReached = !isPro && activeCount >= FREE_PRODUCT_LIMIT;
  const putAwayCount = products.filter((product) => product.archived).length;

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return products.filter(
      (product) =>
        product.kind === kind &&
        (showPutAway || !product.archived) &&
        (needle === "" || `${product.name} ${product.companyName ?? ""}`.toLowerCase().includes(needle)),
    );
  }, [products, kind, search, showPutAway]);

  const ofKind = products.filter((product) => product.kind === kind && !product.archived).length;
  const grouped = kind === "company" ? groupByCompany(visible) : new Map([["", visible]]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {isPro ? t("countPro", { count: activeCount }) : t("count", { count: activeCount, limit: FREE_PRODUCT_LIMIT })}
        </p>
        <Button type="button" disabled={limitReached} onClick={() => setEditing("new")}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {t("add")}
        </Button>
      </div>

      {limitReached && (
        <div role="status" className="space-y-1 rounded-2xl border border-warning/40 bg-warning-soft p-4">
          <p className="font-semibold">{t("limitTitle")}</p>
          <p className="text-sm text-pretty">{t("limitBody")}</p>
        </div>
      )}

      <SegmentedControl
        name="product-tab"
        legend={t("title")}
        options={[
          { value: "own", label: t("tabOwn") },
          { value: "company", label: t("tabCompany") },
        ]}
        value={kind}
        onValueChange={setKind}
      />

      {products.length >= SEARCH_FROM && (
        <div className="relative">
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t("searchLabel")}
            placeholder={t("searchPlaceholder")}
            className="h-12 w-full rounded-xl border border-input bg-card pr-4 pl-12 text-base outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
          />
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          kind={kind}
          searching={search.trim() !== ""}
          search={search.trim()}
          hasAny={ofKind > 0}
          onAdd={limitReached ? undefined : () => setEditing("new")}
        />
      ) : (
        <ProductsTable groups={grouped} showGroups={kind === "company"} lowMarginLimit={lowMarginLimit} today={today} onEdit={setEditing} />
      )}

      {putAwayCount > 0 && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={showPutAway}
            onChange={(event) => setShowPutAway(event.target.checked)}
            className="size-5 accent-primary"
          />
          {t("showPutAway")} ({putAwayCount})
        </label>
      )}

      <ProductFormSheet product={editing} companyNames={companyNames} defaultKind={kind} onClose={() => setEditing(null)} />
    </div>
  );
}

function EmptyState({
  kind,
  searching,
  search,
  hasAny,
  onAdd,
}: {
  kind: ProductKind;
  searching: boolean;
  search: string;
  hasAny: boolean;
  onAdd?: () => void;
}) {
  const t = useTranslations("products");

  const searchingNoMatch = searching && hasAny;
  return (
    <EmptyPanel
      icon={PackageIcon}
      title={searchingNoMatch ? t("noMatch", { search }) : kind === "own" ? t("emptyOwnTitle") : t("emptyCompanyTitle")}
      description={searchingNoMatch ? undefined : kind === "own" ? t("emptyOwnBody") : t("emptyCompanyBody")}
      action={
        !searchingNoMatch && onAdd ? (
          <Button type="button" onClick={onAdd}>
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            {t("add")}
          </Button>
        ) : undefined
      }
    />
  );
}
