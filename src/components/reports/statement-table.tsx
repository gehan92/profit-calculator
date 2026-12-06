import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import type { AppLocale } from "@/i18n/config";
import type { OperatingLine, Statement } from "@/lib/reports/pro-report-model";
import type { ReportText } from "@/lib/reports/report-text";
import { cn } from "@/lib/utils";
import { CELL, HEAD_CELL, HiddenTag, NUM_CELL, NUM_HEAD_CELL, ReportTable, amountClass } from "./report-parts";

interface StatementTableProps {
  locale: AppLocale;
  text: ReportText;
  statement: Statement;
  /** The statement of the period it is compared with, drawn as a second column. */
  previous: Statement | null;
  operating: readonly OperatingLine[];
  /** The headings of the two columns (the periods). */
  currentHeading: string;
  previousHeading: string | null;
  caption: string;
}

/** How a line is drawn: the spec's "subtotals with a line above; the final profit line bold with a double line under it". */
type Tone = "plain" | "indent" | "subtotal" | "final";

interface LineProps {
  label: ReactNode;
  current: number;
  previous: number | null;
  text: ReportText;
  tone?: Tone;
  /** A cost or a deduction is in brackets but is not a loss, so it is not red. */
  deduction?: boolean;
}

function StatementLine({ label, current, previous, text, tone = "plain", deduction }: LineProps) {
  const strong = tone === "subtotal" || tone === "final";
  const above = strong ? "border-t-2 border-neutral-700" : "";
  const shown = (cents: number) => text.amount(deduction ? -cents : cents);
  const color = (cents: number) => (deduction ? "text-neutral-900" : amountClass(cents));
  const double = tone === "final" ? "border-b-4 border-double border-neutral-700" : "";

  return (
    <tr className="break-inside-avoid">
      <th scope="row" className={cn(CELL, "text-start", strong ? "border-t-2 border-neutral-700 font-bold" : "font-normal", tone === "indent" && "ps-6")}>
        {label}
      </th>
      <td className={cn(NUM_CELL, above, double, strong && "font-bold", color(current))}>{shown(current)}</td>
      {previous !== null && (
        <td className={cn(NUM_CELL, above, double, strong ? "font-bold" : "text-neutral-700", color(previous))}>{shown(previous)}</td>
      )}
    </tr>
  );
}

/**
 * The Profit & Loss statement (spec D10 report 5), from sales to "Profit kept in
 * the business": income, cost of sales, gross profit, each operating cost on its
 * own line, net profit before the owner's drawings, the drawings, and the profit
 * kept. An optional second column shows the period it is compared with.
 */
export async function StatementTable({
  locale,
  text,
  statement,
  previous,
  operating,
  currentHeading,
  previousHeading,
  caption,
}: StatementTableProps) {
  const t = await getTranslations({ locale, namespace: "reports" });
  const before = <K extends keyof Statement>(key: K): number | null => (previous ? (previous[key] as number) : null);

  return (
    <ReportTable caption={caption}>
      <thead>
        <tr>
          <th scope="col" className={HEAD_CELL}>
            <span className="sr-only">{t("pnl.line")}</span>
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {currentHeading}
          </th>
          {previous && (
            <th scope="col" className={NUM_HEAD_CELL}>
              {previousHeading}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        <StatementLine text={text} label={t("pnl.sales")} current={statement.salesCents} previous={before("salesCents")} />
        <StatementLine text={text} label={t("pnl.otherIncome")} current={statement.otherIncomeCents} previous={before("otherIncomeCents")} />
        <StatementLine text={text} tone="subtotal" label={t("pnl.totalIncome")} current={statement.incomeCents} previous={before("incomeCents")} />

        <StatementLine text={text} deduction label={t("pnl.costOfSales")} current={statement.costOfSalesCents} previous={before("costOfSalesCents")} />
        <StatementLine
          text={text}
          tone="subtotal"
          label={t("pnl.grossProfit", { margin: statement.grossMarginPct === null ? "none" : text.percent(statement.grossMarginPct) })}
          current={statement.grossProfitCents}
          previous={before("grossProfitCents")}
        />

        <tr>
          <th scope="row" colSpan={previous ? 3 : 2} className={cn(CELL, "text-start font-medium")}>
            {t("pnl.operating")}
          </th>
        </tr>
        {operating.map((line) => (
          <StatementLine
            key={line.ref}
            text={text}
            tone="indent"
            deduction
            label={
              <>
                {text.categoryName(line)}
                {line.hidden && <HiddenTag>{t("doc.hiddenTag")}</HiddenTag>}
              </>
            }
            current={line.currentCents}
            previous={line.previousCents}
          />
        ))}
        <StatementLine text={text} tone="indent" deduction label={t("pnl.operatingTotal")} current={statement.operatingCents} previous={before("operatingCents")} />

        <StatementLine
          text={text}
          tone="subtotal"
          label={t("pnl.netBeforeDrawings")}
          current={statement.netBeforeDrawingsCents}
          previous={before("netBeforeDrawingsCents")}
        />
        <StatementLine text={text} deduction label={t("pnl.drawings")} current={statement.drawingsCents} previous={before("drawingsCents")} />
        <StatementLine text={text} tone="final" label={t("pnl.kept")} current={statement.keptCents} previous={before("keptCents")} />
      </tbody>
    </ReportTable>
  );
}
