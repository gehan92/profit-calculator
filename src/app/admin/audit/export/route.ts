import { NextResponse, type NextRequest } from "next/server";
import { authorizeAdmin } from "@/lib/admin/admin-guard";
import { AdminRepository, AUDIT_EXPORT_LIMIT } from "@/lib/admin/admin-repository";
import { auditCsvFileName, buildAuditCsv } from "@/lib/admin/audit-csv";
import { auditRangeToIso, auditQuery, parseAuditFilters } from "@/lib/admin/audit-filters";
import { AuditLog } from "@/lib/admin/audit-log";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * GET /admin/audit/export — the audit log as a CSV file (spec D4). Admin only, after
 * two-step login; anyone else gets a plain 404 so the panel's existence is not revealed.
 * It uses the same address filters as the Audit log screen (action, from, to), holds at
 * most 5,000 lines (the newest), and the download itself is written to the audit log.
 */
export async function GET(request: NextRequest) {
  const access = await authorizeAdmin("viewAudit");
  if (!access.ok) return new NextResponse(null, { status: 404 });

  try {
    const filters = parseAuditFilters(Object.fromEntries(request.nextUrl.searchParams));
    const range = auditRangeToIso(filters);
    const rows = await new AdminRepository(access.supabase).exportAudit({ action: filters.action, from: range.from, to: range.to });

    await new AuditLog(createSupabaseAdminClient()).write({
      actorId: access.user.id,
      actorEmail: access.user.email,
      action: "audit.export",
      details: { rows: rows.length, filters: auditQuery(filters) || "none", limit: AUDIT_EXPORT_LIMIT },
    });

    return new NextResponse(buildAuditCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${auditCsvFileName()}"`,
        // Who did what is private to admins: never kept by a shared cache.
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Audit export failed", error);
    return new NextResponse(null, { status: 500 });
  }
}
