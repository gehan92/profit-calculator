"use client";

import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  BanknoteIcon,
  BarChart3Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InboxIcon,
  ListOrderedIcon,
  PlusIcon,
  ReceiptIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useCalcFormat } from "@/components/calculators/use-calc-format";
import { useToday } from "@/components/my-business/use-today";
import { useDateLabels } from "@/components/use-date-labels";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { SectionCard } from "@/components/ui/section-card";
import { StatCard } from "@/components/ui/stat-card";
import { Link } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import { monthOf, shiftMonth, type IsoDate } from "@/lib/dates";
import type { SummarySnapshot } from "@/lib/entries/monthly-summary";
import { can, dashboardRoutes, type MemberRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { DailyBarChart } from "./daily-bar-chart";
import { RealProfitCard } from "./real-profit-card";
import { useCostLabel } from "./use-cost-label";

interface SummaryViewProps {
  role: MemberRole;
  snapshot: SummarySnapshot;
  /** The month the page opens on, which the address leaves out. */
  defaultMonth: string;
  /** The month has more records than could be added up. */
  truncated: boolean;
}

/**
 * The monthly summary (Part D2 "Monthly summary", Part C2 wireframe):
 * month arrows, income / expenses / profit with the profit %, a bar chart of
 * the profit of each day, the top 3 costs, the real profit, the change since
 * last month and an "Entries by day" list. Owners and Viewers open it;
 * Viewers cannot add anything.
 *
 * All numbers come from one `MonthlySummary` on the server, so the cards, the
 * chart and the list always agree with the sum of the records.
 */
export function SummaryView({ role, snapshot, defaultMonth, truncated }: SummaryViewProps) {
  const t = useTranslations("summary");
  const tBusiness = useTranslations("myBusiness");
  const tCalc = useTranslations("calcUi");
  const tEntries = useTranslations("entries");
  const costLabel = useCostLabel();
  const format = useFormatter();
  const dates = useDateLabels();
  const { money } = useCalcFormat();
  const today = useToday();
  const tracked = useRef(false);

  // Only a label (the role), never an amount (Part F4.6).
  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    track("summary_viewed", { role });
  }, [role]);

  const { month, totals, comparison } = snapshot;
  const isLoss = totals.profitCents < 0;
  const canAdd = can(role, "addEntry");

  const monthName = (value: string, style: "long" | "short") =>
    style === "long" ? dates.monthYear(value) : dates.monthShort(value);
  const dayName = (date: IsoDate) => dates.shortDay(date);
  // A real minus sign, as in the amounts next to it.
  const percent = (value: number, signed = false) =>
    format
      .number(value / 100, {
        style: "percent",
        maximumFractionDigits: 0,
        ...(signed && { signDisplay: "exceptZero" as const }),
      })
      .replace("-", "−");
  const linkTo = (target: string) =>
    target === defaultMonth ? dashboardRoutes.summary : `${dashboardRoutes.summary}?month=${target}`;

  const daysWithEntries = snapshot.days.filter((day) => day.count > 0).toReversed();

  return (
    <div className="space-y-6">
      {/* Month arrows */}
      <div className="flex w-full items-center justify-between gap-2 rounded-2xl border bg-card p-1.5 sm:max-w-sm">
        <Button asChild variant="ghost" size="icon" className="size-11">
          <Link href={linkTo(shiftMonth(month, -1))} aria-label={tEntries("previousMonth")}>
            <ChevronLeftIcon aria-hidden="true" />
          </Link>
        </Button>
        <h2 aria-live="polite" className="text-lg font-semibold">
          {monthName(month, "long")}
        </h2>
        {today !== null && month < monthOf(today) ? (
          <Button asChild variant="ghost" size="icon" className="size-11">
            <Link href={linkTo(shiftMonth(month, 1))} aria-label={tEntries("nextMonth")}>
              <ChevronRightIcon aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <span aria-hidden="true" className="size-11" />
        )}
      </div>

      {truncated && (
        <p className="rounded-xl bg-warning-soft p-3 text-sm text-pretty">{t("truncated")}</p>
      )}

      {totals.count === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title={tEntries("emptyMonth")}
          action={
            canAdd ? (
              <Button asChild className="h-auto min-h-11 py-2 whitespace-normal">
                <Link href={dashboardRoutes.add}>
                  <PlusIcon data-icon="inline-start" aria-hidden="true" />
                  {tEntries("addRecord")}
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Profit, income and expenses */}
          <section aria-label={monthName(month, "long")} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className={cn("col-span-2 rounded-2xl p-5 sm:p-6", isLoss ? "panel-loss" : "panel-profit")}>
              <div className="flex items-center gap-3">
                <IconBox
                  icon={isLoss ? TrendingDownIcon : TrendingUpIcon}
                  tone={isLoss ? "loss" : "profit"}
                  className="bg-white/70"
                />
                <h3
                  className={cn(
                    "text-sm font-semibold tracking-wide uppercase",
                    isLoss ? "text-loss" : "text-profit-foreground",
                  )}
                >
                  {isLoss ? tCalc("loss") : tCalc("profit")}
                </h3>
              </div>
              <p
                className={cn(
                  "money mt-3 text-4xl leading-none font-bold break-all sm:text-5xl",
                  isLoss ? "text-loss" : "text-profit",
                )}
              >
                {money(Math.abs(totals.profitCents))}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {snapshot.profitPercent !== null && (
                  <p className="text-sm font-semibold">{t("ofIncome", { percent: percent(snapshot.profitPercent) })}</p>
                )}
                {comparison && (
                  <p
                    className={cn(
                      "money inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-sm font-semibold",
                      comparison.profitChangeCents < 0 ? "text-loss" : "text-profit-foreground",
                    )}
                  >
                    {comparison.profitChangeCents < 0 ? (
                      <ArrowDownRightIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <ArrowUpRightIcon aria-hidden="true" className="size-4" />
                    )}
                    {t(comparison.profitChangePercent === null ? "vsMonth" : "vsMonthPercent", {
                      month: monthName(comparison.month, "short"),
                      change: `${comparison.profitChangeCents < 0 ? "−" : "+"}${money(Math.abs(comparison.profitChangeCents))}`,
                      percent: comparison.profitChangePercent === null ? "" : percent(comparison.profitChangePercent, true),
                    })}
                  </p>
                )}
              </div>
            </div>
            <StatCard label={tBusiness("income")} value={money(totals.incomeCents)} icon={BanknoteIcon} tone="profit" />
            <StatCard label={tBusiness("expenses")} value={money(totals.expenseCents)} icon={ReceiptIcon} tone="loss" />
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start">
            <div className="min-w-0 space-y-6">
              {/* Daily profit chart */}
              <SectionCard title={t("chartTitle")} icon={BarChart3Icon} tone="info">
                <DailyBarChart
                  days={snapshot.days}
                  ariaLabel={t("chartLabel", { month: monthName(month, "long") })}
                  labels={{
                    profit: tCalc("profit"),
                    loss: tCalc("loss"),
                    income: tBusiness("income"),
                    expenses: tBusiness("expenses"),
                    date: dayName,
                    money,
                  }}
                />
              </SectionCard>

              {/* Entries by day: the numbers behind the chart */}
              <details className="group min-w-0 rounded-2xl border bg-card">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-lg font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
                  {t("entriesByDay")}
                  <ChevronDownIcon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="border-t">
                  <ul className="divide-y">
                    {daysWithEntries.map((day) => (
                      <DayRow
                        key={day.date}
                        label={dayName(day.date)}
                        incomeCents={day.incomeCents}
                        expenseCents={day.expenseCents}
                        profitCents={day.profitCents}
                      />
                    ))}
                    <DayRow
                      label={t("monthTotal")}
                      incomeCents={totals.incomeCents}
                      expenseCents={totals.expenseCents}
                      profitCents={totals.profitCents}
                      total
                    />
                  </ul>
                  <div className="border-t p-3">
                    <Button asChild variant="ghost" className="h-auto min-h-11 w-full py-2 whitespace-normal">
                      <Link href={`${dashboardRoutes.entries}?month=${month}`}>{t("seeRecords")}</Link>
                    </Button>
                  </div>
                </div>
              </details>
            </div>

            <div className="min-w-0 space-y-6">
              {/* Top costs */}
              <SectionCard title={t("topCosts")} icon={ListOrderedIcon} tone="warning">
                {snapshot.topCosts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("noCosts")}</p>
                ) : (
                  <ul className="space-y-4">
                    {snapshot.topCosts.map((cost) => (
                      <li key={cost.category} className="space-y-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold">{costLabel(cost.category)}</span>
                          <span className="money text-sm text-muted-foreground">
                            {money(cost.amountCents)} · {percent(cost.percent)}
                          </span>
                        </div>
                        <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${Math.max(2, Math.min(100, cost.percent))}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>

              <RealProfitCard month={month} totals={totals} hiddenCosts={snapshot.hiddenCosts} canAdd={canAdd} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** One line of "Entries by day": the day (or the month total), its income and expenses, and its profit. */
function DayRow({
  label,
  incomeCents,
  expenseCents,
  profitCents,
  total = false,
}: {
  label: string;
  incomeCents: number;
  expenseCents: number;
  profitCents: number;
  total?: boolean;
}) {
  const tBusiness = useTranslations("myBusiness");
  const { money } = useCalcFormat();
  const isLoss = profitCents < 0;

  return (
    <li className={cn("flex items-start justify-between gap-3 px-5 py-3 sm:px-6", total && "border-t-2 bg-muted/60 font-semibold")}>
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        <p className="money mt-0.5 text-sm font-normal text-muted-foreground">
          {tBusiness("income")} {money(incomeCents)} · {tBusiness("expenses")} {money(expenseCents)}
        </p>
      </div>
      <p className={cn("money shrink-0 text-base font-bold", isLoss ? "text-loss" : "text-profit-foreground")}>
        {isLoss ? "−" : ""}
        {money(Math.abs(profitCents))}
      </p>
    </li>
  );
}
