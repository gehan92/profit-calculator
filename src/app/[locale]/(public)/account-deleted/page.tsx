import { CircleCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { MessagePanel } from "@/components/layout/message-screen";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/account-deleted">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "accountDeleted" });
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * /[locale]/account-deleted — where a person lands after "Delete my account"
 * (Part D2 Settings): a short confirmation that everything is gone. Not
 * listed in search engines or the sitemap.
 */
export default async function AccountDeletedPage() {
  const t = await getTranslations("accountDeleted");

  return (
    <div className="mx-auto w-full max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <MessagePanel
        icon={CircleCheckIcon}
        title={t("title")}
        actions={
          <Button asChild className="px-8 text-base">
            <Link href="/">{t("home")}</Link>
          </Button>
        }
      >
        <p>{t("body")}</p>
      </MessagePanel>
    </div>
  );
}
