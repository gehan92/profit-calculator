import type { ProReport } from "./pro-report-model";
import type { FreeReport } from "./report-model";

/** Any of the 8 reports of spec D10, built and ready to be drawn. */
export type Report = FreeReport | ProReport;
