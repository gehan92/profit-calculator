"use client";

import {
  BarChart3Icon,
  BoxesIcon,
  CalculatorIcon,
  CalendarCheckIcon,
  HomeIcon,
  ListChecksIcon,
  FileTextIcon,
  ListIcon,
  PackageIcon,
  PlusCircleIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { dashboardRoutes, navItems, type DashboardRoute, type MemberRole, type NavKey } from "@/lib/roles";
import { cn } from "@/lib/utils";

const ICONS: Record<NavKey, LucideIcon> = {
  home: HomeIcon,
  add: PlusCircleIcon,
  summary: BarChart3Icon,
  reports: FileTextIcon,
  products: PackageIcon,
  stock: BoxesIcon,
  calculators: CalculatorIcon,
  settings: SettingsIcon,
  today: CalendarCheckIcon,
  myEntries: ListChecksIcon,
  entries: ListIcon,
};

/**
 * Screens that exist so far. The others show "Soon" instead of a link that
 * would open "page not found"; each one is added here on its day in the
 * plan (summary + settings: Day 10).
 */
const READY = new Set<DashboardRoute>([
  dashboardRoutes.home,
  dashboardRoutes.add,
  dashboardRoutes.entries,
  dashboardRoutes.summary,
  dashboardRoutes.reports,
  dashboardRoutes.products,
  dashboardRoutes.stock,
  dashboardRoutes.calculators,
  dashboardRoutes.settings,
]);

/** A menu item stays highlighted on its sub-pages too (Settings → Categories keeps "Settings" lit). */
function isActive(pathname: string, href: DashboardRoute): boolean {
  return pathname === href || (href !== dashboardRoutes.home && pathname.startsWith(`${href}/`));
}

interface DashboardNavProps {
  role: MemberRole;
  /** "tabs": fixed bar at the bottom of phones. "sidebar": column on laptops. */
  variant: "tabs" | "sidebar";
  /** The shop uses stock (switch On or waiting for Pro, and the shop's own setting): the Stock item shows. */
  showStock: boolean;
}

/**
 * Phone bottom tabs / laptop sidebar (Part C1, Part E3 "BottomTabBar /
 * Sidebar"). The items come from the role, so each role sees only its own
 * screens.
 */
export function DashboardNav({ role, variant, showStock }: DashboardNavProps) {
  const t = useTranslations("appNav");
  const pathname = usePathname();
  // The phone's bottom bar has room for four labels; sidebar-only items (Products) live in the laptop menu.
  const menu = navItems(role, { stock: showStock });
  const items = variant === "tabs" ? menu.filter((item) => !item.sidebarOnly) : menu;

  if (variant === "tabs") {
    return (
      <nav
        aria-label={t("label")}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map(({ href, key }) => {
            const Icon = ICONS[key];
            const active = isActive(pathname, href);
            const content = (
              <>
                <span
                  className={cn(
                    "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                    active && "bg-primary-soft",
                  )}
                >
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <span className="max-w-full truncate">{t(key)}</span>
              </>
            );
            // Smaller text on the narrowest phones (320 px): a long Tamil word such as
            // "அமைப்புகள்" must fit in a quarter of the screen without being cut.
            const itemClass =
              "flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium min-[360px]:text-xs";

            return (
              <li key={href}>
                {READY.has(href) ? (
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      itemClass,
                      "transition-colors focus-visible:bg-muted focus-visible:outline-none",
                      active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {content}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    title={t("soon")}
                    className={cn(itemClass, "cursor-not-allowed text-muted-foreground/50")}
                  >
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  // Laptop sidebar: no "Add" item here (Home has the + Income and − Expense buttons).
  const menuItems = items.filter((item) => item.key !== "add");

  return (
    <nav aria-label={t("label")} className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
      <ul className="space-y-1">
        {menuItems.map(({ href, key }) => {
          const Icon = ICONS[key];
          const active = isActive(pathname, href);
          const itemClass = "relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 font-medium";

          return (
            <li key={href}>
              {READY.has(href) ? (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    itemClass,
                    "transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    active
                      ? "bg-primary-soft font-semibold text-primary before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  {t(key)}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className={cn(itemClass, "cursor-not-allowed text-muted-foreground/60")}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  {t(key)}
                  <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs">{t("soon")}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
