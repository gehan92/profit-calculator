import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/dashboard/app-shell";
import { routing } from "@/i18n/routing";

/**
 * Shell of the Account page (spec D6): the same sidebar, header and phone tabs as
 * the dashboard, so moving to Your account does not feel like leaving the app.
 * Every logged-in person has an Account page whatever their role; the menu is
 * built from their role exactly as on the dashboard.
 */
export default async function AccountLayout({ children, params }: LayoutProps<"/[locale]/account">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return <AppShell locale={locale}>{children}</AppShell>;
}
