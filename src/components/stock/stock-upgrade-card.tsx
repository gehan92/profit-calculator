import { SparklesIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";

/** What an owner on the Free plan sees in place of the stock screens: no numbers, a clear way to upgrade. */
export async function StockUpgradeCard({ locale }: { locale: AppLocale }) {
  const t = await getTranslations({ locale, namespace: "stock" });

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="stock-upgrade-title">
      <span className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 id="stock-upgrade-title" className="text-2xl font-bold tracking-tight sm:text-3xl text-balance">
          {t("upgrade.title")}
        </h1>
        <p className="text-pretty text-muted-foreground">{t("upgrade.about")}</p>
      </div>
      <p className="text-pretty">{t("upgrade.body")}</p>
      <Button asChild className="w-full sm:w-auto">
        <Link href="/account?tab=plan">{t("upgrade.button")}</Link>
      </Button>
    </section>
  );
}
