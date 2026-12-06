import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { RealProfitReport } from "@/lib/reports/report-model";
import { realProfitSentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { CELL, NUM_CELL, ReportSection, ReportTable, amountClass } from "./report-parts";

interface RealProfitBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: RealProfitReport;
}

/** 4. Real profit report: what is left after the hidden costs (spec D10). */
export async function RealProfitBody({ locale, text, report }: RealProfitBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const sentence = realProfitSentence(report);

  return (
    <div className="space-y-5">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("realProfit.sentence", {
          state: sentence.state,
          amount: text.money(Math.abs(report.realProfitCents)),
          hidden: text.money(report.hiddenTotalCents),
          cash: text.money(report.cashProfitCents),
        })}
      </p>

      <ReportSection title={t("kinds.real_profit.name")}>
        <ReportTable caption={t("kinds.real_profit.name")}>
          <tbody>
            <tr>
              <th scope="row" className={`${CELL} text-start font-medium`}>
                {t("realProfit.cashProfit")}
              </th>
              <td className={`${NUM_CELL} ${amountClass(report.cashProfitCents)}`}>{text.amount(report.cashProfitCents)}</td>
            </tr>
            {report.hiddenCosts.map((line) => (
              <tr key={line.ref} className="break-inside-avoid">
                <th scope="row" className={`${CELL} text-start font-normal`}>
                  {t("realProfit.less", { name: text.categoryName(line) })}
                </th>
                {/* A deduction is in brackets, but it is not a loss, so it is not red. */}
                <td className={NUM_CELL}>{text.amount(-line.amountCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="border-t-2 border-neutral-700 px-2 py-2 text-start text-base font-bold">
                {t("realProfit.real")}
              </th>
              <td
                className={`money border-t-2 border-b-4 border-double border-neutral-700 px-2 py-2 text-end text-base font-bold whitespace-nowrap ${amountClass(report.realProfitCents)}`}
              >
                {text.amount(report.realProfitCents)}
              </td>
            </tr>
          </tfoot>
        </ReportTable>

        {report.hiddenCosts.length === 0 && <p className="text-sm text-neutral-700">{t("realProfit.none")}</p>}
      </ReportSection>

      {report.tips.length > 0 && (
        <ReportSection title={t("realProfit.tipsTitle")}>
          <ul className="list-disc space-y-1 ps-5 text-sm text-neutral-900">
            {report.tips.map((tip) => (
              <li key={tip.ref}>
                {t("realProfit.tip", {
                  name: text.categoryName(tip),
                  pct: text.percent(tip.percentOfSales ?? 0),
                })}
              </li>
            ))}
          </ul>
        </ReportSection>
      )}
    </div>
  );
}
