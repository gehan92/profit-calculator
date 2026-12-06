import { isStockKind } from "./report-kinds";
import type { ProReport } from "./pro-report-model";
import type { FreeReport } from "./report-model";
import type { StockReport } from "./stock-report-model";

/** Any of the 16 reports (8 money reports of spec D10, 8 stock reports of spec D11), built and ready to be drawn. */
export type Report = FreeReport | ProReport | StockReport;

/** True for the 8 stock reports, which are not made of the shop's money entries. */
export function isStockReport(report: Report): report is StockReport {
  return isStockKind(report.kind);
}
