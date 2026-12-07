import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { CategoryLine, ExpenseLine } from "@/lib/reports/report-model";
import type { ReportText } from "@/lib/reports/report-text";
import { cn } from "@/lib/utils";
import { CELL, HEAD_CELL, HiddenTag, NUM_CELL, NUM_HEAD_CELL, ReportTable, ShareBar } from "./report-parts";

interface ExpenseTableProps {
  locale: AppLocale;
  text: ReportText;
  lines: readonly (CategoryLine | ExpenseLine)[];
  caption: string;
  /** What the "total" line is called. */
  totalLabel: string;
  /** Shows how each category moved against the period before (needs `ExpenseLine`s). */
  showChange?: boolean;
  /** Shows the whole total, and, when there are hidden costs, how much of it they are. */
  showTotals?: boolean;
}

function isExpenseLine(line: CategoryLine | ExpenseLine): line is ExpenseLine {
  return "previousCents" in line;
}

/**
 * Too little room for the columns after "Amount" (a phone): they move under the
 * amount. Three columns fold below 18rem of table, four below 24rem.
 */
const FOLD = {
  three: { column: "@max-[18rem]:hidden", under: "hidden @max-[18rem]:block" },
  four: { column: "@max-[24rem]:hidden", under: "hidden @max-[24rem]:block" },
};

/**
 * Money out by category, largest first: the amount, its share of all
 * expenses with a bar, and (when asked) the change against the period before.
 * Hidden costs carry a tag. The numbers are on the right, as in every report.
 */
export async function ExpenseTable({ locale, text, lines, caption, totalLabel, showChange, showTotals }: ExpenseTableProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const total = lines.reduce((sum, line) => sum + line.totalCents, 0);
  const hiddenTotal = lines.filter((line) => line.hidden).reduce((sum, line) => sum + line.totalCents, 0);
  const fold = showChange ? FOLD.four : FOLD.three;

  const shareOf = (line: CategoryLine) => (line.sharePct === null ? "–" : text.percent(line.sharePct));
  const changeOf = (line: CategoryLine | ExpenseLine) => {
    if (!isExpenseLine(line)) return "–";
    if (line.changePct !== null) return text.change(line.changePct);
    return line.totalCents > 0 ? t("doc.newCost") : "–";
  };

  return (
    <ReportTable caption={caption}>
      <thead>
        <tr>
          <th scope="col" className={HEAD_CELL}>
            {t("doc.category")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("doc.amount")}
          </th>
          <th scope="col" className={cn(NUM_HEAD_CELL, fold.column)}>
            {t("doc.share")}
          </th>
          {showChange && (
            <th scope="col" className={cn(NUM_HEAD_CELL, fold.column)}>
              {t("doc.change")}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.ref} className="break-inside-avoid">
            <td className={CELL}>
              <span className="font-medium">{text.categoryLabel(line)}</span>
              {line.hidden && <HiddenTag>{t("doc.hiddenTag")}</HiddenTag>}
              {line.sharePct !== null && (
                <span className="mt-1 block">
                  <ShareBar pct={line.sharePct} hidden={line.hidden} />
                </span>
              )}
            </td>
            <td className={NUM_CELL}>
              {text.amount(line.totalCents)}
              <span className={cn("text-xs text-neutral-600", fold.under)}>{shareOf(line)}</span>
              {showChange && (
                <span className={cn("text-xs whitespace-normal text-neutral-600", fold.under)}>
                  {t("doc.change")}: {changeOf(line)}
                </span>
              )}
            </td>
            <td className={cn(NUM_CELL, fold.column)}>{shareOf(line)}</td>
            {showChange && <td className={cn(NUM_CELL, fold.column)}>{changeOf(line)}</td>}
          </tr>
        ))}
      </tbody>
      {showTotals && (
        <tfoot>
          <tr>
            <th scope="row" className="border-t-2 border-neutral-700 px-2 py-1.5 text-start font-semibold">
              {totalLabel}
            </th>
            <td className="money border-t-2 border-neutral-700 px-2 py-1.5 text-end font-semibold whitespace-nowrap">
              {text.amount(total)}
            </td>
            <td className={cn("border-t-2 border-neutral-700", fold.column)} />
            {showChange && <td className={cn("border-t-2 border-neutral-700", fold.column)} />}
          </tr>
          {hiddenTotal > 0 && (
            <tr>
              <th scope="row" className="px-2 py-1.5 text-start font-normal text-neutral-700">
                {t("expenses.hiddenTotal")}
              </th>
              <td className="money px-2 py-1.5 text-end whitespace-nowrap text-neutral-700">{text.amount(hiddenTotal)}</td>
              <td className={fold.column} />
              {showChange && <td className={fold.column} />}
            </tr>
          )}
        </tfoot>
      )}
    </ReportTable>
  );
}
