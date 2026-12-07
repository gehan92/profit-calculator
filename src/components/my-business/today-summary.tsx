"use client";

import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  BanknoteIcon,
  CalendarRangeIcon,
  ReceiptIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCalcFormat } from "@/components/calculators/use-calc-format";
import { IconBox } from "@/components/ui/icon-box";
import { StatCard } from "@/components/ui/stat-card";
import type { Totals } from "@/lib/entries/entry-book";
import { cn } from "@/lib/utils";

interface TodaySummaryProps {
  today: Totals;
  month: Totals;
  /** Shows "+Rs 2,000 vs yesterday" when yesterday has records. */
  yesterday?: Totals;
}

/**
 * "TODAY'S PROFIT Rs 8,500" with income, expenses and this month's profit beside
 * it (Part C2 Owner home wireframe). A soft green panel with the word Profit, or a
 * soft red one with the word Loss, as on the calculators: colour alone is never the
 * only sign. The month card is the dark teal highlight (red when the month is a loss).
 */
export function TodaySummary({ today, month, yesterday }: TodaySummaryProps) {
  const t = useTranslations("myBusiness");
  const { money } = useCalcFormat();
  const isLoss = today.profitCents < 0;
  const monthIsLoss = month.profitCents < 0;
  const change = yesterday && yesterday.count > 0 ? today.profitCents - yesterday.profitCents : null;

  return (
    <section aria-live="polite" aria-atomic="true" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <div className={cn("col-span-2 rounded-2xl p-5 sm:col-span-3 sm:p-6", isLoss ? "panel-loss" : "panel-profit")}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-3">
            <IconBox
              icon={isLoss ? TrendingDownIcon : TrendingUpIcon}
              tone={isLoss ? "loss" : "profit"}
              className="bg-white/70"
            />
            <h2
              className={cn(
                "text-sm font-semibold tracking-wide uppercase",
                isLoss ? "text-loss" : "text-profit-foreground",
              )}
            >
              {isLoss ? t("todayLoss") : t("todayProfit")}
            </h2>
          </div>
          {change !== null && (
            <p
              className={cn(
                "money inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-sm font-semibold",
                change < 0 ? "text-loss" : "text-profit-foreground",
              )}
            >
              {change < 0 ? (
                <ArrowDownRightIcon aria-hidden="true" className="size-4" />
              ) : (
                <ArrowUpRightIcon aria-hidden="true" className="size-4" />
              )}
              {t("vsYesterday", { change: `${change < 0 ? "−" : "+"}${money(Math.abs(change))}` })}
            </p>
          )}
        </div>
        <p
          className={cn(
            "money mt-3 text-4xl leading-none font-bold break-all sm:text-5xl",
            isLoss ? "text-loss" : "text-profit",
          )}
        >
          {money(Math.abs(today.profitCents))}
        </p>
        {/* Family use, owner salary, wastage and transport are not in profit: only in Real profit. */}
        {today.hiddenCostCents > 0 && (
          <p className="money mt-3 text-sm text-muted-foreground">
            {t("hiddenCosts", { amount: money(today.hiddenCostCents) })}
          </p>
        )}
      </div>

      <StatCard label={t("income")} value={money(today.incomeCents)} icon={BanknoteIcon} tone="profit" />
      <StatCard label={t("expenses")} value={money(today.expenseCents)} icon={ReceiptIcon} tone="loss" />
      <StatCard
        className="col-span-2 sm:col-span-1"
        label={monthIsLoss ? t("monthLossLabel") : t("monthProfitLabel")}
        value={money(Math.abs(month.profitCents))}
        icon={CalendarRangeIcon}
        tone={monthIsLoss ? "loss" : "brand"}
        highlight={!monthIsLoss}
      />
    </section>
  );
}
