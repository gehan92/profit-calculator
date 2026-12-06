import { CsvDocument } from "@/lib/csv";
import type { IsoDate } from "@/lib/dates";
import { Money } from "@/lib/money";
import type { StockMovement } from "./stock";

/** The column titles and names of the History export, already in the person's language. */
export interface HistoryCsvText {
  columns: {
    number: string;
    date: string;
    product: string;
    type: string;
    reason: string;
    packs: string;
    loose: string;
    value: string;
    amount: string;
    supplier: string;
    bill: string;
    note: string;
    correction: string;
  };
  kind: (kind: StockMovement["kind"]) => string;
  reason: (reason: NonNullable<StockMovement["reason"]>) => string;
  /** A date as the person likes to read it (their date format on the Account page). */
  date: (date: IsoDate) => string;
}

/** A quantity written as a plain number ("-2.5"), so a spreadsheet adds it up. */
function quantityCell(value: number) {
  return CsvDocument.number(String(Math.round(value * 1000) / 1000));
}

/**
 * The stock history as a spreadsheet file (spec D11 "exports to Excel or CSV with the same
 * filters"): one row per history line, newest first, money as a decimal number, quantities as
 * numbers. Text typed by a person (notes, bill numbers) cannot run as a spreadsheet formula.
 */
export function buildHistoryCsv(
  movements: readonly StockMovement[],
  context: { currency: string; productNames: ReadonlyMap<string, string>; supplierNames: ReadonlyMap<string, string>; text: HistoryCsvText },
): string {
  const { text, currency } = context;
  const { columns } = text;
  const document = new CsvDocument().addRow([
    columns.number,
    columns.date,
    columns.product,
    columns.type,
    columns.reason,
    columns.packs,
    columns.loose,
    columns.value,
    columns.amount,
    columns.supplier,
    columns.bill,
    columns.note,
    columns.correction,
  ]);

  for (const movement of movements) {
    document.addRow([
      CsvDocument.number(String(movement.id)),
      text.date(movement.happenedOn),
      context.productNames.get(movement.productId) ?? "",
      text.kind(movement.kind),
      movement.reason ? text.reason(movement.reason) : "",
      quantityCell(movement.qty),
      quantityCell(movement.looseQty),
      CsvDocument.number(Money.fromCents(movement.valueCents, currency).toDecimalString()),
      movement.amountCents === null ? "" : CsvDocument.number(Money.fromCents(movement.amountCents, currency).toDecimalString()),
      movement.supplierId ? (context.supplierNames.get(movement.supplierId) ?? "") : "",
      movement.billNo ?? "",
      movement.note ?? "",
      movement.correctsId === null ? "" : CsvDocument.number(String(movement.correctsId)),
    ]);
  }
  return document.toString();
}
