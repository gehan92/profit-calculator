"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { adjustStock, countStock } from "@/actions/stock";
import { ChipGroup } from "@/components/my-business/chip-group";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import type { IsoDate } from "@/lib/dates";
import { isQuantityInput } from "@/lib/products/quantity";
import { roundQuantity, type StockBatch } from "@/lib/stock/stock";
import { STOCK_ADJUST_REASONS, STOCK_GAIN_REASONS, STOCK_NOTE_MAX, type StockAdjustReason } from "@/lib/stock/stock-input";
import { cn } from "@/lib/utils";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

const FIELD_CLASS = cn(
  "h-12 w-full rounded-xl border border-input bg-background px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

export interface BatchSheetTarget {
  mode: "adjust" | "count";
  batch: StockBatch;
}

interface BatchSheetProps {
  target: BatchSheetTarget | null;
  /** The product's unit and what a pack opens into, so quantities can be named. */
  unit: string;
  looseUnit: string | null;
  today: IsoDate;
  onClose: () => void;
}

/** Number typed in a quantity box, or `NaN` when it is empty. */
function numberOf(text: string): number {
  return text.trim() === "" ? Number.NaN : Number(text.replace(",", "."));
}

/**
 * Adjust (damaged, expired, lost, own use, returned to the supplier, found,
 * mistake) or count (what is really on the shelf) one batch. Losses become hidden
 * costs in the reports; nothing in the history is ever edited.
 */
export function BatchSheet({ target, unit, looseUnit, today, onClose }: BatchSheetProps) {
  const t = useTranslations("stock.batchSheet");
  return (
    <Sheet open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="mx-auto max-h-[92dvh] max-w-xl overflow-y-auto rounded-t-2xl" onOpenAutoFocus={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle className="text-xl font-semibold">{target ? t(target.mode === "adjust" ? "adjustTitle" : "countTitle") : ""}</SheetTitle>
          <SheetDescription className="sr-only">{target ? t(target.mode === "adjust" ? "adjustHint" : "countHint") : ""}</SheetDescription>
        </SheetHeader>
        {target && <BatchForm key={`${target.mode}-${target.batch.id}`} target={target} unit={unit} looseUnit={looseUnit} today={today} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function BatchForm({ target, unit, looseUnit, today, onDone }: { target: BatchSheetTarget; unit: string; looseUnit: string | null; today: IsoDate; onDone: () => void }) {
  const t = useTranslations("stock.batchSheet");
  const tReason = useTranslations("stock.reason");
  const tUnits = useTranslations("units");
  const errorText = useStockError();
  const format = useStockFormat();
  const router = useRouter();
  const ids = { qty: useId(), loose: useId(), reason: useId(), note: useId() };
  const { mode, batch } = target;
  const hasLoose = looseUnit !== null;

  const [reason, setReason] = useState<StockAdjustReason>("damaged");
  const [direction, setDirection] = useState<"less" | "more">("less");
  const [qty, setQty] = useState(mode === "count" ? String(roundQuantity(batch.qtyLeft)) : "");
  const [loose, setLoose] = useState(mode === "count" ? String(roundQuantity(batch.looseLeft)) : "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // "Found" always adds; "mistake" may go either way; every loss takes away.
  const adds = (STOCK_GAIN_REASONS as readonly string[]).includes(reason) && (reason === "found" || direction === "more");
  const sign = adds ? 1 : -1;
  const sheetSummary = format.quantity({ qty: batch.qtyLeft, loose: batch.looseLeft, unit, looseUnit });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) return setError(t("offline"));
    setError(null);
    setSaving(true);

    const result =
      mode === "adjust"
        ? await adjustStock({
            batchId: batch.id,
            quantity: Number.isNaN(numberOf(qty)) ? 0 : sign * Math.abs(numberOf(qty)),
            loose: !hasLoose || Number.isNaN(numberOf(loose)) ? 0 : sign * Math.abs(numberOf(loose)),
            reason,
            date: today,
            note: note || null,
          }).catch(() => null)
        : await countStock({
            batchId: batch.id,
            counted: numberOf(qty),
            countedLoose: hasLoose ? numberOf(loose) : null,
            date: today,
            note: note || null,
          }).catch(() => null);
    setSaving(false);

    if (!result?.ok) return setError(errorText(result && !result.ok ? result.error : "saveFailed"));
    toast.success(mode === "adjust" ? t("adjustedDone") : t("countedDone"));
    if (mode === "count") track("stock_counted", {});
    router.refresh();
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5 px-4 pb-6">
      <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm">
        {t("systemSays", { quantity: sheetSummary })}
      </p>

      {mode === "adjust" && (
        <div className="space-y-2">
          <Label htmlFor={ids.reason} className="text-base font-medium">{t("reason")}</Label>
          <select id={ids.reason} value={reason} onChange={(event) => setReason(event.target.value as StockAdjustReason)} className={FIELD_CLASS}>
            {STOCK_ADJUST_REASONS.map((value) => (
              <option key={value} value={value}>{tReason(value)}</option>
            ))}
          </select>
        </div>
      )}

      {mode === "adjust" && reason === "mistake" && (
        <ChipGroup
          name="batch-direction"
          legend={t("direction")}
          options={[
            { value: "less", label: t("less") },
            { value: "more", label: t("more") },
          ]}
          value={direction}
          onValueChange={setDirection}
        />
      )}

      <div className="space-y-2">
        <Label htmlFor={ids.qty} className="text-base font-medium">
          {mode === "adjust" ? t("changeBy", { unit: tUnits(unit as "piece") }) : t("countedLabel", { unit: tUnits(unit as "piece") })}
        </Label>
        <input id={ids.qty} type="text" inputMode="decimal" autoComplete="off" value={qty} onChange={(event) => isQuantityInput(event.target.value) && setQty(event.target.value)} className={cn(FIELD_CLASS, "money")} />
      </div>

      {hasLoose && (
        <div className="space-y-2">
          <Label htmlFor={ids.loose} className="text-base font-medium">
            {mode === "adjust" ? t("changeBy", { unit: tUnits(looseUnit as "kg") }) : t("countedLabel", { unit: tUnits(looseUnit as "kg") })}
          </Label>
          <input id={ids.loose} type="text" inputMode="decimal" autoComplete="off" value={loose} onChange={(event) => isQuantityInput(event.target.value) && setLoose(event.target.value)} className={cn(FIELD_CLASS, "money")} />
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor={ids.note} className="text-base font-medium">{t("note")}</Label>
        <input id={ids.note} type="text" value={note} maxLength={STOCK_NOTE_MAX} onChange={(event) => setNote(event.target.value)} className={FIELD_CLASS} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={saving} className="h-auto min-h-14 w-full py-3 text-base">
        {mode === "adjust" ? t("saveAdjust") : t("saveCount")}
      </Button>
    </form>
  );
}
