"use server";

import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { formatDateAs } from "@/lib/account/profile";
import { ProfileRepository } from "@/lib/account/profile-repository";
import { authorize } from "@/lib/auth/authorize";
import { getCurrentUser } from "@/lib/auth/current-user";
import { localIsoDate, utcIsoDate } from "@/lib/dates";
import { parseHistoryFilters } from "@/lib/stock/history-filters";
import { buildHistoryCsv } from "@/lib/stock/history-csv";
import { getStockAccess } from "@/lib/stock/stock-access";
import { StockRepository } from "@/lib/stock/stock-repository";

/** The most lines one export holds. */
const EXPORT_MAX_ROWS = 20_000;

/** The longest address query the export accepts (the History screen's own filters are far shorter). */
const QUERY_MAX = 600;

export type ExportHistoryResult =
  | { ok: true; csv: string; filename: string; count: number; complete: boolean }
  | { ok: false; error: "invalid" | "notLoggedIn" | "notAllowed" | "empty" | "failed" };

/**
 * History screen → "Download": the stock history as a CSV file with the SAME filters as the screen
 * (spec D11 "exports to Excel or CSV with the same filters"). `query` is the screen's address query
 * (`kind=sale&period=month`). Owner and Viewer, when Stock is open for the shop. The browser turns the
 * text into a file; nothing is stored.
 */
export async function exportStockHistory(locale: string, query: string): Promise<ExportHistoryResult> {
  const parsedLocale = z.enum(LOCALES).safeParse(locale);
  if (!parsedLocale.success || typeof query !== "string" || query.length > QUERY_MAX) return { ok: false, error: "invalid" };

  try {
    const access = await authorize("seeReports");
    if (!access.ok) return { ok: false, error: access.error };
    if ((await getStockAccess(parsedLocale.data)).state !== "on") return { ok: false, error: "notAllowed" };

    const business = access.membership.business;
    const filters = { ...parseHistoryFilters(Object.fromEntries(new URLSearchParams(query))), page: 1 };
    const repository = new StockRepository(access.supabase);
    const { movements, complete } = await repository.historyForExport(business.id, filters, utcIsoDate(), EXPORT_MAX_ROWS);
    if (movements.length === 0) return { ok: false, error: "empty" };

    const user = await getCurrentUser();
    const [tColumns, tKind, tReason, products, suppliers, profile] = await Promise.all([
      getTranslations({ locale: parsedLocale.data, namespace: "stock.historyCsv" }),
      getTranslations({ locale: parsedLocale.data, namespace: "stock.kind" }),
      getTranslations({ locale: parsedLocale.data, namespace: "stock.reason" }),
      repository.productInfo(movements.map((movement) => movement.productId)),
      repository.allSuppliers(business.id),
      user ? new ProfileRepository(access.supabase).getAccountProfile(user.id) : null,
    ]);
    const dateFormat = profile?.dateFormat ?? "ymd";
    const productNames = new Map([...products].map(([id, product]) => [id, product.name]));

    const csv = buildHistoryCsv(movements, {
      currency: business.currency,
      productNames,
      supplierNames: new Map(suppliers.map((supplier) => [supplier.id, supplier.name])),
      text: {
        columns: {
          number: tColumns("number"),
          date: tColumns("date"),
          product: tColumns("product"),
          type: tColumns("type"),
          reason: tColumns("reason"),
          packs: tColumns("packs"),
          loose: tColumns("loose"),
          value: tColumns("value"),
          amount: tColumns("amount"),
          supplier: tColumns("supplier"),
          bill: tColumns("bill"),
          note: tColumns("note"),
          correction: tColumns("correction"),
        },
        kind: (kind) => tKind(kind),
        reason: (reason) => tReason(reason),
        date: (date) => formatDateAs(date, dateFormat),
      },
    });
    return { ok: true, csv, filename: `profit-calculator-stock-history-${localIsoDate(new Date())}.csv`, count: movements.length, complete };
  } catch {
    return { ok: false, error: "failed" };
  }
}
