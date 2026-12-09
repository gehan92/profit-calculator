import { ArrowLeftIcon, ShieldAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, PageHeader, Panel } from "@/components/admin/admin-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdminPage } from "@/lib/admin/admin-guard";
import { AdminRepository } from "@/lib/admin/admin-repository";
import { adminRoutes } from "@/lib/admin/admin-roles";
import { formatAdminDateTime } from "@/lib/admin/format";

export const metadata: Metadata = { title: "Support view" };

/**
 * /admin/users/[id]/view — the support view (spec D4, B4): Support and Admin see
 * one user's name, full contact details and shop names, but ONLY while that user's
 * "allow support to view my account" switch is on. The database writes a row to
 * the audit log before it answers, so every look is recorded and the user can see
 * it in their own access log. A shop's records and money are never part of it.
 */
export default function SupportViewPage({ params }: PageProps<"/admin/users/[id]/view">) {
  return (
    <Suspense fallback={<ViewSkeleton />}>
      <SupportViewContent params={params} />
    </Suspense>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function SupportViewContent({ params }: Pick<PageProps<"/admin/users/[id]/view">, "params">) {
  const { id } = await params;
  const { supabase } = await requireAdminPage("viewUsers");
  if (!UUID.test(id)) notFound();

  const view = await new AdminRepository(supabase).supportView(id);
  const back = `${adminRoutes.users}/${id}`;

  return (
    <>
      <Link
        href={back}
        className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        Back to the user
      </Link>

      <PageHeader title="Support view" />

      {view === null ? (
        <Panel>
          <EmptyState>
            This user has not allowed support to look at their account, or the time they gave has ended. Ask them to switch on
            “Allow support to view my account” in Account → Privacy &amp; data.
          </EmptyState>
        </Panel>
      ) : (
        <div className="space-y-4">
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-loss/40 bg-loss-soft p-4 text-loss">
            <ShieldAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <p className="text-sm font-semibold">
              Support view — logged. This look was written to the audit log and the user can see it. Their records and money are not shown.
            </p>
          </div>

          <Panel title="Account">
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              <Fact label="Name" value={view.fullName ?? "—"} />
              <Fact label="Email" value={view.email ?? "—"} />
              <Fact label="Phone" value={view.phone ?? "—"} />
              <Fact label="Joined" value={formatAdminDateTime(view.joinedAt)} />
              <Fact label="Last active" value={formatAdminDateTime(view.lastActiveAt)} />
              <Fact label="Support access ends" value={formatAdminDateTime(view.supportAccessUntil)} />
            </dl>
          </Panel>

          <Panel title="Shops" description="Names and settings only.">
            {view.shops.length === 0 ? (
              <EmptyState>No shop yet.</EmptyState>
            ) : (
              <ul className="divide-y text-sm">
                {view.shops.map((shop) => (
                  <li key={shop.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                    <span className="font-medium">{shop.name}</span>
                    <span className="text-muted-foreground">
                      {[shop.businessType ?? "no business type", shop.currency].join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium break-all">{value}</dd>
    </div>
  );
}

function ViewSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-16 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}
