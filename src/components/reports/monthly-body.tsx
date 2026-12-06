import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { previousMonth } from "@/lib/report-periods";
import type { MonthlyReport } from "@/lib/reports/report-model";
import { monthlySentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { DayProfitChart } from "./day-profit-chart";
import { ExpenseTable } from "./expense-table";
import { Figure, ReportSection, amountClass } from "./report-parts";

interface MonthlyBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: MonthlyReport;
}

/** 2. Monthly report: did I make money this month, and is it better than last month (spec D10). */
export async function MonthlyBody({ locale, text, report }: MonthlyBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const { headline, changes } = report;
  const sentence = monthlySentence(report);
  const monthName = text.month(report.month);
  const previousName = text.monthName(previousMonth(report.month));
  const versus = (change: number | null | undefined) =>
    change === null || change === undefined ? undefined : t("monthly.vs", { month: previousName, change: text.change(change) });

  return (
    <div className="space-y-5">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("monthly.sentence", {
          state: sentence.state,
          month: text.monthName(report.month),
          amount: text.money(Math.abs(headline.realProfitCents)),
          compare: sentence.compare,
          pct: sentence.pct === null ? "" : text.percent(sentence.pct, 0),
          previous: previousName,
        })}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Figure label={t("figures.moneyIn")} value={text.money(headline.incomeCents)} note={versus(changes?.income)} />
        <Figure
          label={t("figures.moneyOut")}
          value={text.money(headline.expenseCents)}
          note={
            <>
              {headline.hiddenCostCents > 0 && <span className="block">{t("figures.withoutHidden")}</span>}
              {versus(changes?.expenses) && <span className="block">{versus(changes?.expenses)}</span>}
            </>
          }
        />
        <Figure
          strong
          label={headline.profitCents < 0 ? t("figures.loss") : t("figures.profit")}
          value={text.money(headline.profitCents)}
          cents={headline.profitCents}
          note={
            <>
              {headline.profitPct !== null && (
                <span className="block">{t("figures.ofIncome", { percent: text.percent(headline.profitPct) })}</span>
              )}
              {versus(changes?.profit) && <span className="block">{versus(changes?.profit)}</span>}
            </>
          }
        />
      </div>

      <p className="rounded-xl border-2 border-neutral-800 px-3 py-2 text-base">
        {t("monthly.realProfitLine", { hidden: text.money(headline.hiddenCostCents) })}:{" "}
        <span className={`money font-bold ${amountClass(headline.realProfitCents)}`}>{text.money(headline.realProfitCents)}</span>
      </p>

      <ReportSection title={t("monthly.chartTitle")}>
        <DayProfitChart
          days={report.days}
          description={t("monthly.chartDesc", { month: monthName })}
          amount={text.amount}
          title={(point) => `${text.shortDay(point.date)}: ${text.amount(point.profitCents)}`}
        />
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-700">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-sm border border-green-800 bg-green-600" style={{ printColorAdjust: "exact" }} />
            {t("monthly.legendProfit")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-sm border border-red-600 bg-red-200" style={{ printColorAdjust: "exact" }} />
            {t("monthly.legendLoss")}
          </span>
        </p>
        <ul className="space-y-1 text-sm text-neutral-900">
          {report.best && (
            <li>
              {t("monthly.best")}: {text.shortDay(report.best.date)} ·{" "}
              <span className={`money font-semibold ${amountClass(report.best.profitCents)}`}>{text.amount(report.best.profitCents)}</span>
            </li>
          )}
          {report.weakest && (
            <li>
              {t("monthly.weakest")}: {text.shortDay(report.weakest.date)} ·{" "}
              <span className={`money font-semibold ${amountClass(report.weakest.profitCents)}`}>{text.amount(report.weakest.profitCents)}</span>
            </li>
          )}
        </ul>
      </ReportSection>

      <ReportSection title={t("monthly.topCosts")}>
        {report.topCosts.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("monthly.noCosts")}</p>
        ) : (
          <ExpenseTable locale={locale} text={text} lines={report.topCosts} caption={t("monthly.topCosts")} totalLabel={t("doc.total")} />
        )}
      </ReportSection>
    </div>
  );
}
