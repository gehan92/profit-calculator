import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { PnlReport } from "@/lib/reports/pro-report-model";
import { pnlSentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { ReportSection } from "./report-parts";
import { StatementTable } from "./statement-table";

interface PnlBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: PnlReport;
}

/** 5. Profit & Loss (Pro): the statement an accountant or a bank reads (spec D10). */
export async function PnlBody({ locale, text, report }: PnlBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const sentence = pnlSentence(report);
  const range = (values: { start: string; end: string }) => t("doc.range", values);
  const period = text.period(report.period, range);

  return (
    <div className="space-y-5">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("pnl.sentence", { state: sentence.state, amount: text.money(Math.abs(report.current.keptCents)), period })}
      </p>

      <ReportSection title={t("kinds.pnl.name")}>
        <StatementTable
          locale={locale}
          text={text}
          statement={report.current}
          previous={report.previous}
          operating={report.operating}
          currentHeading={period}
          previousHeading={report.comparePeriod ? text.period(report.comparePeriod, range) : null}
          caption={t("kinds.pnl.name")}
        />
      </ReportSection>

      <p className="text-sm text-neutral-700">{t("pnl.cashBasisNote")}</p>
    </div>
  );
}
