import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import { CategoryCatalog, type CategoryRow } from "@/lib/categories/category";
import { categoryNameOf } from "@/lib/categories/category-labels";
import { reportTime, timeZoneOf } from "@/lib/reports/report-format";
import type { DailyReport } from "@/lib/reports/report-model";
import { dailySentence } from "@/lib/reports/report-sentence";
import type { ReportText } from "@/lib/reports/report-text";
import { ExpenseTable } from "./expense-table";
import { CELL, Figure, HEAD_CELL, NUM_CELL, NUM_HEAD_CELL, ReportSection, ReportTable } from "./report-parts";

interface DailyBodyProps {
  locale: AppLocale;
  currency: string;
  text: ReportText;
  report: DailyReport;
  categories: CategoryRow[];
  /** The owner ticked "Include notes" in Settings → Report details. */
  includeNotes: boolean;
  /** More entries than one page holds: the list is cut. */
  entriesCut: boolean;
}

/** 1. Daily report: how did the day go (spec D10). */
export async function DailyBody({ locale, currency, text, report, categories, includeNotes, entriesCut }: DailyBodyProps) {
  const [t, tCategory] = await Promise.all([
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "categories" }),
  ]);
  const catalog = new CategoryCatalog(categories, (key) => categoryNameOf(tCategory, key));
  const { headline } = report;
  const sentence = dailySentence(report);
  const timeZone = timeZoneOf(currency);
  const date = text.day(report.date);

  return (
    <div className="space-y-5">
      <p className="text-lg font-medium text-pretty text-neutral-900">
        {t("daily.sentence", {
          state: sentence.state,
          date,
          amount: text.money(Math.abs(headline.profitCents)),
          compare: sentence.compare,
          pct: sentence.pct === null ? "" : text.percent(sentence.pct, 0),
        })}
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Figure label={t("figures.moneyIn")} value={text.money(headline.incomeCents)} />
        <Figure
          label={t("figures.moneyOut")}
          value={text.money(headline.expenseCents)}
          note={headline.hiddenCostCents > 0 ? t("figures.withoutHidden") : undefined}
        />
        <Figure
          strong
          label={headline.profitCents < 0 ? t("figures.loss") : t("figures.profit")}
          value={text.money(headline.profitCents)}
          cents={headline.profitCents}
          note={
            <>
              {headline.profitPct !== null && <span className="block">{t("figures.ofIncome", { percent: text.percent(headline.profitPct, 0) })}</span>}
              {report.profitChangeVsLastWeek !== null && report.lastWeek && (
                <span className="block">{t("daily.vsLastWeek", { change: text.change(report.profitChangeVsLastWeek) })}</span>
              )}
            </>
          }
        />
      </div>

      {headline.hiddenCostCents > 0 && (
        <p className="text-sm text-neutral-700">
          {t("daily.realProfitLine")}:{" "}
          <span className={headline.realProfitCents < 0 ? "money font-semibold text-loss" : "money font-semibold text-neutral-900"}>
            {text.money(headline.realProfitCents)}
          </span>
        </p>
      )}

      <ReportSection title={t("daily.moneyOutBy")}>
        {report.expenses.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("daily.noMoneyOut")}</p>
        ) : (
          <ExpenseTable
            locale={locale}
            text={text}
            lines={report.expenses}
            caption={t("daily.moneyOutBy")}
            totalLabel={t("daily.totalOut")}
            showTotals
          />
        )}
      </ReportSection>

      <ReportSection title={t("daily.entries")}>
        {report.entries.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("daily.noEntries")}</p>
        ) : (
          <>
            <ReportTable caption={t("daily.entries")}>
              <thead>
                <tr>
                  {timeZone && (
                    <th scope="col" className={HEAD_CELL}>
                      {t("doc.time")}
                    </th>
                  )}
                  <th scope="col" className={HEAD_CELL}>
                    {t("doc.category")}
                  </th>
                  {includeNotes && (
                    <th scope="col" className={HEAD_CELL}>
                      {t("doc.note")}
                    </th>
                  )}
                  <th scope="col" className={NUM_HEAD_CELL}>
                    {t("doc.amount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.entries.map((entry) => {
                  const category = catalog.resolve(entry.categoryRef, entry.type);
                  return (
                    <tr key={entry.id} className="break-inside-avoid">
                      {timeZone && <td className={`${CELL} money whitespace-nowrap`}>{reportTime(entry.createdAt, timeZone)}</td>}
                      <td className={CELL}>
                        <span className="me-2 rounded border border-neutral-400 px-1.5 py-0.5 text-xs font-medium text-neutral-700">
                          {entry.type === "income" ? t("daily.moneyInTag") : t("daily.moneyOutTag")}
                        </span>
                        <wbr />
                        {category.label}
                      </td>
                      {includeNotes && <td className={`${CELL} break-words`}>{entry.note ?? ""}</td>}
                      <td className={NUM_CELL}>{text.amount(entry.amountCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </ReportTable>
            {entriesCut && <p className="text-sm text-neutral-600">{t("daily.entriesTruncated", { count: report.entries.length })}</p>}
          </>
        )}
      </ReportSection>
    </div>
  );
}
