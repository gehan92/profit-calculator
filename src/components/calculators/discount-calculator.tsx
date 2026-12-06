"use client";

import { useLocale, useTranslations } from "next-intl";
import { z } from "zod";
import { getCalculator } from "@/config/calculators";
import { absoluteUrl } from "@/config/site";
import { parseAmount } from "@/lib/amount-input";
import { discountImpact } from "@/lib/calc";
import { Money } from "@/lib/money";
import { MoneyInput, NumberField } from "./number-field";
import { PercentChips } from "./percent-chips";
import { ResultActions } from "./result-actions";
import { ResultCard, type ResultDetail } from "./result-card";
import { useCalcFormat } from "./use-calc-format";
import { useRememberedState } from "./use-remembered-state";

// ------------------------------------------------------------------ state

const formSchema = z.object({
  cost: z.string(),
  price: z.string(),
  discount: z.string(),
  quantity: z.string(),
});

type DiscountForm = z.infer<typeof formSchema>;

const INITIAL_FORM: DiscountForm = { cost: "", price: "", discount: "", quantity: "" };

const STORAGE_KEY = "calc:discount:v1";

/** One-tap discounts under the field (Part E6). */
const QUICK_DISCOUNTS = [5, 10, 15, 20] as const;

/** Quantity is 1 when the field is empty or 0, like the margin calculator. */
function readQuantity(value: string): number {
  const quantity = parseAmount(value);
  return quantity && quantity > 0 ? quantity : 1;
}

// -------------------------------------------------------------- component

/**
 * Discount check (D1.1): "What if I give a discount?"
 * New price = Price × (1 − d ÷ 100). Profit after = New price − Cost.
 * Extra sales needed = (Profit before ÷ Profit after − 1) × 100. Below the cost
 * it shows a red Loss and never a sales target.
 */
export function DiscountCalculator() {
  const t = useTranslations("calc.discount");
  const tUi = useTranslations("calcUi");
  const locale = useLocale();
  const format = useCalcFormat();
  const [form, setForm, resetForm] = useRememberedState(STORAGE_KEY, formSchema, INITIAL_FORM);

  // ---- maths (all in cents)
  const cost = Money.parse(form.cost);
  const price = Money.parse(form.price);
  const discount = parseAmount(form.discount);
  const quantity = readQuantity(form.quantity);
  const discountTooHigh = discount !== null && discount > 100;
  const result =
    cost && price && discount !== null && !discountTooHigh
      ? discountImpact(cost.cents, price.cents, discount, quantity)
      : null;

  // ---- text
  const isLoss = result?.isLoss ?? false;
  const amountText = result ? format.money(Math.abs(result.profitAfterCents)) : null;
  const marginText = result?.marginAfterPct != null ? format.percent(result.marginAfterPct) : "—";

  const details: ResultDetail[] = [];
  if (result) {
    details.push(
      { label: t("newPrice"), value: format.money(result.newPriceCents) },
      { label: t("profitBefore"), value: format.money(result.profitBeforeCents) },
      { label: t("marginAfter"), value: marginText },
      {
        label: t(isLoss ? "totalLoss" : "totalProfit", { quantity }),
        value: format.money(Math.abs(result.totalProfitAfterCents)),
      },
    );
  }

  let tip: string | undefined;
  if (result && discount !== null && discount > 0) {
    if (isLoss) tip = t("belowCost");
    else if (result.extraSalesPct !== null) tip = t("extraSales", { pct: format.percent(result.extraSalesPct) });
    else if (result.profitAfterCents === 0) tip = t("noProfitLeft");
  }

  const shareText =
    result && cost && price && discount !== null && amountText
      ? t(isLoss ? "shareLoss" : "shareProfit", {
          cost: format.money(cost.cents),
          price: format.money(price.cents),
          discount: format.percent(discount),
          newPrice: format.money(result.newPriceCents),
          amount: amountText,
          before: format.money(result.profitBeforeCents),
          link: absoluteUrl(locale, getCalculator("discount").href),
        })
      : null;

  function update(field: keyof DiscountForm) {
    return (value: string) => setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
      <section
        aria-labelledby="discount-inputs-title"
        className="space-y-6 rounded-2xl border bg-background p-5 sm:p-6"
      >
        <h2 id="discount-inputs-title" className="sr-only">
          {tUi("inputsTitle")}
        </h2>

        <MoneyInput id="cost" label={t("cost")} value={form.cost} onValueChange={update("cost")} />
        <MoneyInput id="price" label={t("price")} value={form.price} onValueChange={update("price")} />

        <div className="space-y-3">
          <NumberField
            id="discount"
            label={t("discount")}
            value={form.discount}
            onValueChange={update("discount")}
            suffix="%"
            groupThousands={false}
            maxDecimals={1}
            maxWholeDigits={3}
            invalid={discountTooHigh}
            hint={discountTooHigh ? t("discountTooHigh") : undefined}
          />
          <PercentChips
            label={t("quickDiscounts")}
            values={QUICK_DISCOUNTS}
            current={discount}
            onPick={(pct) => update("discount")(String(pct))}
          />
        </div>

        <NumberField
          id="quantity"
          label={t("quantity")}
          value={form.quantity}
          onValueChange={update("quantity")}
          placeholder="1"
          maxDecimals={0}
          maxWholeDigits={7}
          hint={t("quantityHint")}
        />
      </section>

      <div className="lg:sticky lg:top-24">
        <ResultCard
          tone={isLoss ? "loss" : "profit"}
          label={isLoss ? t("lossAfter") : t("profitAfter")}
          amount={amountText}
          emptyText={discountTooHigh ? t("discountTooHigh") : t("empty")}
          details={details}
          tip={tip}
        >
          <ResultActions calculator="discount" shareText={shareText} onReset={resetForm} />
        </ResultCard>
      </div>
    </div>
  );
}
