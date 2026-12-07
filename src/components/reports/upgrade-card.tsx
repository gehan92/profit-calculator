import { SparklesIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import type { ReportKind } from "@/lib/reports/report-kinds";

/**
 * What a shop on the Free plan sees in place of a Pro report (spec D10: "a Free
 * user opening a Pro report sees the upgrade card, never the numbers"). Nothing
 * of the report is loaded for it.
 */
export async function UpgradeCard({ locale, kind }: { locale: AppLocale; kind: ReportKind }) {
  const t = await getTranslations({ locale, namespace: "reports" });

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="upgrade-title">
      <span className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 id="upgrade-title" className="text-2xl font-bold tracking-tight sm:text-3xl text-balance">
          {t("upgrade.title", { report: t(`kinds.${kind}.name`) })}
        </h1>
        <p className="text-pretty text-muted-foreground">{t(`kinds.${kind}.about`)}</p>
      </div>
      <p className="text-pretty">{t("upgrade.body")}</p>
      <p className="text-sm text-muted-foreground">{t("upgrade.soon")}</p>
      <Button asChild className="w-full sm:w-auto">
        <Link href="/account?tab=plan">{t("upgrade.button")}</Link>
      </Button>
    </section>
  );
}
