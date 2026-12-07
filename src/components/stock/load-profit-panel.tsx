"use client";

import { useTranslations } from "next-intl";
import { useCalcFormat } from "@/components/calculators/use-calc-format";
import type { LoadProfit, UnitProfit } from "@/lib/stock/load-profit";
import { cn } from "@/lib/utils";
import { useStockFormat } from "./use-stock-format";

interface LoadProfitPanelProps {
  profit: LoadProfit;
  /** What a pack is counted in ("bag"). */
  unit: string;
  /** What it is sold loose by ("kg"), or `null`. */
  looseUnit: string | null;
}

/**
 * "Your profit" on Stock in: what one bag and one kg really cost, what they sell
 * for and what is left over, updated while the numbers are typed.
 */
export function LoadProfitPanel({ profit, unit, looseUnit }: LoadProfitPanelProps) {
  const t = useTranslations("stock.profit");
  const tUnits = useTranslations("units");
  const format = useStockFormat();
  const waiting = profit.pack.profitCents === null || profit.pack.costCents === 0;

  return (
    <section aria-live="polite" aria-label={t("title")} className="panel-highlight space-y-3 rounded-2xl p-5">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      {waiting ? (
        <p className="text-sm text-pretty text-white/80">{t("waiting")}</p>
      ) : (
        <>
          <ul className="divide-y divide-white/15">
            <UnitRow label={format.amount(unit, 1)} figures={profit.pack} />
            {profit.loose && looseUnit && <UnitRow label={format.amount(looseUnit, 1)} figures={profit.loose} />}
          </ul>
          {profit.packSoldLooseCents !== null && looseUnit && (
            <p className="text-sm text-pretty text-white/80">
              {t("soldLoose", {
                pack: tUnits(unit as "bag"),
                unit: tUnits(looseUnit as "kg"),
                amount: format.money(profit.packSoldLooseCents),
              })}
            </p>
          )}
          {profit.belowCost && (
            <p role="alert" className="rounded-xl bg-loss-soft px-3 py-2.5 text-sm font-semibold text-loss">
              {t("below")}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function UnitRow({ label, figures }: { label: string; figures: UnitProfit }) {
  const t = useTranslations("stock.profit");
  const { percent } = useCalcFormat();
  const format = useStockFormat();
  const loss = (figures.profitCents ?? 0) < 0;

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
      <span className="min-w-0 space-y-0.5">
        <span className="block font-semibold">{label}</span>
        <span className="money block text-sm text-white/80">
          {t("cost")} {format.money(figures.costCents)}
          {figures.priceCents !== null && ` · ${t("sell")} ${format.money(figures.priceCents)}`}
        </span>
      </span>
      {figures.profitCents !== null && (
        <span className={cn("money ml-auto rounded-xl px-3 py-1.5 text-right", loss ? "bg-loss-soft text-loss" : "bg-profit-soft text-profit")}>
          <span className="sr-only">{t("profit")} </span>
          <span className="block text-lg font-bold">{format.money(figures.profitCents)}</span>
          {figures.marginPct !== null && <span className="block text-xs font-semibold">{percent(figures.marginPct)}</span>}
        </span>
      )}
    </li>
  );
}
