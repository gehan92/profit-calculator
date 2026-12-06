import "server-only";
import { getTranslations } from "next-intl/server";
import { getReportText } from "@/components/reports/get-report-text";
import { choiceFor, businessTypeOrDefault } from "@/lib/business/business-types";
import { CategoryCatalog } from "@/lib/categories/category";
import { categoryNameOf } from "@/lib/categories/category-labels";
import { EntryRepository } from "@/lib/entries/entry-repository";
import { loadShopCatalog } from "@/lib/shop-catalog";
import { makeWorkbookFile } from "./excel-maker";
import type { OpenedDownload } from "./report-download";
import { reportDay, reportTime, shortReportId, timeZoneOf } from "./report-format";
import { isStockKind, REPORT_KIND_INFO } from "./report-kinds";
import { loadReport } from "./report-loader";
import { buildWorkbook, type Say, type WorkbookEntry } from "./workbook-model";

/** How many pages of 1,000 entries the Entries sheet lists at most (20,000 entries). */
export const EXCEL_ENTRY_PAGES = 20;

/**
 * The Excel file of a report (spec D10): the same report the screen and the PDF
 * show, built by the same functions, in the language of the address. `made` is the
 * row that was written down for this download (its ID is on the Summary sheet).
 */
export async function makeReportExcel(
  download: OpenedDownload,
  made: { id: string; madeAt: string },
): Promise<{ bytes: Uint8Array; fileTitle: string }> {
  const { db, business, locale, kind, request, facts, settings } = download;

  // A stock report is not made of the shop's money entries: it has no Entries sheet, and an Excel file takes more lines than the screen.
  const stock = isStockKind(kind);
  const [loaded, catalogData, entryList, t, tWelcome, tCategory, tStock, text] = await Promise.all([
    loadReport(db, business.id, request, facts, "file"),
    stock ? { categories: [], products: [] } : loadShopCatalog(db, business.id),
    stock ? { entries: [], truncated: false } : new EntryRepository(db).listRange(business.id, request.period, EXCEL_ENTRY_PAGES),
    getTranslations({ locale, namespace: "reports" }),
    getTranslations({ locale, namespace: "welcome" }),
    getTranslations({ locale, namespace: "categories" }),
    getTranslations({ locale, namespace: "stock" }),
    getReportText(locale, business.currency),
  ]);

  const catalog = new CategoryCatalog(catalogData.categories, (key) => categoryNameOf(tCategory, key));
  const entries: WorkbookEntry[] = entryList.entries.map((entry) => ({
    date: entry.entryDate,
    type: entry.type,
    category: catalog.resolve(entry.category, entry.type).label,
    amountCents: entry.amountCents,
    note: entry.note,
  }));

  const say: Say = (key, values) => (t as unknown as Say)(`excel.${key}`, values);
  const timeZone = timeZoneOf(business.currency);
  const when = `${text.day(reportDay(made.madeAt, timeZone))}${timeZone ? `, ${reportTime(made.madeAt, timeZone)}` : ""}`;
  const title = t(`kinds.${kind}.name`);

  const sheets = buildWorkbook({
    report: loaded.report,
    shop: {
      name: business.name,
      typeLabel: tWelcome(`types.${choiceFor(businessTypeOrDefault(business.business_type))}.label`),
      currency: business.currency,
      details: settings.details,
    },
    say,
    text,
    title,
    periodLabel: text.period(request.period, (values) => t("doc.range", values)),
    reportId: shortReportId(made.id),
    madeAt: when,
    entries,
    entriesCut: entryList.truncated,
    stockLabels: {
      kind: (value) => tStock(`kind.${value as "in"}`),
      reason: (value) => tStock(`reason.${value as "damaged"}`),
      person: (value) => t(`stock.person.${value ?? "unknown"}`),
    },
  });

  return {
    bytes: await makeWorkbookFile(sheets, { title: `${business.name} – ${title}`, madeAt: new Date(made.madeAt) }),
    fileTitle: REPORT_KIND_INFO[kind].fileTitle,
  };
}
