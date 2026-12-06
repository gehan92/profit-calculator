import { NextResponse, type NextRequest } from "next/server";
import { makePdf, PdfError } from "@/lib/reports/pdf-maker";
import { openReportDownload } from "@/lib/reports/report-download";
import { recordReportMade } from "@/lib/reports/report-export";
import { periodFileLabel, reportFileName } from "@/lib/reports/report-format";
import { REPORT_KIND_INFO } from "@/lib/reports/report-kinds";
import { reportQuery } from "@/lib/reports/report-params";

/** Making a PDF starts a browser, which takes a few seconds on a cold server. */
export const maxDuration = 60;

/**
 * GET /[locale]/dashboard/reports/[kind]/pdf — a report as a PDF in the language
 * of the address (spec D10): Owner and Viewer, when the report and PDF downloads
 * are switched On (and the shop is on the plan the report needs). The server
 * writes down the report (its ID is printed in the footer; a Bank-ready report
 * also gets its check code), opens the report's print page as the same person and
 * turns it into a file. Staff and everybody else get a 404; a person asking too
 * often is told to wait.
 */
export async function GET(request: NextRequest, context: RouteContext<"/[locale]/dashboard/reports/[kind]/pdf">) {
  const gate = await openReportDownload(request, await context.params, "pdf");
  if (!gate.ok) return gate.response;
  const { locale, kind, business, db, request: parsed, facts } = gate.download;

  try {
    const made = await recordReportMade({ db, business, request: parsed, facts, format: "pdf", language: locale });

    const printUrl = new URL(`/${locale}/dashboard/reports/${REPORT_KIND_INFO[kind].slug}/print`, request.nextUrl.origin);
    printUrl.search = `${reportQuery(parsed)}&rid=${made.id}`;
    const pdf = await makePdf({ url: printUrl.toString(), cookieHeader: request.headers.get("cookie") ?? "" });

    // File names stay in plain English letters, whatever the language of the report inside.
    const fileName = reportFileName({
      shop: business.name,
      title: REPORT_KIND_INFO[kind].fileTitle,
      period: periodFileLabel(parsed.period),
      extension: "pdf",
    });

    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        // A report holds a shop's own figures: never kept by a shared cache.
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    // A server without a browser says so in its log; the person only sees "could not make the PDF".
    console.error("PDF report failed", error instanceof PdfError ? error.message : error);
    return new NextResponse(null, { status: 500 });
  }
}
