import { NextResponse, type NextRequest } from "next/server";
import { makeReportExcel } from "@/lib/reports/excel-report";
import { openReportDownload } from "@/lib/reports/report-download";
import { recordReportMade } from "@/lib/reports/report-export";
import { periodFileLabel, reportFileName } from "@/lib/reports/report-format";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * GET /[locale]/dashboard/reports/[kind]/xlsx — a report as an Excel file (spec D10,
 * Pro): Owner and Viewer, when Excel downloads are switched On and the shop is on
 * Pro. The server writes down the report (its ID is on the Summary sheet) and builds
 * the file from the same numbers as the screen and the PDF. Staff, a switched-off
 * report and a shop that is not on Pro get a 404; asking too often gets a 429.
 */
export async function GET(request: NextRequest, context: RouteContext<"/[locale]/dashboard/reports/[kind]/xlsx">) {
  const gate = await openReportDownload(request, await context.params, "xlsx");
  if (!gate.ok) return gate.response;
  const download = gate.download;
  const { locale, business, db, request: parsed, facts } = download;

  try {
    const made = await recordReportMade({ db, business, request: parsed, facts, format: "xlsx", language: locale });
    const { bytes, fileTitle } = await makeReportExcel(download, made);

    const fileName = reportFileName({
      shop: business.name,
      title: fileTitle,
      period: periodFileLabel(parsed.period),
      extension: "xlsx",
    });
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": XLSX_TYPE,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        // A report holds a shop's own figures: never kept by a shared cache.
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Excel report failed", error);
    return new NextResponse(null, { status: 500 });
  }
}
