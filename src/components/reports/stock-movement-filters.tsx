"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { slugOf } from "@/lib/reports/report-kinds";
import { reportQuery, type ReportRequest } from "@/lib/reports/report-params";
import type { StockFilters } from "@/lib/reports/stock-report-model";
import { HISTORY_REASONS } from "@/lib/stock/history-filters";
import { MOVEMENT_KINDS, type MovementKind } from "@/lib/stock/stock";
import type { StockMovementReason } from "@/lib/stock/stock-input";

const FIELD = "h-11 w-full rounded-xl border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

/** What the Stock movement report can be narrowed to: the product and supplier choices of the shop. */
export interface StockChoices {
  products: readonly { id: string; name: string }[];
  suppliers: readonly { id: string; name: string }[];
}

interface StockMovementFiltersProps {
  request: ReportRequest;
  choices: StockChoices;
}

/**
 * The filters of the Stock movement report (spec D11 "with the filters above"): what happened, the reason,
 * the product and the supplier. They go in the page address like the days do, so a filtered report can be
 * reopened, downloaded and shared.
 */
export function StockMovementFilters({ request, choices }: StockMovementFiltersProps) {
  const t = useTranslations("reports.period");
  const tStock = useTranslations("stock");
  const router = useRouter();
  const ids = { kind: useId(), reason: useId(), product: useId(), supplier: useId() };
  const [filters, setFilters] = useState<StockFilters>(request.filters);

  function show(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(`/dashboard/reports/${slugOf(request.kind)}?${reportQuery({ ...request, filters })}`);
  }

  return (
    <form onSubmit={show} aria-label={t("filters")} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <label htmlFor={ids.kind} className="block text-sm text-muted-foreground">{t("kind")}</label>
        <select id={ids.kind} className={FIELD} value={filters.kind ?? ""} onChange={(event) => setFilters({ ...filters, kind: (event.target.value || null) as MovementKind | null })}>
          <option value="">{t("allKinds")}</option>
          {MOVEMENT_KINDS.map((kind) => (
            <option key={kind} value={kind}>{tStock(`kind.${kind}`)}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.reason} className="block text-sm text-muted-foreground">{t("reason")}</label>
        <select id={ids.reason} className={FIELD} value={filters.reason ?? ""} onChange={(event) => setFilters({ ...filters, reason: (event.target.value || null) as StockMovementReason | null })}>
          <option value="">{t("allReasons")}</option>
          {HISTORY_REASONS.map((reason) => (
            <option key={reason} value={reason}>{tStock(`reason.${reason}`)}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.product} className="block text-sm text-muted-foreground">{t("product")}</label>
        <select id={ids.product} className={FIELD} value={filters.product ?? ""} onChange={(event) => setFilters({ ...filters, product: event.target.value || null })}>
          <option value="">{t("allProducts")}</option>
          {choices.products.map((product) => (
            <option key={product.id} value={product.id}>{product.name}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={ids.supplier} className="block text-sm text-muted-foreground">{t("supplier")}</label>
        <select id={ids.supplier} className={FIELD} value={filters.supplier ?? ""} onChange={(event) => setFilters({ ...filters, supplier: event.target.value || null })}>
          <option value="">{t("allSuppliers")}</option>
          {choices.suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
          ))}
        </select>
      </div>
      <Button type="submit" variant="outline" className="h-11 sm:col-span-2 sm:w-fit">
        {t("show")}
      </Button>
    </form>
  );
}
