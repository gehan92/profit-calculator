import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/admin/admin-ui";
import { FeaturesManager } from "@/components/admin/features-manager";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdminPage } from "@/lib/admin/admin-guard";
import { FeatureRepository } from "@/lib/features/feature-repository";

export const metadata: Metadata = { title: "Features" };

/**
 * /admin/features — the feature switches (spec D7): every feature is Off, Beta or
 * On, and can be limited by plan, role and language or rolled out slowly. A new
 * feature is added switched Off; the Admin turns it On when it is tested.
 * Admin only; every change is checked on the server and written to the audit log.
 */
export default function AdminFeaturesPage() {
  return (
    <Suspense fallback={<FeaturesSkeleton />}>
      <FeaturesContent />
    </Suspense>
  );
}

async function FeaturesContent() {
  const { supabase } = await requireAdminPage("changeSettings");
  const flags = await new FeatureRepository(supabase).list();

  return (
    <>
      <PageHeader
        title="Features"
        description="Every new feature starts Off. Turn it On when it is tested, or Off again at once if something goes wrong."
      />
      <FeaturesManager initial={flags} />
    </>
  );
}

function FeaturesSkeleton() {
  return (
    <div className="max-w-3xl space-y-4" aria-hidden="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
    </div>
  );
}
