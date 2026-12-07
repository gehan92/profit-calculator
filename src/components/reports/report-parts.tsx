import type { ReactNode } from "react";
import { isLoss } from "@/lib/reports/report-format";
import { cn } from "@/lib/utils";

/**
 * The small parts every report is made of. A report is drawn like a sheet of
 * paper (white, dark ink) in both the light and the dark app theme, because it
 * is also printed and turned into a PDF.
 */

/** A titled block of a report. */
export function ReportSection({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("break-inside-avoid space-y-2", className)}>
      <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
      {children}
    </section>
  );
}

/** The colour of an amount: red for a loss, plain otherwise. */
export function amountClass(cents: number): string {
  return isLoss(cents) ? "text-loss" : "text-neutral-900";
}

/** One headline figure: a label, a big number, and a small line under it. */
export function Figure({
  label,
  value,
  cents,
  note,
  strong,
}: {
  label: string;
  value: string;
  /** The amount behind `value`, so a loss is drawn red. */
  cents?: number;
  note?: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-neutral-300 p-3">
      <p className="text-sm text-neutral-600">{label}</p>
      <p
        className={cn(
          "money mt-1 text-xl font-semibold break-words sm:text-2xl",
          strong && "text-2xl sm:text-3xl",
          cents !== undefined ? amountClass(cents) : "text-neutral-900",
        )}
      >
        {value}
      </p>
      {note && <p className="mt-1 text-sm text-neutral-600">{note}</p>}
    </div>
  );
}

/** A table that follows the report rules: numbers on the right, a line above the totals. */
export function ReportTable({
  caption,
  children,
}: {
  /** Read by screen readers only. */
  caption: string;
  children: ReactNode;
}) {
  return (
    // A container, so a table can fold columns by the room it has (a phone), not by the screen (print keeps them all).
    <div className="@container overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export const HEAD_CELL = "border-b border-neutral-400 px-2 @max-[24rem]:px-1 py-1.5 text-start font-semibold text-neutral-700";
export const NUM_HEAD_CELL = "border-b border-neutral-400 px-2 @max-[24rem]:px-1 py-1.5 text-end font-semibold text-neutral-700";
export const CELL = "border-b border-neutral-200 px-2 @max-[24rem]:px-1 py-1.5 align-top text-neutral-900";
export const NUM_CELL = "money border-b border-neutral-200 px-2 @max-[24rem]:px-1 py-1.5 text-end align-top whitespace-nowrap";

/** A bar that shows a share of the whole; its width is also written as a number next to it. */
export function ShareBar({ pct, hidden }: { pct: number; hidden?: boolean }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <span aria-hidden="true" className="block h-2 w-full overflow-hidden rounded-full bg-neutral-200 print:border print:border-neutral-300">
      <span
        className={cn("block h-full rounded-full", hidden ? "bg-neutral-500" : "bg-neutral-800")}
        style={{ width: `${width}%`, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
      />
    </span>
  );
}

/** The small tag that marks a hidden cost. */
export function HiddenTag({ children }: { children: ReactNode }) {
  return (
    <>
      {/* Lets the tag drop to its own line: a long Tamil name and tag must not push the figures off a phone. */}
      <wbr />
      <span className="ms-2 rounded border border-neutral-500 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-neutral-700">
        {children}
      </span>
    </>
  );
}
