import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/config";
import type { ProductLine } from "@/lib/reports/pro-report-model";
import type { ReportText } from "@/lib/reports/report-text";
import { cn } from "@/lib/utils";
import { CELL, HEAD_CELL, NUM_CELL, NUM_HEAD_CELL, ReportTable, amountClass } from "./report-parts";

interface ProductTableProps {
  locale: AppLocale;
  text: ReportText;
  lines: readonly ProductLine[];
  caption: string;
}

/** The "Low" and "Loss" tags of spec D1.1: a product with a thin margin, and one that lost money. */
function HealthTag({ health, label }: { health: ProductLine["health"]; label: string }) {
  return (
    <span
      className={cn(
        "ms-2 rounded border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
        health === "loss" ? "border-red-700 bg-red-50 text-red-800" : "border-neutral-500 text-neutral-700",
      )}
    >
      {label}
    </span>
  );
}

/**
 * One row for each product that sold: what it is (own or from a company), how
 * many were sold, the sales, the cost estimated from today's cost price, the
 * profit and the margin. A thin margin is tagged "Low" and a loss "Loss".
 */
export async function ProductTable({ locale, text, lines, caption }: ProductTableProps) {
  const t = await getTranslations({ locale, namespace: "reports" });

  return (
    <ReportTable caption={caption}>
      <thead>
        <tr>
          <th scope="col" className={HEAD_CELL}>
            {t("products.product")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("products.sold")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("products.sales")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("products.cost")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("products.profit")}
          </th>
          <th scope="col" className={NUM_HEAD_CELL}>
            {t("products.margin")}
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.id} className="break-inside-avoid">
            <td className={CELL}>
              <span className="font-medium break-words">{line.name}</span>
              {line.health !== "ok" && <HealthTag health={line.health} label={t(`products.${line.health}`)} />}
              <span className="block text-xs text-neutral-600">
                {line.companyName ? t("products.fromCompany", { company: line.companyName }) : t("products.own")}
              </span>
            </td>
            <td className={NUM_CELL}>{text.quantity(line.quantity)}</td>
            <td className={NUM_CELL}>{text.amount(line.salesCents)}</td>
            <td className={NUM_CELL}>{text.amount(line.estCostCents)}</td>
            <td className={cn(NUM_CELL, amountClass(line.profitCents))}>{text.amount(line.profitCents)}</td>
            <td className={cn(NUM_CELL, amountClass(line.profitCents))}>{line.marginPct === null ? "–" : text.percent(line.marginPct)}</td>
          </tr>
        ))}
      </tbody>
    </ReportTable>
  );
}
