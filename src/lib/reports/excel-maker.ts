import ExcelJS from "exceljs";
import type { Cell, RowTone, SheetSpec } from "./workbook-model";

/**
 * Writes the sheets of a report (`buildWorkbook`) into an .xlsx file with ExcelJS
 * (spec D10). Numbers stay numbers with the format `#,##0;(#,##0)` (a loss in brackets),
 * the header row is frozen, and every sheet is set up to print on A4, one page wide.
 */

const WHOLE_FORMAT = "#,##0;(#,##0)";
const CENTS_FORMAT = "#,##0.00;(#,##0.00)";
const PERCENT_FORMAT = "0.0%";
const DATE_FORMAT = "yyyy-mm-dd";
/** A4 in ExcelJS's page set-up. */
const A4 = 9;
/** Excel keeps a sheet name to 31 letters and refuses `\ / ? * [ ] :`. */
const SHEET_NAME_MAX = 31;

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE9ECEF" } };
const THIN: ExcelJS.Border = { style: "thin", color: { argb: "FF404040" } };
const DOUBLE: ExcelJS.Border = { style: "double", color: { argb: "FF404040" } };

/** A name Excel accepts, and not one used by another sheet of the same file. */
export function sheetName(wanted: string, taken: Set<string>): string {
  const base = wanted.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").trim().slice(0, SHEET_NAME_MAX) || "Sheet";
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) {
    const suffix = ` ${n}`;
    name = `${base.slice(0, SHEET_NAME_MAX - suffix.length)}${suffix}`;
  }
  taken.add(name.toLowerCase());
  return name;
}

/** Amounts with cents anywhere on a sheet show cents everywhere on it, so a column never mixes two looks. */
function showsCents(sheet: SheetSpec): boolean {
  return sheet.rows.some((row) =>
    row.cells.some((cell) => cell !== null && typeof cell === "object" && (cell.kind === "money" || (cell.kind === "formula" && cell.as === "money")) && moneyCents(cell) % 100 !== 0),
  );
}

function moneyCents(cell: Cell): number {
  if (cell === null || typeof cell !== "object") return 0;
  if (cell.kind === "money") return cell.cents;
  if (cell.kind === "formula" && cell.as === "money") return cell.value;
  return 0;
}

function writeCell(target: ExcelJS.Cell, cell: Cell, moneyFormat: string): void {
  if (cell === null) return;
  if (typeof cell === "string") {
    target.value = cell;
    return;
  }
  switch (cell.kind) {
    case "money":
      target.value = cell.cents / 100;
      target.numFmt = moneyFormat;
      return;
    case "percent":
      target.value = cell.value / 100;
      target.numFmt = PERCENT_FORMAT;
      return;
    case "count":
      target.value = cell.value;
      target.numFmt = Number.isInteger(cell.value) ? "#,##0" : "#,##0.###";
      return;
    case "date":
      target.value = new Date(`${cell.iso}T00:00:00Z`);
      target.numFmt = DATE_FORMAT;
      return;
    case "formula":
      target.value = { formula: cell.formula, result: cell.as === "count" ? cell.value : cell.value / 100 };
      target.numFmt = cell.as === "money" ? moneyFormat : cell.as === "percent" ? PERCENT_FORMAT : "#,##0.###";
      return;
  }
}

function styleRow(row: ExcelJS.Row, columns: number, tone: RowTone): void {
  if (tone === "plain") return;
  for (let column = 1; column <= columns; column++) {
    const cell = row.getCell(column);
    if (tone === "note") {
      cell.font = { italic: true, color: { argb: "FF595959" } };
      continue;
    }
    cell.font = { bold: true };
    if (tone === "total" || tone === "final") cell.border = { top: THIN, ...(tone === "final" ? { bottom: DOUBLE } : {}) };
  }
}

export interface WorkbookMeta {
  title: string;
  /** When the report was made. */
  madeAt: Date;
}

/** Turns the sheets into the bytes of an .xlsx file. */
export async function makeWorkbookFile(sheets: readonly SheetSpec[], meta: WorkbookMeta): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Profit Calculator";
  workbook.title = meta.title;
  workbook.created = meta.madeAt;
  workbook.modified = meta.madeAt;

  const taken = new Set<string>();
  for (const spec of sheets) {
    const columnCount = spec.columns.length;
    const sheet = workbook.addWorksheet(sheetName(spec.name, taken), {
      views: [{ state: "frozen", ySplit: 1 }],
      pageSetup: {
        paperSize: A4,
        orientation: columnCount > 5 ? "landscape" : "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: "1:1",
      },
    });
    const moneyFormat = showsCents(spec) ? CENTS_FORMAT : WHOLE_FORMAT;

    sheet.columns = spec.columns.map((column) => ({ width: column.width }));
    const header = sheet.getRow(1);
    spec.columns.forEach((column, index) => {
      const cell = header.getCell(index + 1);
      cell.value = column.header;
      cell.font = { bold: true };
      cell.fill = HEADER_FILL;
      cell.border = { bottom: THIN };
      cell.alignment = { horizontal: column.numeric ? "right" : "left", vertical: "middle", wrapText: true };
    });

    spec.rows.forEach((row, index) => {
      const target = sheet.getRow(index + 2);
      row.cells.forEach((cell, column) => {
        const written = target.getCell(column + 1);
        writeCell(written, cell, moneyFormat);
        written.alignment = { horizontal: spec.columns[column]?.numeric ? "right" : "left", vertical: "top" };
      });
      styleRow(target, columnCount, row.tone);
    });

    if (spec.filter) sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnCount } };
  }

  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
