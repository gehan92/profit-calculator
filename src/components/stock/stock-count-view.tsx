"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";
import { countStock } from "@/actions/stock";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import type { IsoDate } from "@/lib/dates";
import { isQuantityInput } from "@/lib/products/quantity";
import { roundQuantity } from "@/lib/stock/stock";
import { countChanges, countDifference, countValueCents, parseCounted, type CountEntry, type CountLine } from "@/lib/stock/stock-count";
import { cn } from "@/lib/utils";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

const BOX_CLASS = cn(
  "h-12 w-full rounded-xl border border-input bg-card px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

/** What is typed in the two boxes of one batch. */
interface Typed {
  counted: string;
  loose: string;
}

interface StockCountViewProps {
  lines: readonly CountLine[];
  today: IsoDate;
}

/**
 * Stock count (spec D11): every batch that has stock, with what the system says and a box
 * for what is really on the shelf. Only the batches that were typed in are counted, and
 * every difference is shown (with what it is worth) before anything is saved. Each count
 * becomes a history line; nothing is overwritten.
 */
export function StockCountView({ lines, today }: StockCountViewProps) {
  const t = useTranslations("stock.countScreen");
  const tUnits = useTranslations("units");
  const errorText = useStockError();
  const format = useStockFormat();
  const router = useRouter();
  const baseId = useId();
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const entries: Record<string, CountEntry> = {};
  for (const line of lines) {
    const value = typed[line.batchId];
    if (!value) continue;
    entries[line.batchId] = { counted: parseCounted(value.counted), countedLoose: value.loose === "" ? null : parseCounted(value.loose) };
  }
  const changes = countChanges(lines, entries);
  const counted = lines.filter((line) => entries[line.batchId]?.counted != null).length;
  const worth = countValueCents(changes);

  function type(batchId: string, field: keyof Typed, text: string) {
    if (!isQuantityInput(text)) return;
    setTyped((current) => ({ ...current, [batchId]: { ...(current[batchId] ?? { counted: "", loose: "" }), [field]: text } }));
  }

  async function save() {
    setConfirming(false);
    if (!navigator.onLine) return toast.error(t("offline"));

    setSaving(true);
    let saved = 0;
    for (const change of changes) {
      const result = await countStock({
        batchId: change.line.batchId,
        counted: change.counted,
        countedLoose: change.line.looseUnit === null ? null : change.countedLoose,
        date: today,
        note: null,
      }).catch(() => null);
      if (!result?.ok) {
        setSaving(false);
        toast.error(t("savedSome", { saved, total: changes.length, reason: errorText(result && !result.ok ? result.error : "saveFailed") }));
        router.refresh();
        return;
      }
      saved += 1;
      track("stock_counted", {});
    }
    setSaving(false);
    setTyped({});
    toast.success(t("saved", { count: saved }));
    router.refresh();
  }

  if (lines.length === 0) {
    return (
      <div className="space-y-2 rounded-2xl border border-dashed p-6 text-center">
        <p className="font-semibold">{t("emptyTitle")}</p>
        <p className="text-sm text-pretty text-muted-foreground">{t("emptyBody")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ul className="grid-fit items-start gap-3">
        {lines.map((line, index) => {
          const value = typed[line.batchId] ?? { counted: "", loose: "" };
          const difference = countDifference(line, entries[line.batchId]);
          const id = `${baseId}-${index}`;
          return (
            <li key={line.batchId} className="space-y-3 rounded-2xl border bg-card p-4">
              <div>
                <p className="font-semibold break-words">{line.productName}</p>
                <p className="text-sm text-muted-foreground">{t("batchFrom", { date: format.date(line.receivedOn) })}</p>
                <p className="money text-lg">{t("systemSays", { quantity: format.quantity({ qty: line.qty, loose: line.loose, unit: line.unit, looseUnit: line.looseUnit }) })}</p>
              </div>

              <div className={cn("grid gap-3", line.looseUnit ? "grid-cols-2" : "grid-cols-1")}>
                <label htmlFor={`${id}-qty`} className="block space-y-1">
                  <span className="text-sm font-medium">{t("counted", { unit: tUnits(line.unit as "piece") })}</span>
                  <input
                    id={`${id}-qty`}
                    inputMode="decimal"
                    autoComplete="off"
                    value={value.counted}
                    onChange={(event) => type(line.batchId, "counted", event.target.value)}
                    placeholder={String(roundQuantity(line.qty))}
                    className={BOX_CLASS}
                  />
                </label>
                {line.looseUnit && (
                  <label htmlFor={`${id}-loose`} className="block space-y-1">
                    <span className="text-sm font-medium">{t("counted", { unit: tUnits(line.looseUnit as "kg") })}</span>
                    <input
                      id={`${id}-loose`}
                      inputMode="decimal"
                      autoComplete="off"
                      value={value.loose}
                      onChange={(event) => type(line.batchId, "loose", event.target.value)}
                      placeholder={String(roundQuantity(line.loose))}
                      className={BOX_CLASS}
                    />
                  </label>
                )}
              </div>

              {difference && (
                <p role="status" className={cn("rounded-xl px-3 py-2 text-sm font-medium", difference.valueCents < 0 ? "bg-loss-soft text-loss" : "bg-profit-soft text-profit")}>
                  {t("difference", {
                    change: format.quantity({ qty: difference.qty, loose: difference.loose, unit: line.unit, looseUnit: line.looseUnit }),
                    value: format.money(difference.valueCents),
                  })}
                </p>
              )}
              {entries[line.batchId]?.counted != null && !difference && (
                <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm font-medium">
                  {t("matches")}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-20 space-y-2 rounded-2xl border bg-card/95 p-4 shadow-pop backdrop-blur lg:bottom-4 lg:flex lg:items-center lg:justify-between lg:gap-4 lg:space-y-0">
        <p className="text-sm" aria-live="polite">
          {counted === 0
            ? t("nothingCounted")
            : changes.length === 0
              ? t("allMatch", { count: counted })
              : t("summary", { counted, differ: changes.length, value: format.money(worth) })}
        </p>
        <Button type="button" className="w-full text-base lg:w-auto lg:min-w-64" disabled={changes.length === 0 || saving} onClick={() => setConfirming(true)}>
          {saving ? t("saving") : t("save", { count: changes.length })}
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("confirmTitle", { count: changes.length })}
        description={t("confirmBody", { value: format.money(worth) })}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        onConfirm={() => void save()}
      />
    </div>
  );
}
