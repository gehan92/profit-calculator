import type { ProductLine } from "@/lib/reports/pro-report-model";
import type { ReportText } from "@/lib/reports/report-text";
import { amountClass } from "./report-parts";

/** A short list of products with their profit: "Best 5", "Lowest profit", "Sold at a loss". */
export function ProductList({ text, lines }: { text: ReportText; lines: readonly ProductLine[] }) {
  return (
    <ol className="space-y-1 text-sm text-neutral-900">
      {lines.map((line) => (
        <li key={line.id} className="flex items-baseline justify-between gap-3 break-inside-avoid">
          <span className="min-w-0 break-words">{line.name}</span>
          <span className={`money shrink-0 font-semibold whitespace-nowrap ${amountClass(line.profitCents)}`}>{text.amount(line.profitCents)}</span>
        </li>
      ))}
    </ol>
  );
}
