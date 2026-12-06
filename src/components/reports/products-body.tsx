import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { ProductsReport } from "@/lib/reports/pro-report-model";
import { productsSentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { ProductList } from "./product-list";
import { ProductTable } from "./product-table";
import { Figure, ReportSection } from "./report-parts";

interface ProductsBodyProps {
  locale: AppLocale;
  text: ReportText;
  report: ProductsReport;
}

/** 7. Product report (Pro): which products make money and which lose it (spec D10). */
export async function ProductsBody({ locale, text, report }: ProductsBodyProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const sentence = productsSentence(report);
  const best = report.best[0];

  return (
    <div className="space-y-5">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("products.sentence", {
          state: sentence.state,
          name: best?.name ?? "",
          profit: best ? text.money(best.profitCents) : "",
          losses: sentence.lossCount,
        })}
      </p>

      {report.lines.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Figure label={t("products.productSales")} value={text.money(report.productSalesCents)} />
            {report.namedSharePct !== null && (
              <Figure label={t("products.named")} value={text.percent(report.namedSharePct, 0)} note={t("products.namedNote")} />
            )}
          </div>

          <ReportSection title={t("products.allTitle")}>
            <ProductTable locale={locale} text={text} lines={report.lines} caption={t("products.allTitle")} />
          </ReportSection>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <ReportSection title={t("products.bestTitle", { count: report.best.length })}>
              <ProductList text={text} lines={report.best} />
            </ReportSection>
            {report.worst.length > 0 && (
              <ReportSection title={t("products.worstTitle", { count: report.worst.length })}>
                <ProductList text={text} lines={report.worst} />
              </ReportSection>
            )}
          </div>

          {report.lossMakers.length > 0 && (
            <ReportSection title={t("products.lossTitle")}>
              <ProductList text={text} lines={report.lossMakers} />
            </ReportSection>
          )}
        </>
      )}

      <p className="text-sm text-neutral-700">{t("products.costNote")}</p>
    </div>
  );
}
