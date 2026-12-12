import { CompassIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { MessageScreen } from "@/components/layout/message-screen";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** Friendly message + one action (Part E4). */
export default async function NotFound() {
  const t = await getTranslations();

  return (
    <MessageScreen
      icon={CompassIcon}
      title={t("notFound.title")}
      actions={
        <Button asChild>
          <Link href="/">{t("common.backHome")}</Link>
        </Button>
      }
    >
      <p>{t("notFound.body")}</p>
    </MessageScreen>
  );
}
