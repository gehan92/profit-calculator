import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { MonthRow } from "@/lib/reports/pro-report-model";
import type { ReportText } from "@/lib/reports/report-text";
import { cn } from "@/lib/utils";
import { CELL, HEAD_CELL, NUM_CELL, NUM_HEAD_CELL, ReportTable, amountClass } from "./report-parts";

interface MonthTableProps {
  locale: AppLocale;
  text: ReportText;
  rows: readonly MonthRow[];
  caption: string;
  /** What the last line, the total of all months, is called. */
  totalLabel: string;
}

/**
 * Month by month: income, expenses, profit and the days with records. A month
 * with no records shows 0 and "no records" (spec D10), never a hidden row, so the
 * reader sees the gaps.
 */
export async function MonthTable({ locale, text, rows, caption, totalLabel }: MonthTableProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const income = rows.reduce((sum, row) => sum + row.incomeCents, 0);
  const expenses = rows.reduce((sum, row) => sum + row.expenseCents, 0);
  const days = rows.reduce((sum, row) => sum + row.daysRecorded, 0);
  const TOTAL = "border-t-2 border-neutral-700 px-2 py-1.5 font-bold";

  return (
    <ReportTable caption={caption}>
      <thead>
        <tr>
          <th scope="col" className={HEAD_CELL}>
            {t("months.month")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("months.income")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("months.expenses")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("months.profit")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("months.days")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.month} className="break-inside-avoid">
            <th scope="row" className={cn(CELL, "text-start font-normal")}>
              {text.month(row.month)}
            </th>
            <td className={NUM_CELL}>{text.amount(row.incomeCents)}</td>
            <td className={NUM_CELL}>{text.amount(row.expenseCents)}</td>
            <td className={cn(NUM_CELL, amountClass(row.profitCents))}>{text.amount(row.profitCents)}</td>
            <td className={cn(NUM_CELL, !row.recorded && "text-neutral-600")}>{row.recorded ? row.daysRecorded : t("months.noRecords")}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" className={cn(TOTAL, "text-start")}>
            {totalLabel}
          </th>
          <td className={cn(TOTAL, "money text-end whitespace-nowrap")}>{text.amount(income)}</td>
          <td className={cn(TOTAL, "money text-end whitespace-nowrap")}>{text.amount(expenses)}</td>
          <td className={cn(TOTAL, "money text-end whitespace-nowrap", amountClass(income - expenses))}>{text.amount(income - expenses)}</td>
          <td className={cn(TOTAL, "money text-end whitespace-nowrap")}>{days}</td>
        </tr>
      </tfoot>
    </ReportTable>
  );
}
