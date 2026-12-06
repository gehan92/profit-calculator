import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { yearLabel } from "@/lib/report-periods";
import type { YearEndReport } from "@/lib/reports/pro-report-model";
import { yearEndSentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { ExpenseTable } from "./expense-table";
import { MonthTable } from "./month-table";
import { ProductTable } from "./product-table";
import { ReportSection } from "./report-parts";
import { StatementTable } from "./statement-table";

interface YearEndBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: YearEndReport;
}

/** 8. Year-end report (Pro): everything the accountant needs for the tax year (spec D10). */
export async function YearEndBody({ locale, text, report }: YearEndBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const sentence = yearEndSentence(report);
  const label = yearLabel(report.startYear, report.startMonth);
  const range = (values: { start: string; end: string }) => t("doc.range", values);

  return (
    <div className="space-y-6">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("yearEnd.sentence", {
          state: sentence.state,
          year: label,
          income: text.money(report.statement.incomeCents),
          amount: text.money(Math.abs(report.statement.keptCents)),
        })}
      </p>

      <ReportSection title={t("yearEnd.pnlTitle", { year: label })}>
        <StatementTable
          locale={locale}
          text={text}
          statement={report.statement}
          previous={null}
          operating={report.operating}
          currentHeading={text.period(report.period, range)}
          previousHeading={null}
          caption={t("yearEnd.pnlTitle", { year: label })}
        />
      </ReportSection>

      <ReportSection title={t("yearEnd.monthsTitle")}>
        <MonthTable locale={locale} text={text} rows={report.months} caption={t("yearEnd.monthsTitle")} totalLabel={t("yearEnd.yearTotal")} />
      </ReportSection>

      <ReportSection title={t("yearEnd.expensesTitle")}>
        {report.expenses.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("yearEnd.noExpenses")}</p>
        ) : (
          <ExpenseTable locale={locale} text={text} lines={report.expenses} caption={t("yearEnd.expensesTitle")} totalLabel={t("doc.total")} showTotals />
        )}
      </ReportSection>

      <ReportSection title={t("yearEnd.productsTitle", { count: report.topProducts.length })}>
        {report.topProducts.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("yearEnd.noProducts")}</p>
        ) : (
          <ProductTable locale={locale} text={text} lines={report.topProducts} caption={t("yearEnd.productsTitle", { count: report.topProducts.length })} />
        )}
      </ReportSection>

      <ReportSection title={t("yearEnd.hiddenTitle")}>
        {report.hiddenCosts.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("yearEnd.noHidden")}</p>
        ) : (
          <>
            <ExpenseTable locale={locale} text={text} lines={report.hiddenCosts} caption={t("yearEnd.hiddenTitle")} totalLabel={t("doc.total")} />
            <p className="text-sm text-neutral-900">
              {t("yearEnd.hiddenTotal", { amount: text.money(report.hiddenTotalCents) })}
            </p>
            <p className="text-sm text-neutral-700">{t("yearEnd.hiddenNote")}</p>
          </>
        )}
      </ReportSection>

      <p className="text-sm text-neutral-700">{t("yearEnd.accountantNote")}</p>
    </div>
  );
}
