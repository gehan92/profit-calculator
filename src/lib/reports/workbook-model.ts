import type { IsoDate } from "@/lib/dates";
import { hasReportDetails, type ReportDetails } from "./report-details";
import type { OperatingLine, ProductLine, Statement } from "./pro-report-model";
import type { CategoryLine, ExpenseReport, PeriodPoint } from "./report-model";
import type { Report } from "./report-types";
import type { ReportText } from "./report-text";

/**
 * The Excel version of a report (spec D10), described as plain sheets: columns, rows
 * and cells. No Excel library is used here, so the content can be tested; the
 * ExcelJS writer (`excel-maker.ts`) only draws what these sheets say.
 *
 * The workbook has a Summary sheet (the header details and the key figures), one
 * sheet per section of the report, and an Entries sheet. Money is kept as a number
 * (not as text), losses and costs are in brackets by the number format, and every
 * total is a `SUM` formula, so the accountant can work with the file.
 */

// ------------------------------------------------------------------------------------ cells

/** The result of a formula: money (cents), a percent such as 30.8, or a plain count. */
type FormulaOf = "money" | "percent" | "count";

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

/** An entry as the Entries sheet lists it. */
export interface WorkbookEntry {
  date: IsoDate;
  type: "income" | "expense";
  /** The category's name in the reader's language. */
  category: string;
  amountCents: number;
  note: string | null;
}

export interface WorkbookInput {
  report: Report;
  shop: { name: string; typeLabel: string; currency: string; details: ReportDetails };
  say: Say;
  text: ReportText;
  /** The report's name ("Profit & Loss") and the days it covers ("November 2026"), as printed under the title. */
  title: string;
  periodLabel: string;
  /** The ID printed in the footer ("R-7F3A91C2") and the moment it was made. */
  reportId: string | null;
  madeAt: string;
  entries: readonly WorkbookEntry[];
  /** There were more entries than the Entries sheet holds. */
  entriesCut: boolean;
}

// --------------------------------------------------------------------------------- a sheet

/** Column letter of a zero-based column: 0 → "A", 26 → "AA". */
export function columnLetter(index: number): string {
  let letters = "";
  for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) letters = String.fromCharCode(65 + (n % 26)) + letters;
  return letters;
}

const money = (cents: number): Cell => ({ kind: "money", cents });
const percent = (value: number | null): Cell => (value === null ? null : { kind: "percent", value });
const count = (value: number): Cell => ({ kind: "count", value });
const moneyFormula = (formula: string, cents: number): Cell => ({ kind: "formula", formula, as: "money", value: cents });
const percentFormula = (formula: string, value: number): Cell => ({ kind: "formula", formula, as: "percent", value });

