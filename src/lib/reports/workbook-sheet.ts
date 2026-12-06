import type { IsoDate } from "@/lib/dates";

/**
 * The building blocks of an Excel file described as plain sheets (spec D10, D11): cells, rows, a
 * sheet being filled in, and the translated texts. No Excel library is used here, so the content
 * can be tested; the ExcelJS writer (`excel-maker.ts`) only draws what these sheets say.
 */

// ------------------------------------------------------------------------------------ cells

/** The result of a formula: money (cents), a percent such as 30.8, or a plain count. */
export type FormulaOf = "money" | "percent" | "count";

export type Cell =
  | string
  | null
  | { kind: "money"; cents: number }
  /** A percent such as 22.7 (the sheet shows it as 22.7%). */
  | { kind: "percent"; value: number }
  | { kind: "count"; value: number }
  | { kind: "date"; iso: IsoDate }
  /** `formula` is written without "="; `value` is its result (cents, or a percent), so viewers that do not recalculate still show it. */
  | { kind: "formula"; formula: string; as: FormulaOf; value: number };

/** How a row is drawn: a total has a line above it, the last line of a statement a double line under it. */
export type RowTone = "plain" | "total" | "final" | "section" | "note";

export interface SheetColumn {
  header: string;
  width: number;
  /** Numbers and amounts are written from the right. */
  numeric?: boolean;
}

export interface SheetRow {
  cells: Cell[];
  tone: RowTone;
}

export interface SheetSpec {
  name: string;
  columns: SheetColumn[];
  rows: SheetRow[];
  /** Add filter arrows to the header row (the Entries sheet). */
  filter?: boolean;
}

/** The translated texts of the Excel file: `reports.excel.<key>` in the messages. */
export type Say = (key: string, values?: Record<string, string | number>) => string;

// --------------------------------------------------------------------------------- a sheet

/** Column letter of a zero-based column: 0 → "A", 26 → "AA". */
export function columnLetter(index: number): string {
  let letters = "";
  for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) letters = String.fromCharCode(65 + (n % 26)) + letters;
  return letters;
}

export const money = (cents: number): Cell => ({ kind: "money", cents });
export const percent = (value: number | null): Cell => (value === null ? null : { kind: "percent", value });
export const count = (value: number): Cell => ({ kind: "count", value });
export const moneyFormula = (formula: string, cents: number): Cell => ({ kind: "formula", formula, as: "money", value: cents });
export const percentFormula = (formula: string, value: number): Cell => ({ kind: "formula", formula, as: "percent", value });

/** A sheet being filled in; it keeps count of the Excel row numbers (row 1 is the header) so formulas can point at them. */
export class Sheet {
  private readonly rows: SheetRow[] = [];

  constructor(
    private readonly name: string,
    private readonly columns: SheetColumn[],
    private readonly filter = false,
  ) {}

  /** The Excel row number the next row gets. */
  get next(): number {
    return this.rows.length + 2;
  }

  get isEmpty(): boolean {
    return this.rows.length === 0;
  }

  /** Adds a row and gives back its Excel row number. */
  add(cells: Cell[], tone: RowTone = "plain"): number {
    const row = this.next;
    this.rows.push({ cells, tone });
    return row;
  }

  spec(): SheetSpec {
    return { name: this.name, columns: this.columns, rows: this.rows, ...(this.filter ? { filter: true } : {}) };
  }
}

/** The result of `SUM(B2:B9)`: the total of those rows' amounts in one column. */
export function sumOf(column: number, first: number, last: number, cents: number): Cell {
  const letter = columnLetter(column);
  return moneyFormula(`SUM(${letter}${first}:${letter}${last})`, cents);
}

export const sumOfCents = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

