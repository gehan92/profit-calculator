"use client";

import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { getCalculator } from "@/config/calculators";
import { absoluteUrl } from "@/config/site";
import { parseAmount } from "@/lib/amount-input";
import { marginWithVat } from "@/lib/calc";
import { Money } from "@/lib/money";
import { MoneyInput, NumberField } from "./number-field";
import { ResultActions } from "./result-actions";
import { ResultCard, type ResultDetail } from "./result-card";
import { SegmentedControl } from "./segmented-control";
import { useCalcFormat } from "./use-calc-format";
import { useRememberedState } from "./use-remembered-state";

// ------------------------------------------------------------------ state

const formSchema = z.object({
  cost: z.string(),
  price: z.string(),
  vat: z.string(),
  /** "included": the price already has the VAT in it. "added": VAT is added on top. */
  vatMode: z.enum(["included", "added"]),
});

type VatForm = z.infer<typeof formSchema>;

/**
 * Sri Lanka's VAT rate, as the starting value only: the person types their own.
 * (The document wants the Admin to set a default per country; see Admin → Settings.)
 */
export const DEFAULT_VAT_PCT = 18;

const INITIAL_FORM: VatForm = { cost: "", price: "", vat: String(DEFAULT_VAT_PCT), vatMode: "included" };

const STORAGE_KEY = "calc:margin-vat:v1";

// -------------------------------------------------------------- component

/**
 * Margin + VAT (D1.1). The cost is without VAT. Net price = Price ÷ (1 + VAT ÷ 100),
 * VAT = Price − Net, margin on the net price: VAT is never counted as profit.
 */
export function MarginVatCalculator() {
  const t = useTranslations("calc.marginVat");
  const tUi = useTranslations("calcUi");
  const locale = useLocale();
  const format = useCalcFormat();
  const [form, setForm, resetForm] = useRememberedState(STORAGE_KEY, formSchema, INITIAL_FORM);

  // ---- maths (all in cents)
  const cost = Money.parse(form.cost);
  const price = Money.parse(form.price);
  const vat = parseAmount(form.vat);
  const included = form.vatMode === "included";
  const result = cost && price && vat !== null ? marginWithVat(cost.cents, price.cents, vat, included) : null;
  const isLoss = result !== null && result.profitCents < 0;

  // ---- text
  const notAvailable = "—";
  const amountText = result ? format.money(Math.abs(result.profitCents)) : null;
  const marginText = result?.marginPct != null ? format.percent(result.marginPct) : notAvailable;
  const markupText = result?.markupPct != null ? format.percent(result.markupPct) : notAvailable;

  const details: ResultDetail[] = [];
  if (result) {
    details.push(
      { label: t("netPrice"), value: format.money(result.netCents) },
      { label: t("vatAmount"), value: format.money(result.vatCents) },
      { label: t("grossPrice"), value: format.money(result.grossCents) },
      { label: t("marginPct"), value: marginText },
      { label: t("markupPct"), value: markupText },
    );
  }

  const shareText =
    result && cost && vat !== null && amountText
      ? t(isLoss ? "shareLoss" : "shareProfit", {
          cost: format.money(cost.cents),
          price: format.money(result.grossCents),
          vat: format.percent(vat),
          amount: amountText,
          margin: marginText,
          link: absoluteUrl(locale, getCalculator("marginVat").href),
        })
      : null;

  const modeOptions = [
    { value: "included", label: t("modeIncluded") },
    { value: "added", label: t("modeAdded") },
  ] as const;

  function update(field: "cost" | "price" | "vat") {
    return (value: string) => setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
      <section
        aria-labelledby="vat-inputs-title"
        className="space-y-6 rounded-2xl border bg-background p-5 sm:p-6"
      >
        <h2 id="vat-inputs-title" className="sr-only">
          {tUi("inputsTitle")}
        </h2>

        <MoneyInput
          id="cost"
          label={t("cost")}
          value={form.cost}
          onValueChange={update("cost")}
          hint={t("costHint")}
        />
        <MoneyInput id="price" label={t("price")} value={form.price} onValueChange={update("price")} />

        <SegmentedControl
          name="vat-mode"
          legend={t("vatMode")}
          options={modeOptions}
          value={form.vatMode}
          onValueChange={(vatMode) => setForm((current) => ({ ...current, vatMode }))}
          hint={included ? t("modeIncludedHelp") : t("modeAddedHelp")}
        />

        <NumberField
          id="vat"
          label={t("vat")}
          value={form.vat}
          onValueChange={update("vat")}
          suffix="%"
          groupThousands={false}
          maxDecimals={2}
          maxWholeDigits={3}
          hint={t("vatHint")}
        />
      </section>

      <div className="lg:sticky lg:top-24">
        <ResultCard
          tone={isLoss ? "loss" : "profit"}
          label={isLoss ? t("lossPerItem") : t("profitPerItem")}
          amount={amountText}
          emptyText={t("empty")}
          details={details}
          tip={result ? t("vatNotProfit") : undefined}
        >
          <ResultActions calculator="marginVat" shareText={shareText} onReset={resetForm} />
        </ResultCard>
      </div>
    </div>
  );
}
