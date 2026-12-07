import { CompassIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Link } from "@/i18n/navigation";
import { dashboardRoutes } from "@/lib/roles";

/**
 * A dashboard screen that does not exist for this person (a switched-off report,
 * calculator or feature): the message stays inside the dashboard, with the menu,
 * and "Back home" opens the dashboard rather than the public site.
 */
export default async function DashboardNotFound() {
  const t = await getTranslations();

  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <EmptyState
        icon={CompassIcon}
        title={t("notFound.title")}
        description={t("notFound.body")}
        action={
          <Button asChild>
            <Link href={dashboardRoutes.home}>{t("common.backHome")}</Link>
          </Button>
        }
      />
    </div>
  );
}
