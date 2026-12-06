import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { ExpenseReport } from "@/lib/reports/report-model";
import { expenseSentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { ExpenseTable } from "./expense-table";
import { ReportSection } from "./report-parts";

interface ExpensesBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: ExpenseReport;
}

/** 3. Expense report: where did my money go (spec D10). */
export async function ExpensesBody({ locale, text, report }: ExpensesBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const sentence = expenseSentence(report);
  const biggest = report.lines[0];

  return (
    <div className="space-y-5">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("expenses.sentence", {
          state: sentence.state,
          amount: text.money(report.totalCents),
          category: biggest ? text.categoryLabel(biggest) : "",
          pct: biggest?.sharePct == null ? "" : text.percent(biggest.sharePct),
        })}
      </p>

      <ReportSection title={t("expenses.chartTitle")}>
        {report.lines.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("expenses.noExpenses")}</p>
        ) : (
          <>
            <ExpenseTable
              locale={locale}
              text={text}
              lines={report.lines}
              caption={t("expenses.chartTitle")}
              totalLabel={t("expenses.total")}
              showChange
              showTotals
            />
            {report.totalChangePct !== null && (
              <p className="text-sm text-neutral-700">{t("expenses.vsBefore", { change: text.change(report.totalChangePct) })}</p>
            )}
            {report.hiddenTotalCents > 0 && <p className="text-sm text-neutral-700">{t("expenses.hiddenNote")}</p>}
          </>
        )}
      </ReportSection>
    </div>
  );
}
