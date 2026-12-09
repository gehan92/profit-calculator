import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminTable, EmptyState, PageHeader, Pager, Td, Th } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdminPage } from "@/lib/admin/admin-guard";
import { adminRoutes } from "@/lib/admin/admin-roles";
import { AdminRepository } from "@/lib/admin/admin-repository";
import { auditRangeToIso, auditQuery, hasAuditFilters, parseAuditFilters } from "@/lib/admin/audit-filters";
import { AUDIT_ACTION_LABELS, auditActionLabel, auditSummary, auditTarget, auditWho } from "@/lib/admin/audit-format";
import { AUDIT_ACTIONS } from "@/lib/admin/audit-log";
import { formatAdminDateTime } from "@/lib/admin/format";
import { ADMIN_PAGE_SIZE, parsePage } from "@/lib/admin/paging";

export const metadata: Metadata = { title: "Audit log" };

const DATE_FIELD =
  "h-11 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

/**
 * /admin/audit — everything admins and support did (Part D4 Audit log, Part
 * B3): time, who, action, who it was about and what changed. Admin only; the
 * rows are written by the server with the secret key, never by this page.
 */
export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<AuditSkeleton />}>
      <AuditContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditContent({ searchParams }: Pick<PageProps<"/admin/audit">, "searchParams">) {
  const { supabase } = await requireAdminPage("viewAudit");
  const query = await searchParams;
  const filters = parseAuditFilters(query);
  const page = parsePage(query.page);
  const range = auditRangeToIso(filters);

  const { rows, total } = await new AdminRepository(supabase).listAudit({ action: filters.action, from: range.from, to: range.to, page });
  const hrefFor = (target: number) => {
    const text = auditQuery(filters, target);
    return text ? `${adminRoutes.audit}?${text}` : adminRoutes.audit;
  };
  const filtered = hasAuditFilters(filters);
  const downloadText = auditQuery(filters);

  return (
    <>
      <PageHeader title="Audit log" description="Every action by an admin or support person. Newest first. Times are Sri Lanka time. The CSV download holds the newest 5,000 lines of what you filtered." />

      <form action={adminRoutes.audit} method="get" className="mb-4 flex flex-wrap items-center gap-2">
        <label htmlFor="audit-action" className="text-sm font-medium">
          Action
        </label>
        <select
          id="audit-action"
          name="action"
          defaultValue={filters.action ?? ""}
          className="h-11 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((value) => (
            <option key={value} value={value}>
              {AUDIT_ACTION_LABELS[value]}
            </option>
          ))}
        </select>
        <label htmlFor="audit-from" className="ml-2 text-sm font-medium">
          From
        </label>
        <input id="audit-from" name="from" type="date" defaultValue={filters.from ?? ""} className={DATE_FIELD} />
        <label htmlFor="audit-to" className="text-sm font-medium">
          To
        </label>
        <input id="audit-to" name="to" type="date" defaultValue={filters.to ?? ""} className={DATE_FIELD} />
        <Button type="submit" className="h-11 px-6">
          Filter
        </Button>
        {filtered && (
          <Button asChild variant="ghost" className="h-11">
            <Link href={adminRoutes.audit}>Clear</Link>
          </Button>
        )}
        <Button asChild variant="outline" className="h-11 bg-card sm:ml-auto">
          {/* A plain link, not a Next one: the answer is a file to save. */}
          <a href={`${adminRoutes.audit}/export${downloadText ? `?${downloadText}` : ""}`} download>
            <DownloadIcon data-icon="inline-start" aria-hidden="true" />
            Download CSV
          </a>
        </Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState>{filtered ? "Nothing matches these filters." : "Nothing has been logged yet."}</EmptyState>
      ) : (
        <>
          <AdminTable caption="Audit log">
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>Action</Th>
                <Th>About</Th>
                <Th>Details</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const target = auditTarget(row);
                return (
                  <tr key={row.id}>
                    <Td className="whitespace-nowrap">
                      <time dateTime={row.createdAt}>{formatAdminDateTime(row.createdAt)}</time>
                    </Td>
                    <Td className="break-all">{auditWho(row)}</Td>
                    <Td className="font-medium">{auditActionLabel(row.action)}</Td>
                    <Td className="break-all">
                      {target && row.targetUserId && row.action !== "user.delete" ? (
                        <Link href={`${adminRoutes.users}/${row.targetUserId}`} className="text-primary underline-offset-4 hover:underline">
                          {target}
                        </Link>
                      ) : (
                        (target ?? "—")
                      )}
                    </Td>
                    <Td className="font-mono text-xs break-all text-muted-foreground">{auditSummary(row) || "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </AdminTable>
          <Pager page={page} total={total} pageSize={ADMIN_PAGE_SIZE} hrefFor={hrefFor} />
        </>
      )}
    </>
  );
}

function AuditSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-11 w-72 rounded-xl" />
      <Skeleton className="h-96 w-full rounded-2xl" />
    </div>
  );
}
