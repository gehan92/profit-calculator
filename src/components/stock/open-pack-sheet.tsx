"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { openPacks } from "@/actions/stock";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import type { IsoDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

interface OpenPackSheetProps {
  open: boolean;
  onClose: () => void;
  productId: string;
  unit: string;
  looseUnit: string;
  packSize: number;
  today: IsoDate;
}

/** Opens packs by hand: 1 bag becomes 50 kg loose, taken from the oldest batch first. */
export function OpenPackSheet({ open, onClose, productId, unit, looseUnit, packSize, today }: OpenPackSheetProps) {
  const t = useTranslations("stock.openPack");
  const errorText = useStockError();
  const format = useStockFormat();
  const router = useRouter();
  const id = useId();
  const [count, setCount] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) return setError(t("offline"));
    const packs = Number(count);
    if (!Number.isInteger(packs) || packs < 1) return setError(t("countInvalid"));

    setError(null);
    setSaving(true);
    const result = await openPacks({ productId, count: packs, batchId: null, date: today }).catch(() => null);
    setSaving(false);
    if (!result?.ok) return setError(errorText(result && !result.ok ? result.error : "saveFailed"));
    toast.success(t("done"));
    track("pack_opened", {});
    router.refresh();
    onClose();
  }

  const packs = Number(count);
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="bottom" className="mx-auto max-h-[92dvh] max-w-xl overflow-y-auto rounded-t-2xl" onOpenAutoFocus={(event) => event.preventDefault()}>
        <SheetHeader>
          <SheetTitle className="text-xl font-semibold">{t("title")}</SheetTitle>
          <SheetDescription className="text-pretty">{t("body", { pack: format.amount(unit, 1), loose: format.amount(looseUnit, packSize) })}</SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} noValidate className="space-y-5 px-4 pb-6">
          <div className="space-y-2">
            <Label htmlFor={id} className="text-base font-medium">{t("count")}</Label>
            <input
              id={id}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={count}
              onChange={(event) => /^\d{0,4}$/.test(event.target.value) && setCount(event.target.value)}
              className={cn("money h-12 w-full rounded-xl border border-input bg-background px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30")}
            />
            {Number.isInteger(packs) && packs > 0 && (
              <p className="text-sm text-muted-foreground">{t("result", { packs: format.amount(unit, packs), loose: format.amount(looseUnit, packs * packSize) })}</p>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={saving} className="h-auto min-h-14 w-full py-3 text-base">
            {t("save")}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
