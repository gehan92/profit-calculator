"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { SegmentedControl } from "@/components/calculators/segmented-control";
import { Label } from "@/components/ui/label";
import {
  COMPANY_NAME_MAX,
  PRODUCT_NAME_MAX,
  PRODUCT_UNITS,
  suggestCompanies,
  type ProductKind,
  type ProductUnit,
} from "@/lib/products/product";
import { parseQuantity } from "@/lib/products/quantity";
import { LOOSE_UNITS, type LooseUnit } from "@/lib/stock/stock";
import { cn } from "@/lib/utils";

/** A product being typed inside Stock in. Its prices are the form's own price boxes. */
export interface NewProductDraft {
  name: string;
  kind: ProductKind;
  company: string;
  unit: ProductUnit;
  /** Sold loose too: a bag opened and sold by the kg. */
  loose: boolean;
  packSize: string;
  looseUnit: LooseUnit;
}

export const EMPTY_DRAFT: NewProductDraft = { name: "", kind: "company", company: "", unit: "bag", loose: false, packSize: "", looseUnit: "kg" };

/** The pack size of a draft, or `null` when it is not sold loose or not typed yet. */
export function draftPackSize(draft: NewProductDraft): number | null {
  return draft.loose ? parseQuantity(draft.packSize) : null;
}

const FIELD_CLASS = cn(
  "h-12 w-full min-w-0 rounded-xl border border-input bg-card px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
  "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
);

interface NewProductFieldsProps {
  draft: NewProductDraft;
  onChange: (draft: NewProductDraft) => void;
  companyNames: readonly string[];
  /** The shop opens packs and sells loose (Stock settings). */
  openPacks: boolean;
  error?: string;
}

/** "+ New product" without leaving Stock in (spec: add things where you need them). */
export function NewProductFields({ draft, onChange, companyNames, openPacks, error }: NewProductFieldsProps) {
  const t = useTranslations("stock.form");
  const tProducts = useTranslations("products");
  const tUnits = useTranslations("units");
  const ids = { name: useId(), company: useId(), unit: useId(), size: useId(), looseUnit: useId() };
  const set = (changes: Partial<NewProductDraft>) => onChange({ ...draft, ...changes });
  const suggestions = draft.kind === "company" ? suggestCompanies(companyNames, draft.company) : [];

  return (
    <div className="space-y-4 rounded-2xl bg-primary-soft/60 p-4">
      <div className="space-y-2">
        <Label htmlFor={ids.name} className="text-base font-medium">{t("productName")}</Label>
        <input
          id={ids.name}
          type="text"
          value={draft.name}
          maxLength={PRODUCT_NAME_MAX}
          autoComplete="off"
          onChange={(event) => set({ name: event.target.value })}
          aria-invalid={error ? true : undefined}
          className={FIELD_CLASS}
        />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>

      <SegmentedControl
        name="new-product-kind"
        legend={tProducts("kindLegend")}
        options={[
          { value: "company", label: tProducts("kindCompany") },
          { value: "own", label: tProducts("kindOwn") },
        ]}
        value={draft.kind}
        onValueChange={(kind) => set({ kind })}
      />

      {draft.kind === "company" && (
        <div className="space-y-2">
          <Label htmlFor={ids.company} className="text-base font-medium">{tProducts("companyLabel")}</Label>
          <input
            id={ids.company}
            type="text"
            value={draft.company}
            maxLength={COMPANY_NAME_MAX}
            autoComplete="off"
            placeholder={tProducts("companyPlaceholder")}
            onChange={(event) => set({ company: event.target.value })}
            className={FIELD_CLASS}
          />
          {suggestions.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={tProducts("companyLabel")}>
              {suggestions.map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    onClick={() => set({ company: suggestion })}
                    className="min-h-11 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor={ids.unit} className="text-base font-medium">{t("unit")}</Label>
        <select id={ids.unit} value={draft.unit} onChange={(event) => set({ unit: event.target.value as ProductUnit })} className={FIELD_CLASS}>
          {PRODUCT_UNITS.filter((unit) => unit !== "service").map((unit) => (
            <option key={unit} value={unit}>{tUnits(unit)}</option>
          ))}
        </select>
      </div>

      {openPacks && (
        <>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" checked={draft.loose} onChange={(event) => set({ loose: event.target.checked })} className="mt-1 size-5 accent-[var(--color-primary)]" />
            <span>
              <span className="block font-medium">{tProducts("looseLabel")}</span>
              <span className="block text-sm text-pretty text-muted-foreground">{tProducts("looseHint", { unit: tUnits(draft.unit) })}</span>
            </span>
          </label>
          {draft.loose && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={ids.size} className="text-base font-medium">{tProducts("packSizeLabel", { unit: tUnits(draft.unit) })}</Label>
                <input
                  id={ids.size}
                  type="text"
                  inputMode="decimal"
                  value={draft.packSize}
                  autoComplete="off"
                  onChange={(event) => set({ packSize: event.target.value })}
                  className={cn(FIELD_CLASS, "money")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={ids.looseUnit} className="text-base font-medium">{tProducts("looseUnitLabel")}</Label>
                <select id={ids.looseUnit} value={draft.looseUnit} onChange={(event) => set({ looseUnit: event.target.value as LooseUnit })} className={FIELD_CLASS}>
                  {LOOSE_UNITS.map((unit) => (
                    <option key={unit} value={unit}>{tUnits(unit)}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