/** A sheet being filled in; it keeps count of the Excel row numbers (row 1 is the header) so formulas can point at them. */
class Sheet {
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
function sumOf(column: number, first: number, last: number, cents: number): Cell {
  const letter = columnLetter(column);
  return moneyFormula(`SUM(${letter}${first}:${letter}${last})`, cents);
}

const sumOfCents = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

// ----------------------------------------------------------------------------- the sections

/** The Profit & Loss statement (also page 2 of the bank-ready report and a part of the year-end one). */
function statementSheet(
  say: Say,
  text: ReportText,
  input: {
    name: string;
    statement: Statement;
    operating: readonly OperatingLine[];
    previous: Statement | null;
    currentHeading: string;
    previousHeading: string | null;
  },
): SheetSpec {
  const { statement, previous, operating } = input;
  const columns: SheetColumn[] = [
    { header: say("columns.line"), width: 44 },
    { header: input.currentHeading, width: 18, numeric: true },
    ...(previous ? [{ header: input.previousHeading ?? "", width: 18, numeric: true }] : []),
  ];
  const sheet = new Sheet(input.name, columns);

  /** The two columns of the statement: the period, and the period it is compared with. */
  const sides = [
    { letter: "B", of: statement, line: (line: OperatingLine) => line.currentCents },
    ...(previous ? [{ letter: "C", of: previous, line: (line: OperatingLine) => line.previousCents ?? 0 }] : []),
  ];
  const row = (label: string, tone: RowTone, cell: (side: (typeof sides)[number]) => Cell): number =>
    sheet.add([label, ...sides.map(cell)], tone);

  const sales = row(say("statement.sales"), "plain", (side) => money(side.of.salesCents));
  const other = row(say("statement.otherIncome"), "plain", (side) => money(side.of.otherIncomeCents));
  const income = row(say("statement.totalIncome"), "total", (side) =>
    moneyFormula(`SUM(${side.letter}${sales}:${side.letter}${other})`, side.of.incomeCents),
  );

  // Costs are written as negative numbers, which the number format shows in brackets, like the printed report.
  const costOfSales = row(say("statement.costOfSales"), "plain", (side) => money(-side.of.costOfSalesCents));
  const gross = row(say("statement.grossProfit"), "total", (side) =>
    moneyFormula(`${side.letter}${income}+${side.letter}${costOfSales}`, side.of.grossProfitCents),
  );
  row(say("statement.grossMargin"), "plain", (side) =>
    percentFormula(`IF(${side.letter}${income}=0,0,${side.letter}${gross}/${side.letter}${income})`, side.of.grossMarginPct ?? 0),
  );

  sheet.add([say("statement.operating"), ...sides.map(() => null as Cell)], "section");
  const firstOperating = sheet.next;
  for (const line of operating) {
    const hidden = line.hidden ? ` (${say("statement.hiddenTag")})` : "";
    sheet.add([`${text.categoryName(line)}${hidden}`, ...sides.map((side) => money(-side.line(line)))]);
  }
  const lastOperating = sheet.next - 1;
  const operatingTotal = row(say("statement.operatingTotal"), "total", (side) =>
    moneyFormula(
      firstOperating > lastOperating ? "0" : `SUM(${side.letter}${firstOperating}:${side.letter}${lastOperating})`,
      -side.of.operatingCents,
    ),
  );

  const net = row(say("statement.netBeforeDrawings"), "total", (side) =>
    moneyFormula(`${side.letter}${gross}+${side.letter}${operatingTotal}`, side.of.netBeforeDrawingsCents),
  );
  const drawings = row(say("statement.drawings"), "plain", (side) => money(-side.of.drawingsCents));
  row(say("statement.kept"), "final", (side) => moneyFormula(`${side.letter}${net}+${side.letter}${drawings}`, side.of.keptCents));

  return sheet.spec();
}

/** Every month of a period: money in, all costs, the real profit and the days with records. */
function monthsSheet(say: Say, text: ReportText, months: readonly { month: string; incomeCents: number; expenseCents: number; profitCents: number; daysRecorded: number }[]): SheetSpec {
  const sheet = new Sheet(say("sheets.months"), [
    { header: say("columns.month"), width: 22 },
    { header: say("columns.moneyIn"), width: 16, numeric: true },
    { header: say("columns.moneyOutAll"), width: 16, numeric: true },
    { header: say("columns.realProfit"), width: 16, numeric: true },
    { header: say("columns.daysRecorded"), width: 14, numeric: true },
  ]);

  const first = sheet.next;
  for (const month of months) {
    const at = sheet.next;
    sheet.add([text.month(month.month), money(month.incomeCents), money(month.expenseCents), moneyFormula(`B${at}-C${at}`, month.profitCents), count(month.daysRecorded)]);
  }
  if (months.length > 0) {
    const last = sheet.next - 1;
    sheet.add(
      [
        say("total"),
        sumOf(1, first, last, sumOfCents(months.map((month) => month.incomeCents))),
        sumOf(2, first, last, sumOfCents(months.map((month) => month.expenseCents))),
        sumOf(3, first, last, sumOfCents(months.map((month) => month.profitCents))),
        { kind: "count", value: sumOfCents(months.map((month) => month.daysRecorded)) },
      ],
      "total",
    );
  }
  return sheet.spec();
}

/** A category's total; the Expense report's lines also carry the same category in the period before. */
type CostLine = CategoryLine & { previousCents?: number; changePct?: number | null };

/** Money out by category, biggest first, with an optional column for the period before. */
function costsSheet(say: Say, text: ReportText, lines: readonly CostLine[], before: Pick<ExpenseReport, "previousTotalCents" | "totalChangePct"> | null): SheetSpec {
  const sheet = new Sheet(say("sheets.moneyOut"), [
    { header: say("columns.category"), width: 30 },
    { header: say("columns.hidden"), width: 16 },
    { header: say("columns.amount"), width: 16, numeric: true },
    { header: say("columns.share"), width: 12, numeric: true },
    ...(before ? [{ header: say("columns.before"), width: 16, numeric: true }, { header: say("columns.change"), width: 12, numeric: true }] : []),
  ]);

  const first = sheet.next;
  for (const line of lines) {
    sheet.add([
      text.categoryName(line),
      line.hidden ? say("hiddenCost") : null,
      money(line.totalCents),
      percent(line.sharePct),
      ...(before ? [money(line.previousCents ?? 0), percent(line.changePct ?? null)] : []),
    ]);
  }

  if (lines.length > 0) {
    const last = sheet.next - 1;
    const total = sumOfCents(lines.map((line) => line.totalCents));
    const totalAt = sheet.next;
    sheet.add(
      [
        say("total"),
        null,
        sumOf(2, first, last, total),
        null,
        ...(before
          ? [
              sumOf(4, first, last, before.previousTotalCents),
              before.previousTotalCents > 0 && before.totalChangePct !== null
                ? percentFormula(`IF(E${totalAt}=0,0,(C${totalAt}-E${totalAt})/E${totalAt})`, before.totalChangePct)
                : null,
            ]
          : []),
      ],
      "total",
    );
  }
  return sheet.spec();
}

/** The products of a period: sold, sales, the estimated cost, profit and margin. */
function productsSheet(say: Say, name: string, lines: readonly ProductLine[]): SheetSpec {
  const sheet = new Sheet(name, [
    { header: say("columns.product"), width: 30 },
    { header: say("columns.productKind"), width: 14 },
    { header: say("columns.company"), width: 22 },
    { header: say("columns.quantity"), width: 12, numeric: true },
    { header: say("columns.sales"), width: 16, numeric: true },
    { header: say("columns.estCost"), width: 16, numeric: true },
    { header: say("columns.profit"), width: 16, numeric: true },
    { header: say("columns.margin"), width: 12, numeric: true },
    { header: say("columns.health"), width: 12 },
  ]);

  const first = sheet.next;
  for (const line of lines) {
    const at = sheet.next;
    sheet.add([
      line.name,
      say(line.kind === "company" ? "kinds.company" : "kinds.own"),
      line.companyName,
      count(line.quantity),
      money(line.salesCents),
      money(line.estCostCents),
      moneyFormula(`E${at}-F${at}`, line.profitCents),
      line.salesCents > 0 ? percentFormula(`G${at}/E${at}`, line.marginPct ?? 0) : null,
      say(`health.${line.health}`),
    ]);
  }

  if (lines.length > 0) {
    const last = sheet.next - 1;
    const at = sheet.next;
    const sales = sumOfCents(lines.map((line) => line.salesCents));
    const profit = sumOfCents(lines.map((line) => line.profitCents));
    sheet.add(
      [
        say("total"),
        null,
        null,
        { kind: "formula", formula: `SUM(D${first}:D${last})`, as: "count", value: sumOfCents(lines.map((line) => line.quantity)) },
        sumOf(4, first, last, sales),
        sumOf(5, first, last, sumOfCents(lines.map((line) => line.estCostCents))),
        sumOf(6, first, last, profit),
        sales > 0 ? percentFormula(`G${at}/E${at}`, (profit / sales) * 100) : null,
        null,
      ],
      "total",
    );
  }
  return sheet.spec();
}

/** The days of a month with money in, money out and profit. */
function daysSheet(say: Say, days: readonly PeriodPoint[]): SheetSpec {
  const sheet = new Sheet(say("sheets.days"), [
    { header: say("columns.date"), width: 14 },
    { header: say("columns.moneyIn"), width: 16, numeric: true },
    { header: say("columns.moneyOut"), width: 16, numeric: true },
    { header: say("columns.profit"), width: 16, numeric: true },
    { header: say("columns.realProfit"), width: 16, numeric: true },
  ]);

  const first = sheet.next;
  for (const day of days) {
    const at = sheet.next;
    sheet.add([
      { kind: "date", iso: day.date },
      money(day.incomeCents),
      money(day.expenseCents),
      moneyFormula(`B${at}-C${at}`, day.profitCents),
      money(day.realProfitCents),
    ]);
  }
  if (days.length > 0) {
    const last = sheet.next - 1;
    sheet.add(
      [
        say("total"),
        sumOf(1, first, last, sumOfCents(days.map((day) => day.incomeCents))),
        sumOf(2, first, last, sumOfCents(days.map((day) => day.expenseCents))),
        sumOf(3, first, last, sumOfCents(days.map((day) => day.profitCents))),
        sumOf(4, first, last, sumOfCents(days.map((day) => day.realProfitCents))),
      ],
      "total",
    );
  }
  return sheet.spec();
}

/** The real-profit walk: sales, profit before the hidden costs, each hidden cost, the real profit. */
function realProfitSheet(say: Say, text: ReportText, report: Extract<Report, { kind: "real_profit" }>): SheetSpec {
  const sheet = new Sheet(say("sheets.realProfit"), [
    { header: say("columns.line"), width: 44 },
    { header: say("columns.amount"), width: 18, numeric: true },
    { header: say("columns.percentOfSales"), width: 16, numeric: true },
  ]);

  const sales = sheet.add([say("realProfit.sales"), money(report.salesCents), null]);
  const cash = sheet.add([say("realProfit.cashProfit"), money(report.cashProfitCents), null], "total");
  sheet.add([say("realProfit.hiddenCosts"), null, null], "section");
  const first = sheet.next;
  for (const line of report.hiddenCosts) {
    sheet.add([text.categoryName(line), money(-line.amountCents), percent(line.percentOfSales)]);
  }
  const last = sheet.next - 1;
  const hidden = sheet.add(
    [say("realProfit.hiddenTotal"), moneyFormula(first > last ? "0" : `SUM(B${first}:B${last})`, -report.hiddenTotalCents), null],
    "total",
  );
  const real = sheet.next;
  sheet.add(
    [
      say("realProfit.realProfit"),
      moneyFormula(`B${cash}+B${hidden}`, report.realProfitCents),
      report.salesCents > 0 ? percentFormula(`IF(B${sales}=0,0,B${real}/B${sales})`, (report.realProfitCents / report.salesCents) * 100) : null,
    ],
    "final",
  );
  return sheet.spec();
}

/** Every entry of the period, oldest first (spec D10: "an Entries sheet"). */
function entriesSheet(say: Say, entries: readonly WorkbookEntry[], includeNotes: boolean, cut: boolean): SheetSpec {
  const sheet = new Sheet(
    say("sheets.entries"),
    [
      { header: say("columns.date"), width: 14 },
      { header: say("columns.type"), width: 14 },
      { header: say("columns.category"), width: 28 },
      { header: say("columns.amount"), width: 16, numeric: true },
      ...(includeNotes ? [{ header: say("columns.note"), width: 40 }] : []),
    ],
    true,
  );
  for (const entry of entries) {
    sheet.add([
      { kind: "date", iso: entry.date },
      say(entry.type === "income" ? "types.income" : "types.expense"),
      entry.category,
      money(entry.amountCents),
      ...(includeNotes ? [entry.note] : []),
    ]);
  }
  if (cut) sheet.add([say("entriesCut", { count: entries.length })], "note");
  return sheet.spec();
}

// ----------------------------------------------------------------------------- the summary

/** The key figures at the top of the Summary sheet, in the order the report tells them. */
function keyFigures(say: Say, report: Report): [string, Cell][] {
  switch (report.kind) {
    case "daily":
    case "monthly": {
      const { headline } = report;
      return [
        [say("figures.moneyIn"), money(headline.incomeCents)],
        [say("figures.moneyOut"), money(headline.expenseCents)],
        [say("figures.profit"), money(headline.profitCents)],
        [say("figures.hiddenCosts"), money(headline.hiddenCostCents)],
        [say("figures.realProfit"), money(headline.realProfitCents)],
      ];
    }
    case "expenses":
      return [
        [say("figures.totalCosts"), money(report.totalCents)],
        [say("figures.hiddenCosts"), money(report.hiddenTotalCents)],
        [say("figures.before"), money(report.previousTotalCents)],
      ];
    case "real_profit":
      return [
        [say("figures.sales"), money(report.salesCents)],
        [say("figures.profit"), money(report.cashProfitCents)],
        [say("figures.hiddenCosts"), money(report.hiddenTotalCents)],
        [say("figures.realProfit"), money(report.realProfitCents)],
      ];
    case "pnl":
      return [
        [say("figures.totalIncome"), money(report.current.incomeCents)],
        [say("figures.grossProfit"), money(report.current.grossProfitCents)],
        [say("figures.netBeforeDrawings"), money(report.current.netBeforeDrawingsCents)],
        [say("figures.kept"), money(report.current.keptCents)],
      ];
    case "products":
      return [
        [say("figures.productSales"), money(report.productSalesCents)],
        [say("figures.sales"), money(report.salesCents)],
        [say("figures.namedShare"), percent(report.namedSharePct)],
        [say("figures.products"), count(report.lines.length)],
      ];
    case "year_end":
      return [
        [say("figures.totalIncome"), money(report.statement.incomeCents)],
        [say("figures.grossProfit"), money(report.statement.grossProfitCents)],
        [say("figures.hiddenCosts"), money(report.hiddenTotalCents)],
        [say("figures.kept"), money(report.statement.keptCents)],
      ];
    case "bank":
      return [
        [say("figures.months"), count(report.months)],
        [say("figures.recordedMonths"), count(report.recordedMonths)],
        [say("figures.averageIncome"), money(report.averageIncomeCents)],
        [say("figures.averageRealProfit"), money(report.averageRealProfitCents)],
        [say("figures.margin"), percent(report.marginPct)],
        [say("figures.since"), { kind: "date", iso: report.startedOn }],
      ];
  }
}

function summarySheet(input: WorkbookInput): SheetSpec {
  const { say, shop, report } = input;
  const sheet = new Sheet(say("sheets.summary"), [
    { header: say("columns.item"), width: 34 },
    { header: say("columns.value"), width: 40 },
  ]);

  sheet.add([say("summary.shop"), shop.name]);
  sheet.add([say("summary.businessType"), shop.typeLabel]);
  if (hasReportDetails(shop.details)) {
    const { ownerName, address, phone, registrationNo } = shop.details;
    if (ownerName) sheet.add([say("summary.owner"), ownerName]);
    if (address) sheet.add([say("summary.address"), address.replace(/\s*\n\s*/g, ", ")]);
    if (phone) sheet.add([say("summary.phone"), phone]);
    if (registrationNo) sheet.add([say("summary.registration"), registrationNo]);
  }
  sheet.add([say("summary.report"), input.title]);
  sheet.add([say("summary.period"), input.periodLabel]);
  sheet.add([say("summary.currency"), shop.currency]);
  if (input.reportId) sheet.add([say("summary.reportId"), input.reportId]);
  sheet.add([say("summary.madeAt"), input.madeAt]);
  sheet.add([null, null]);

  sheet.add([say("summary.keyFigures"), null], "section");
  for (const [label, cell] of keyFigures(say, report)) sheet.add([label, cell]);
  sheet.add([null, null]);
  sheet.add([say("summary.source"), null], "note");
  return sheet.spec();
}

// ----------------------------------------------------------------------------- the workbook

/** Every sheet of a report's Excel file, in the order they appear: Summary, the sections, Entries. */
export function buildWorkbook(input: WorkbookInput): SheetSpec[] {
  const { say, text, report } = input;
  const sections = ((): SheetSpec[] => {
    switch (report.kind) {
      case "daily":
        return [costsSheet(say, text, report.expenses, null)];
      case "monthly":
        return [daysSheet(say, report.days), costsSheet(say, text, report.topCosts, null)];
      case "expenses":
        return [costsSheet(say, text, report.lines, report)];
      case "real_profit":
        return [realProfitSheet(say, text, report)];
      case "pnl":
        return [
          statementSheet(say, text, {
            name: say("sheets.statement"),
            statement: report.current,
            operating: report.operating,
            previous: report.previous,
            currentHeading: input.periodLabel,
            previousHeading: report.comparePeriod ? text.period(report.comparePeriod, (values) => say("range", values)) : null,
          }),
        ];
      case "products":
        return [productsSheet(say, say("sheets.products"), report.lines)];
      case "year_end":
        return [
          statementSheet(say, text, {
            name: say("sheets.statement"),
            statement: report.statement,
            operating: report.operating,
            previous: null,
            currentHeading: input.periodLabel,
            previousHeading: null,
          }),
          monthsSheet(say, text, report.months),
          costsSheet(say, text, report.expenses, null),
          productsSheet(say, say("sheets.products"), report.topProducts),
        ];
      case "bank":
        return [
          monthsSheet(say, text, report.monthRows),
          statementSheet(say, text, {
            name: say("sheets.statement"),
            statement: report.statement,
            operating: report.operating,
            previous: null,
            currentHeading: input.periodLabel,
            previousHeading: null,
          }),
          costsSheet(say, text, report.expenses, null),
        ];
    }
  })();

  return [summarySheet(input), ...sections, entriesSheet(say, input.entries, input.shop.details.includeNotes, input.entriesCut)];
}
