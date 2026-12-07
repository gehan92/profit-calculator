"use client";

import { PackageOpenIcon, PackagePlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { correctStockMovement } from "@/actions/stock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Link, useRouter } from "@/i18n/navigation";
import type { IsoDate } from "@/lib/dates";
import { dashboardRoutes } from "@/lib/roles";
import {
  batchState,
  batchValueCents,
  canCorrectMovement,
  type StockBatch,
  type StockMovement,
  type Supplier,
} from "@/lib/stock/stock";
import type { StockSettings } from "@/lib/stock/stock-settings";
import { BatchSheet, type BatchSheetTarget } from "./batch-sheet";
import { OpenPackSheet } from "./open-pack-sheet";
import { useStockError } from "./use-stock-error";
import { useStockFormat } from "./use-stock-format";

export interface StockProductInfo {
  id: string;
  name: string;
  unit: string;
  looseUnit: string | null;
  packSize: number | null;
}

interface ProductStockViewProps {
  product: StockProductInfo;
  batches: readonly StockBatch[];
  movements: readonly StockMovement[];
  correctedIds: readonly number[];
  suppliers: readonly Supplier[];
  settings: StockSettings;
  today: IsoDate;
  /** Owner: may adjust, count, correct and open packs. */
  canManage: boolean;
  canAddStock: boolean;
}

/**
 * One product's stock (spec D11): what is on the shelf, each batch with its own
 * cost and price, and the history of every change. Nothing in the history is
 * edited: a mistake is fixed with a correction line.
 */
export function ProductStockView({ product, batches, movements, correctedIds, suppliers, settings, today, canManage, canAddStock }: ProductStockViewProps) {
  const t = useTranslations("stock");
  const tKind = useTranslations("stock.kind");
  const tReason = useTranslations("stock.reason");
  const errorText = useStockError();
  const format = useStockFormat();
  const router = useRouter();
  const [sheet, setSheet] = useState<BatchSheetTarget | null>(null);
  const [openPack, setOpenPack] = useState(false);
  const [correcting, setCorrecting] = useState<StockMovement | null>(null);

  const supplierName = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]));
  const corrected = new Set(correctedIds);
  const live = batches.filter((batch) => batchState(batch, today) !== "empty");
  const qty = live.reduce((sum, batch) => sum + batch.qtyLeft, 0);
  const loose = live.reduce((sum, batch) => sum + batch.looseLeft, 0);
  const worth = batches.reduce((sum, batch) => sum + batchValueCents(batch, product.packSize), 0);
  // With "batches" switched off the shop works with one number: Adjust and Count use the oldest batch that has stock.
  const defaultBatch = live[0] ?? batches.at(-1) ?? null;
  const canOpenPacks = canManage && settings.open_packs && product.packSize !== null && product.looseUnit !== null;

  async function correct(movement: StockMovement) {
    setCorrecting(null);
    if (!navigator.onLine) return toast.error(t("offline"));
    const result = await correctStockMovement(movement.id, null).catch(() => null);
    if (!result?.ok) return toast.error(errorText(result && !result.ok ? result.error : "saveFailed"));
    toast.success(t("corrected"));
    router.refresh();
  }

  function movementText(movement: StockMovement): string {
    const base = movement.kind === "adjust" && movement.reason ? tReason(movement.reason) : tKind(movement.kind);
    return movement.correctsId !== null ? t("correctionOf", { what: base }) : base;
  }

  function change(movement: StockMovement): string {
    const parts: string[] = [];
    if (movement.qty !== 0) parts.push(`${movement.qty > 0 ? "+" : "−"}${format.amount(product.unit, Math.abs(movement.qty))}`);
    if (movement.looseQty !== 0 && product.looseUnit) parts.push(`${movement.looseQty > 0 ? "+" : "−"}${format.amount(product.looseUnit, Math.abs(movement.looseQty))}`);
    return parts.join(" ") || "0";
  }

  return (
    <div className="space-y-6">
      <section className="space-y-1 rounded-2xl bg-primary-soft px-4 py-4 text-primary" aria-label={t("onShelf")}>
        <span className="block text-sm font-medium">{t("onShelf")}</span>
        <span className="money block text-3xl font-semibold">{format.quantity({ qty, loose, unit: product.unit, looseUnit: product.looseUnit })}</span>
        <span className="block text-sm">{t("worthAtCost", { value: format.money(worth) })}</span>
      </section>

      <div className="flex flex-wrap gap-2">
        {canAddStock && (
          <Button asChild className="px-5 text-base">
            <Link href={`${dashboardRoutes.stockIn}?product=${product.id}`}>
              <PackagePlusIcon data-icon="inline-start" aria-hidden="true" />
              {t("stockIn")}
            </Link>
          </Button>
        )}
        {canOpenPacks && product.packSize !== null && product.looseUnit !== null && (
          <>
            <Button type="button" variant="outline" className="bg-card px-5 text-base" onClick={() => setOpenPack(true)}>
              <PackageOpenIcon data-icon="inline-start" aria-hidden="true" />
              {t("openPack.button")}
            </Button>
            <OpenPackSheet
              open={openPack}
              onClose={() => setOpenPack(false)}
              productId={product.id}
              unit={product.unit}
              looseUnit={product.looseUnit}
              packSize={product.packSize}
              today={today}
            />
          </>
        )}
        {canManage && !settings.batches && defaultBatch && (
          <>
            <Button type="button" variant="outline" className="bg-card px-5 text-base" onClick={() => setSheet({ mode: "adjust", batch: defaultBatch })}>
              {t("adjust")}
            </Button>
            <Button type="button" variant="outline" className="bg-card px-5 text-base" onClick={() => setSheet({ mode: "count", batch: defaultBatch })}>
              {t("count")}
            </Button>
          </>
        )}
      </div>

      {/* Batches and history side by side on wide screens. */}
      <div className={settings.batches ? "grid gap-6 xl:grid-cols-2 xl:items-start" : undefined}>
      {settings.batches && (
        <section className="min-w-0 space-y-3" aria-labelledby="stock-batches">
          <h2 id="stock-batches" className="text-lg font-semibold">{t("batches")}</h2>
          {batches.length === 0 ? (
            <p className="rounded-xl bg-muted/60 p-4 text-muted-foreground">{t("noBatches")}</p>
          ) : (
            <ul className="space-y-3">
              {batches.map((batch) => {
                const state = batchState(batch, today);
                const owed = batch.totalCostCents - batch.paidCents;
                return (
                  <li key={batch.id} className="space-y-2 rounded-2xl border bg-card p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{t("receivedOn", { date: format.date(batch.receivedOn) })}</span>
                      {batch.isOpening && <Badge variant="secondary">{t("badge.opening")}</Badge>}
                      {state === "empty" && <Badge variant="outline">{t("badge.used")}</Badge>}
                      {state === "expired" && <Badge variant="destructive">{t("badge.expired")}</Badge>}
                      {state === "soon" && batch.expiryDate && <Badge variant="secondary" className="h-auto min-h-6 max-w-full whitespace-normal">{t("badge.expiresOn", { date: format.date(batch.expiryDate) })}</Badge>}
                    </div>
                    <p className="money text-lg">
                      {t("left", {
                        left: format.quantity({ qty: batch.qtyLeft, loose: batch.looseLeft, unit: product.unit, looseUnit: product.looseUnit }),
                        of: format.amount(product.unit, batch.qtyIn),
                      })}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t("costAndPrice", { cost: format.money(batch.costCents), price: format.money(batch.priceCents) })}
                      {batch.supplierId && supplierName.get(batch.supplierId) ? ` · ${supplierName.get(batch.supplierId)}` : ""}
                      {batch.billNo ? ` · ${t("billNo", { no: batch.billNo })}` : ""}
                    </p>
                    {owed > 0 && <p className="text-sm font-medium text-destructive">{t("stillOwed", { amount: format.money(owed) })}</p>}
                    {canManage && state !== "empty" && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button type="button" size="sm" variant="outline" className="min-h-10 bg-card" onClick={() => setSheet({ mode: "adjust", batch })}>
                          {t("adjust")}
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="min-h-10 bg-card" onClick={() => setSheet({ mode: "count", batch })}>
                          {t("count")}
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="min-w-0 space-y-3" aria-labelledby="stock-history">
        <h2 id="stock-history" className="text-lg font-semibold">{t("history")}</h2>
        {movements.length === 0 ? (
          <p className="rounded-xl bg-muted/60 p-4 text-muted-foreground">{t("noHistory")}</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {movements.map((movement) => (
              <li key={movement.id} className="flex items-start gap-3 p-4">
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block font-medium">{movementText(movement)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {format.date(movement.happenedOn)}
                    {movement.supplierId && supplierName.get(movement.supplierId) ? ` · ${supplierName.get(movement.supplierId)}` : ""}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </span>
                </span>
                <span className="text-right">
                  <span className="money block font-semibold">{change(movement)}</span>
                  {movement.valueCents !== 0 && <span className="money block text-sm text-muted-foreground">{format.money(movement.valueCents)}</span>}
                  {canManage && canCorrectMovement(movement, corrected) && (
                    <button type="button" onClick={() => setCorrecting(movement)} className="mt-1 min-h-9 text-sm font-medium text-primary underline underline-offset-4">
                      {t("correct")}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>

      <BatchSheet target={sheet} unit={product.unit} looseUnit={product.looseUnit} today={today} onClose={() => setSheet(null)} />
      <ConfirmDialog
        open={correcting !== null}
        onOpenChange={(open) => !open && setCorrecting(null)}
        title={t("correctTitle")}
        description={t("correctBody")}
        confirmLabel={t("correct")}
        cancelLabel={t("cancel")}
        onConfirm={() => correcting && void correct(correcting)}
      />
    </div>
  );
}
