import { MessageCircleIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSupportWhatsAppLink } from "@/lib/platform/support-contact";
import { cn } from "@/lib/utils";

/** "Need help right now?" with the WhatsApp button; hidden until the Admin has set a number. */
export async function WhatsAppHelp({ className }: { className?: string }) {
  const t = await getTranslations("feedback");
  const link = await getSupportWhatsAppLink(t("helpText"));
  if (!link) return null;

  return (
    <section className={cn("space-y-3 rounded-2xl border bg-card p-5 text-card-foreground", className)}>
      <h2 className="text-lg font-semibold">{t("helpTitle")}</h2>
      <p className="text-muted-foreground">{t("helpBody")}</p>
      <Button asChild variant="outline" size="lg" className="h-auto min-h-11 py-2 text-center leading-tight whitespace-normal w-full bg-card sm:w-auto">
        <a href={link} target="_blank" rel="noopener noreferrer" data-testid="feedback-whatsapp">
          <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
          {t("helpButton")}
        </a>
      </Button>
    </section>
  );
}

export function FeedbackFormSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-14 w-40 rounded-xl" />
    </div>
  );
}
