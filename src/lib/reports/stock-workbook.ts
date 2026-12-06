import type { ReportText } from "./report-text";
import type { StockReport } from "./stock-report-model";
import { count, money, moneyFormula, percent, percentFormula, Sheet, sumOf, sumOfCents, type Cell, type Say, type SheetSpec } from "./workbook-sheet";

/**
 * The Excel version of the 8 stock reports (spec D11), as plain sheets like the money reports:
 * money is a number, a loss is negative (shown in brackets), and every total is a `SUM` formula.
 * The words are in `reports.excel.stock.*` of the messages.
 */

/** The key figures at the top of the Summary sheet. */
export function stockKeyFigures(say: Say, report: StockReport): [string, Cell][] {
  const f = (key: string) => say(`stock.figures.${key}`);
  switch (report.kind) {
    case "stock_on_hand":
      return [
        [f("totalValue"), money(report.totalValueCents)],
        [f("products"), count(report.lines.length)],
        [f("asOf"), { kind: "date", iso: report.asOf }],
      ];
    case "stock_movement":
      return [
        [f("received"), money(report.receivedCents)],
        [f("soldCost"), money(report.soldCostCents)],
        [f("soldFor"), money(report.soldCents)],
        [f("losses"), money(report.lossesCents)],
        [f("lines"), count(report.lines.length)],
      ];
    case "stock_purchases":
      return [
        [f("bought"), money(report.totalCents)],
        [f("paid"), money(report.paidCents)],
        [f("owed"), money(report.owedCents)],
        [f("loads"), count(report.lines.length)],
        [f("suppliers"), count(report.suppliers.filter((supplier) => supplier.supplierId !== null).length)],
      ];
    case "stock_batch_profit":
      return [
        [f("sales"), money(report.salesCents)],
        [f("cost"), money(report.costCents)],
        [f("profit"), money(report.profitCents)],
        [f("margin"), percent(report.marginPct)],
      ];
    case "stock_slow":
      return [
        [f("stuck"), money(report.stuckCents)],
        [f("products"), count(report.lines.length)],
        [f("days"), count(report.days)],
      ];
    case "stock_expiry":
      return [
        [f("expiredValue"), money(report.expiredCents)],
        [f("soonValue"), money(report.soonCents)],
        [f("expiredBatches"), count(report.expired.length)],
        [f("soonBatches"), count(report.soon.length)],
      ];
    case "stock_losses":
      return [
        [f("totalLoss"), money(report.totalLossCents)],
        [f("lines"), count(report.lines.length)],
      ];
    case "stock_count":
      return [
        [f("difference"), money(report.differenceCents)],
        [f("batches"), count(report.lines.length)],
      ];
  }
}

/** The sheets after the Summary sheet. */
export function stockSheets(say: Say, text: ReportText, report: StockReport, labels: StockLabels): SheetSpec[] {
  switch (report.kind) {
    case "stock_on_hand":
      return [onHandSheet(say, text, report)];
    case "stock_movement":
      return [movementSheet(say, text, report, labels)];
    case "stock_purchases":
      return [purchasesSheet(say, text, report), suppliersSheet(say, report)];
    case "stock_batch_profit":
      return [batchProfitSheet(say, text, report)];
    case "stock_slow":
      return [slowSheet(say, text, report)];
    case "stock_expiry":
      return [expirySheet(say, text, report)];
    case "stock_losses":
      return [lossesSheet(say, text, report, labels), lossReasonsSheet(say, report, labels)];
    case "stock_count":
      return [countSheet(say, text, report, labels)];
  }
}

/** Words the sheets need in the reader's language: the kind, reason and person names. */
export interface StockLabels {
  kind: (kind: string) => string;
  reason: (reason: string) => string;
  person: (person: "owner" | "staff" | null) => string;
}

const c = (say: Say, key: string) => say(`stock.columns.${key}`);

function onHandSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_on_hand" }>): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.onHand"), [
    { header: c(say, "product"), width: 32 },
    { header: c(say, "quantity"), width: 20 },
    { header: c(say, "value"), width: 18, numeric: true },
    { header: c(say, "share"), width: 12, numeric: true },
  ]);
  const first = sheet.next;
  for (const line of report.lines) {
    const at = sheet.next;
    sheet.add([line.name, text.stock(line), money(line.valueCents), report.totalValueCents > 0 ? percentFormula(`C${at}/C${first + report.lines.length}`, line.sharePct) : null]);
  }
  if (report.lines.length > 0) sheet.add([say("total"), null, sumOf(2, first, sheet.next - 1, report.totalValueCents), null], "total");
  return sheet.spec();
}

function movementSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_movement" }>, labels: StockLabels): SheetSpec {
  const sheet = new Sheet(
    say("stock.sheets.movement"),
    [
      { header: c(say, "number"), width: 8 },
      { header: c(say, "date"), width: 14 },
      { header: c(say, "product"), width: 30 },
      { header: c(say, "kind"), width: 16 },
      { header: c(say, "reason"), width: 18 },
      { header: c(say, "quantity"), width: 18 },
      { header: c(say, "value"), width: 16, numeric: true },
      { header: c(say, "soldFor"), width: 16, numeric: true },
      { header: c(say, "supplier"), width: 22 },
      { header: c(say, "bill"), width: 14 },
      { header: c(say, "note"), width: 30 },
    ],
    true,
  );
  for (const line of report.lines) {
    sheet.add([
      count(line.id),
      { kind: "date", iso: line.date },
      line.productName,
      labels.kind(line.kind),
      line.reason ? labels.reason(line.reason) : null,
      text.stockChange(line),
      money(line.valueCents),
      line.soldCents === null ? null : money(line.soldCents),
      line.supplierName,
      line.billNo,
      line.note,
    ]);
  }
  return sheet.spec();
}

function purchasesSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_purchases" }>): SheetSpec {
  const sheet = new Sheet(
    say("stock.sheets.purchases"),
    [
      { header: c(say, "date"), width: 14 },
      { header: c(say, "product"), width: 30 },
      { header: c(say, "quantity"), width: 16 },
      { header: c(say, "costEach"), width: 16, numeric: true },
      { header: c(say, "total"), width: 16, numeric: true },
      { header: c(say, "paid"), width: 16, numeric: true },
      { header: c(say, "owed"), width: 16, numeric: true },
      { header: c(say, "supplier"), width: 24 },
      { header: c(say, "bill"), width: 14 },
    ],
    true,
  );
  const first = sheet.next;
  for (const line of report.lines) {
    const at = sheet.next;
    sheet.add([
      { kind: "date", iso: line.date },
      line.productName,
      text.stock({ qty: line.qty, loose: 0, unit: line.unit, looseUnit: null }),
      money(line.unitCostCents),
      money(line.totalCents),
      money(line.paidCents),
      moneyFormula(`MAX(0,E${at}-F${at})`, line.owedCents),
      line.supplierName,
      line.billNo,
    ]);
  }
  if (report.lines.length > 0) {
    const last = sheet.next - 1;
    sheet.add(
      [say("total"), null, null, null, sumOf(4, first, last, report.totalCents), sumOf(5, first, last, report.paidCents), sumOf(6, first, last, report.owedCents), null, null],
      "total",
    );
  }
  return sheet.spec();
}

function suppliersSheet(say: Say, report: Extract<StockReport, { kind: "stock_purchases" }>): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.suppliers"), [
    { header: c(say, "supplier"), width: 30 },
    { header: c(say, "loads"), width: 10, numeric: true },
    { header: c(say, "total"), width: 16, numeric: true },
    { header: c(say, "paid"), width: 16, numeric: true },
    { header: c(say, "owed"), width: 16, numeric: true },
  ]);
  const first = sheet.next;
  for (const supplier of report.suppliers) {
    sheet.add([supplier.name ?? say("stock.noSupplier"), count(supplier.loads), money(supplier.totalCents), money(supplier.paidCents), money(supplier.owedCents)]);
  }
  if (report.suppliers.length > 0) {
    const last = sheet.next - 1;
    sheet.add(
      [
        say("total"),
        { kind: "formula", formula: `SUM(B${first}:B${last})`, as: "count", value: sumOfCents(report.suppliers.map((supplier) => supplier.loads)) },
        sumOf(2, first, last, report.totalCents),
        sumOf(3, first, last, report.paidCents),
        sumOf(4, first, last, report.owedCents),
      ],
      "total",
    );
  }
  return sheet.spec();
}

function batchProfitSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_batch_profit" }>): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.batchProfit"), [
    { header: c(say, "product"), width: 30 },
    { header: c(say, "received"), width: 14 },
    { header: c(say, "sold"), width: 18 },
    { header: c(say, "sales"), width: 16, numeric: true },
    { header: c(say, "cost"), width: 16, numeric: true },
    { header: c(say, "profit"), width: 16, numeric: true },
    { header: c(say, "margin"), width: 12, numeric: true },
  ]);
  const first = sheet.next;
  for (const line of report.lines) {
    const at = sheet.next;
    sheet.add([
      line.productName,
      { kind: "date", iso: line.receivedOn },
      text.stock({ qty: line.packsSold, loose: line.looseSold, unit: line.unit, looseUnit: line.looseUnit }),
      money(line.salesCents),
      money(line.costCents),
      moneyFormula(`D${at}-E${at}`, line.profitCents),
      line.marginPct === null ? null : percentFormula(`IF(D${at}=0,0,F${at}/D${at})`, line.marginPct),
    ]);
  }
  if (report.lines.length > 0) {
    const last = sheet.next - 1;
    const at = sheet.next;
    sheet.add(
      [
        say("total"),
        null,
        null,
        sumOf(3, first, last, report.salesCents),
        sumOf(4, first, last, report.costCents),
        sumOf(5, first, last, report.profitCents),
        report.marginPct === null ? null : percentFormula(`IF(D${at}=0,0,F${at}/D${at})`, report.marginPct),
      ],
      "total",
    );
  }
  return sheet.spec();
}

function slowSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_slow" }>): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.slow"), [
    { header: c(say, "product"), width: 32 },
    { header: c(say, "quantity"), width: 20 },
    { header: c(say, "value"), width: 18, numeric: true },
    { header: c(say, "lastSold"), width: 16 },
    { header: c(say, "daysSince"), width: 14, numeric: true },
  ]);
  const first = sheet.next;
  for (const line of report.lines) {
    sheet.add([
      line.name,
      text.stock(line),
      money(line.valueCents),
      line.lastSold === null ? say("stock.neverSold") : { kind: "date", iso: line.lastSold },
      line.daysSince === null ? null : count(line.daysSince),
    ]);
  }
  if (report.lines.length > 0) sheet.add([say("total"), null, sumOf(2, first, sheet.next - 1, report.stuckCents), null, null], "total");
  return sheet.spec();
}

function expirySheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_expiry" }>): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.expiry"), [
    { header: c(say, "status"), width: 16 },
    { header: c(say, "product"), width: 30 },
    { header: c(say, "expires"), width: 14 },
    { header: c(say, "daysLeft"), width: 12, numeric: true },
    { header: c(say, "quantity"), width: 20 },
    { header: c(say, "value"), width: 18, numeric: true },
  ]);
  const first = sheet.next;
  for (const [status, lines] of [["expired", report.expired], ["soon", report.soon]] as const) {
    for (const line of lines) {
      sheet.add([say(`stock.status.${status}`), line.productName, { kind: "date", iso: line.expiryDate }, count(line.daysLeft), text.stock(line), money(line.valueCents)]);
    }
  }
  if (report.expired.length + report.soon.length > 0) {
    sheet.add([say("total"), null, null, null, null, sumOf(5, first, sheet.next - 1, report.expiredCents + report.soonCents)], "total");
  }
  return sheet.spec();
}

function lossesSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_losses" }>, labels: StockLabels): SheetSpec {
  const sheet = new Sheet(
    say("stock.sheets.losses"),
    [
      { header: c(say, "date"), width: 14 },
      { header: c(say, "product"), width: 30 },
      { header: c(say, "reason"), width: 20 },
      { header: c(say, "quantity"), width: 18 },
      { header: c(say, "value"), width: 16, numeric: true },
      { header: c(say, "by"), width: 14 },
      { header: c(say, "note"), width: 30 },
    ],
    true,
  );
  const first = sheet.next;
  for (const line of report.lines) {
    sheet.add([{ kind: "date", iso: line.date }, line.productName, labels.reason(line.reason), text.stockChange(line), money(line.valueCents), labels.person(line.by), line.note]);
  }
  if (report.lines.length > 0) sheet.add([say("total"), null, null, null, sumOf(4, first, sheet.next - 1, -report.totalLossCents), null, null], "total");
  return sheet.spec();
}

function lossReasonsSheet(say: Say, report: Extract<StockReport, { kind: "stock_losses" }>, labels: StockLabels): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.byReason"), [
    { header: c(say, "reason"), width: 28 },
    { header: c(say, "lines"), width: 10, numeric: true },
    { header: c(say, "lost"), width: 18, numeric: true },
  ]);
  const first = sheet.next;
  for (const reason of report.byReason) sheet.add([labels.reason(reason.reason), count(reason.lines), money(reason.lossCents)]);
  if (report.byReason.length > 0) {
    const last = sheet.next - 1;
    sheet.add(
      [
        say("total"),
        { kind: "formula", formula: `SUM(B${first}:B${last})`, as: "count", value: sumOfCents(report.byReason.map((reason) => reason.lines)) },
        sumOf(2, first, last, report.totalLossCents),
      ],
      "total",
    );
  }
  return sheet.spec();
}

function countSheet(say: Say, text: ReportText, report: Extract<StockReport, { kind: "stock_count" }>, labels: StockLabels): SheetSpec {
  const sheet = new Sheet(say("stock.sheets.count"), [
    { header: c(say, "product"), width: 30 },
    { header: c(say, "received"), width: 14 },
    { header: c(say, "system"), width: 20 },
    { header: c(say, "counted"), width: 20 },
    { header: c(say, "difference"), width: 18 },
    { header: c(say, "value"), width: 16, numeric: true },
    { header: c(say, "by"), width: 14 },
  ]);
  const first = sheet.next;
  for (const line of report.lines) {
    const units = { unit: line.unit, looseUnit: line.looseUnit };
    sheet.add([
      line.productName,
      { kind: "date", iso: line.receivedOn },
      text.stock({ ...line.system, ...units }),
      text.stock({ ...line.counted, ...units }),
      text.stockChange({ ...line.difference, ...units }),
      money(line.valueCents),
      labels.person(line.by),
    ]);
  }
  if (report.lines.length > 0) sheet.add([say("total"), null, null, null, null, sumOf(5, first, sheet.next - 1, report.differenceCents), null], "total");
  return sheet.spec();
}
