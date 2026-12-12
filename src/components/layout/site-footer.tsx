import { getLocale, getTranslations } from "next-intl/server";
import { FeedbackLink } from "@/components/feedback/feedback-link";
import { getVisibleCalculators } from "@/config/calculators.server";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { Logo } from "./logo";

export async function SiteFooter() {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const calculators = await getVisibleCalculators(locale);

  const companyLinks = [
    { href: publicRoutes.about, label: t("footer.about") },
    { href: publicRoutes.privacy, label: t("footer.privacy") },
    { href: publicRoutes.terms, label: t("footer.terms") },
  ];

  return (
    <footer className="mt-auto border-t bg-card">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-12 sm:px-6 lg:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">{t("footer.tagline")}</p>
        </div>

        <FooterColumn title={t("nav.calculators")}>
          {calculators.map((calculator) => (
            <FooterLink key={calculator.id} href={calculator.href}>
              {t(`calc.${calculator.id}.name`)}
            </FooterLink>
          ))}
        </FooterColumn>

        <FooterColumn title={t("common.appName")}>
          {companyLinks.map((link) => (
            <FooterLink key={link.href} href={link.href}>
              {link.label}
            </FooterLink>
          ))}
          <li>
            {/* Remembers the page the person is on, so the team knows what the message is about. */}
            <FeedbackLink className={FOOTER_LINK_CLASS}>{t("footer.feedback")}</FeedbackLink>
          </li>
        </FooterColumn>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      <ul className="space-y-1">{children}</ul>
    </div>
  );
}

const FOOTER_LINK_CLASS =
  "inline-block py-1.5 text-sm text-muted-foreground transition-colors hover:text-primary";

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className={FOOTER_LINK_CLASS}>
        {children}
      </Link>
    </li>
  );
}
