"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { updateLowMarginLimit } from "@/actions/business";
import { NumberField } from "@/components/calculators/number-field";
import { Button } from "@/components/ui/button";
import { parseAmount } from "@/lib/amount-input";
import { LOW_MARGIN_MAX_PCT } from "@/lib/products/low-margin";

interface LowMarginFormProps {
  /** The limit stored now, in %. */
  initialPct: number;
}

/** Settings → low-margin limit (D1.1): the margin % under which a product shows an amber "Low" badge. */
export function LowMarginForm({ initialPct }: LowMarginFormProps) {
  const t = useTranslations("settings");
  const [value, setValue] = useState(String(initialPct));
  const [saving, setSaving] = useState(false);

  const pct = parseAmount(value);
  const invalid = pct === null || pct < 0 || pct > LOW_MARGIN_MAX_PCT;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid || pct === null) return;
    if (!navigator.onLine) {
      toast.error(t("saveFailed"));
      return;
    }

    setSaving(true);
    try {
      const result = await updateLowMarginLimit({ pct });
      if (result.ok) toast.success(t("saved"));
      else toast.error(t("saveFailed"));
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <NumberField
        id="low-margin-limit"
        label={t("lowMarginLabel")}
        value={value}
        onValueChange={setValue}
        suffix="%"
        groupThousands={false}
        maxDecimals={1}
        maxWholeDigits={2}
        invalid={value !== "" && invalid}
        hint={value !== "" && invalid ? t("lowMarginInvalid") : t("lowMarginHint")}
      />
      <Button type="submit" className="h-12 w-full text-base sm:w-auto sm:px-8" disabled={saving || invalid}>
        {saving ? t("saving") : t("save")}
      </Button>
    </form>
  );
}
