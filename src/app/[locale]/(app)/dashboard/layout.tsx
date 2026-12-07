import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/dashboard/app-shell";
import { routing } from "@/i18n/routing";

/**
 * Shell for every dashboard screen (Part F2 folder structure): the sidebar and
 * the bottom tabs are built from the person's role by `AppShell` (Part C1).
 */
export default async function DashboardLayout({ children, params }: LayoutProps<"/[locale]/dashboard">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  return <AppShell locale={locale}>{children}</AppShell>;
}
