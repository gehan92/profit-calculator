import { CalendarIcon, ChevronRightIcon, FileTextIcon, InfoIcon, MessageCircleIcon, ShieldCheckIcon, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/layout/page-hero";
import { Button } from "@/components/ui/button";
import { IconBox } from "@/components/ui/icon-box";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { ContentsNav } from "./contents-nav";
import { readLegalSections } from "./legal-sections";

type PolicyId = "privacy" | "terms";

const HERO_ICON: Record<PolicyId, LucideIcon> = { privacy: ShieldCheckIcon, terms: FileTextIcon };

/** The three text pages, for the "other pages" list. */
const TEXT_PAGES = [
  { id: "about", href: publicRoutes.about, icon: InfoIcon },
  { id: "privacy", href: publicRoutes.privacy, icon: ShieldCheckIcon },
  { id: "terms", href: publicRoutes.terms, icon: FileTextIcon },
] as const;

/**
 * Privacy policy and Terms of use, laid out like a proper document: a numbered
 * contents list that follows the reader, one clean card with numbered sections in a
 * line that is easy to read, and a side card with the contact button and the other
 * text pages. The words live in the message files (checked by native speakers).
 */
export async function PolicyContent({ id }: { id: PolicyId }) {
  const t = await getTranslations();
  const sections = readLegalSections(t.raw(`${id}.sections`));
  const anchors = sections.map((_, index) => `${id}-section-${index}`);

  return (
    <>
      <PageHero icon={HERO_ICON[id]} eyebrow={t(`footer.${id}`)} title={t(`${id}.title`)} intro={t(`${id}.intro`)}>
        <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-sm">
          <CalendarIcon aria-hidden="true" className="size-4" />
          {t("legal.lastUpdated")}
        </p>
      </PageHero>

      <div className="mt-8 grid gap-8 lg:mt-12 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[16rem_minmax(0,1fr)_17rem] xl:gap-12">
        <ContentsNav
          className="hidden lg:block"
          label={t(`${id}.title`)}
          items={sections.map((section, index) => ({ id: anchors[index], label: section.title }))}
        />

        <div className="min-w-0 lg:mx-auto lg:w-full lg:max-w-3xl">
          <div className="rounded-2xl border bg-card p-6 shadow-card sm:p-10">
            <ol className="divide-y">
              {sections.map((section, index) => (
                <li key={anchors[index]} id={anchors[index]} className="scroll-mt-24 py-8 first:pt-0 last:pb-0">
                  <section aria-labelledby={`${id}-heading-${index}`}>
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-sm font-bold text-primary tabular-nums"
                      >
                        {index + 1}
                      </span>
                      <h2 id={`${id}-heading-${index}`} className="text-xl font-semibold tracking-tight text-balance">
                        {section.title}
                      </h2>
                    </div>
                    <div className="mt-4 space-y-3 sm:pl-11">
                      {section.body.map((paragraph) => (
                        <p key={paragraph} className="leading-relaxed text-pretty text-foreground/90">
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  </section>
                </li>
              ))}
            </ol>
          </div>

          {/* Under the document on a phone, tablet and small laptop. */}
          <PolicyAside current={id} className="mt-6 grid gap-4 sm:grid-cols-2 xl:hidden" />
        </div>

        <PolicyAside current={id} className="sticky top-24 hidden space-y-4 self-start xl:block" />
      </div>
    </>
  );
}

/** "Send us a message" and the other text pages. */
async function PolicyAside({ current, className }: { current: PolicyId; className: string }) {
  const t = await getTranslations();

  return (
    <aside className={className}>
      <Button asChild size="lg" className="h-auto min-h-12 w-full py-2 text-center leading-tight whitespace-normal">
        <Link href={publicRoutes.feedback}>
          <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
          {t("legal.contactButton")}
        </Link>
      </Button>

      <nav aria-label={t("common.appName")} className="rounded-2xl border bg-card p-2 shadow-card">
        <ul>
          {TEXT_PAGES.filter((page) => page.id !== current).map((page) => (
            <li key={page.id}>
              <Link
                href={page.href}
                className={cn(
                  "group flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-muted",
                  "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                )}
              >
                <IconBox icon={page.icon} size="sm" />
                <span className="min-w-0 flex-1 text-sm font-medium">{t(`footer.${page.id}`)}</span>
                <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
