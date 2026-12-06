import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { BankReport } from "@/lib/reports/pro-report-model";
import { bankSentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { BankCheckBox, type BankCheckInfo } from "./bank-check-box";
import { ExpenseTable } from "./expense-table";
import { MonthLineChart } from "./month-line-chart";
import { MonthTable } from "./month-table";
import { Figure, ReportSection } from "./report-parts";
import { StatementTable } from "./statement-table";

interface BankBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: BankReport;
  /** The check code of this report, once it was downloaded or printed. */
  check: BankCheckInfo | null;
}

/** 6. Bank-ready report (Pro): is this shop steady and profitable? To support a loan application (spec D10). */
export async function BankBody({ locale, text, report, check }: BankBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const sentence = bankSentence(report);
  const range = (values: { start: string; end: string }) => t("doc.range", values);
  const period = text.period(report.period, range);
  const { trend } = report;

  return (
    <div className="space-y-6">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("bank.sentence", {
          state: sentence.state,
          months: report.months,
          income: text.money(report.averageIncomeCents),
          amount: text.money(Math.abs(report.averageRealProfitCents)),
        })}
      </p>

      <p className="text-sm text-neutral-700">
        {t("bank.since", { date: text.day(report.startedOn) })}
      </p>

      <ReportSection title={t("bank.keyTitle")}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Figure label={t("bank.avgIncome")} value={text.money(report.averageIncomeCents)} note={t("bank.avgNote", { count: report.recordedMonths, months: report.months })} />
          <Figure
            strong
            label={t("bank.avgProfit")}
            value={text.money(report.averageRealProfitCents)}
            cents={report.averageRealProfitCents}
            note={t("bank.avgNote", { count: report.recordedMonths, months: report.months })}
          />
          <Figure
            label={t("bank.margin")}
            value={report.marginPct === null ? "–" : text.percent(report.marginPct)}
            note={t("bank.marginNote")}
          />
          <Figure
            label={t("bank.bestMonth")}
            value={report.best ? text.monthName(report.best.month) : "–"}
            note={report.best ? text.money(report.best.profitCents) : undefined}
          />
          <Figure
            label={t("bank.lowestMonth")}
            value={report.lowest ? text.monthName(report.lowest.month) : "–"}
            note={report.lowest ? text.money(report.lowest.profitCents) : undefined}
          />
          <Figure
            label={t("bank.trend")}
            value={trend ? (trend.changePct === null ? t("bank.trendNew") : text.change(trend.changePct)) : "–"}
            note={trend ? t("bank.trendNote", { first: text.money(trend.firstAverageCents), last: text.money(trend.lastAverageCents) }) : t("bank.trendNone")}
          />
        </div>
      </ReportSection>

      <ReportSection title={t("bank.monthsTitle")}>
        <MonthTable locale={locale} text={text} rows={report.monthRows} caption={t("bank.monthsTitle")} totalLabel={t("bank.periodTotal")} />
      </ReportSection>

      <ReportSection title={t("bank.chartTitle")}>
        <MonthLineChart
          rows={report.monthRows}
          description={t("bank.chartDesc", { period })}
          amount={text.amount}
          monthName={text.monthShort}
        />
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-700">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-0.5 w-6 bg-neutral-900" />
            {t("bank.legendIncome")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block w-6 border-t-2 border-dashed border-neutral-900" />
            {t("bank.legendProfit")}
          </span>
        </p>
      </ReportSection>

      {/* Page 2 of the printed report. */}
      <div className="space-y-6 break-before-page">
        <ReportSection title={t("bank.expensesTitle")}>
          {report.expenses.length === 0 ? (
            <p className="text-sm text-neutral-600">{t("bank.noExpenses")}</p>
          ) : (
            <ExpenseTable locale={locale} text={text} lines={report.expenses} caption={t("bank.expensesTitle")} totalLabel={t("doc.total")} showTotals />
          )}
        </ReportSection>

        <ReportSection title={t("bank.pnlTitle")}>
          <StatementTable
            locale={locale}
            text={text}
            statement={report.statement}
            previous={null}
            operating={report.operating}
            currentHeading={period}
            previousHeading={null}
            caption={t("bank.pnlTitle")}
          />
          <p className="text-sm text-neutral-700">{t("pnl.cashBasisNote")}</p>
        </ReportSection>

        {/* The sign-off stays in one piece, and with the footer under it: a page never holds just a note. */}
        <div className="space-y-6 break-inside-avoid break-after-avoid">
          <ReportSection title={t("bank.declarationTitle")}>
            <p className="text-sm text-neutral-900">{t("bank.declaration")}</p>
            <div className="grid grid-cols-1 gap-6 pt-8 sm:grid-cols-2">
              <p className="border-t border-neutral-800 pt-1 text-sm text-neutral-700">{t("bank.signature")}</p>
              <p className="border-t border-neutral-800 pt-1 text-sm text-neutral-700">{t("bank.date")}</p>
            </div>
          </ReportSection>

          <BankCheckBox locale={locale} check={check} />

          <p className="text-sm text-neutral-700">{t("bank.bankDecides")}</p>
        </div>
      </div>
    </div>
  );
}
