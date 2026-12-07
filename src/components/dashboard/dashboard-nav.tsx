"use client";

import {
  BarChart3Icon,
  BoxesIcon,
  CalculatorIcon,
  CalendarCheckIcon,
  FileTextIcon,
  HomeIcon,
  ListChecksIcon,
  ListIcon,
  MenuIcon,
  PackageIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Link, usePathname } from "@/i18n/navigation";
import {
  dashboardRoutes,
  navItems,
  phoneBar,
  type DashboardRoute,
  type MemberRole,
  type NavItem,
  type NavKey,
} from "@/lib/roles";
import { cn } from "@/lib/utils";

const ICONS: Record<NavKey, LucideIcon> = {
  home: HomeIcon,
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
  /** "tabs": fixed bar at the bottom of phones and tablets. "sidebar": column on laptops. */
  variant: "tabs" | "sidebar";
  /** The shop uses stock (switch On or waiting for Pro, and the shop's own setting): the Stock item shows. */
  showStock: boolean;
}

/**
 * The shop's menu (Part C1, Part E3 "BottomTabBar / Sidebar"). Every screen size
 * offers the same screens: a sidebar on laptops; on phones and tablets a bottom
 * bar whose last button opens the whole menu when it does not all fit. The items
 * come from the role, so each role sees only its own screens.
 */
export function DashboardNav({ role, variant, showStock }: DashboardNavProps) {
  const t = useTranslations("appNav");
  const pathname = usePathname();
  const menu = navItems(role, { stock: showStock });

  if (variant === "sidebar") {
    return (
      <nav aria-label={t("label")} className="flex flex-1 flex-col overflow-y-auto px-3 py-4">
        <MenuList items={menu} pathname={pathname} />
      </nav>
    );
  }

  const { tabs, more } = phoneBar(menu);

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {/* Each tab starts at the width of its word and shares what is left: a long Tamil word is not cut. */}
      <ul className="flex">
        {tabs.map(({ href, key }) => {
          const active = isActive(pathname, href);
          const content = <TabContent icon={ICONS[key]} label={t(key)} active={active} />;

          return (
            <li key={href} className="min-w-0 flex-auto">
              {READY.has(href) ? (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    TAB_CLASS,
                    "transition-colors focus-visible:bg-muted focus-visible:outline-none",
                    active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {content}
                </Link>
              ) : (
                <span aria-disabled="true" title={t("soon")} className={cn(TAB_CLASS, "cursor-not-allowed text-muted-foreground/50")}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
        {more && (
          <li className="min-w-0 flex-auto">
            <FullMenu
              items={menu}
              pathname={pathname}
              active={menu.slice(tabs.length).some((item) => isActive(pathname, item.href))}
            />
          </li>
        )}
      </ul>
    </nav>
  );
}

// Smaller text on the narrowest phones (320 px): a long Tamil word must fit in a quarter of the screen.
const TAB_CLASS = "flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium min-[360px]:text-xs";

/** A bottom-bar button: the icon in a pill (filled on the open screen) over its name. */
function TabContent({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
  return (
    <>
      <span className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors", active && "bg-primary-soft")}>
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
}

/** The last button of the bottom bar: the whole menu, the same items as the laptop sidebar. */
function FullMenu({ items, pathname, active }: { items: readonly NavItem[]; pathname: string; active: boolean }) {
  const t = useTranslations("appNav");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={cn(
          TAB_CLASS,
          "cursor-pointer focus-visible:bg-muted focus-visible:outline-none",
          active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <TabContent icon={MenuIcon} label={t("menu")} active={active} />
      </SheetTrigger>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="max-h-[85dvh] gap-4 overflow-y-auto rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetHeader className="pb-0">
          <SheetTitle className="text-lg font-semibold">{t("label")}</SheetTitle>
        </SheetHeader>
        <div className="px-3">
          <MenuList items={items} pathname={pathname} onNavigate={() => setOpen(false)} className="sm:grid-cols-2 sm:gap-x-4" />
        </div>
      </SheetContent>
    </Sheet>
  );
}

interface MenuListProps {
  items: readonly NavItem[];
  pathname: string;
  /** Called when a screen is chosen (the phone's menu closes itself). */
  onNavigate?: () => void;
  className?: string;
}

/** The menu as rows with icons: the laptop sidebar and the phone's full menu. */
function MenuList({ items, pathname, onNavigate, className }: MenuListProps) {
  const t = useTranslations("appNav");

  return (
    <ul className={cn("grid gap-1", className)}>
      {items.map(({ href, key }) => {
        const Icon = ICONS[key];
        const active = isActive(pathname, href);
        const itemClass = "relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 font-medium";

        return (
          <li key={href}>
            {READY.has(href) ? (
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  itemClass,
                  "transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  active
                    ? "bg-primary-soft font-semibold text-primary before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {t(key)}
              </Link>
            ) : (
              <span aria-disabled="true" className={cn(itemClass, "cursor-not-allowed text-muted-foreground/60")}>
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {t(key)}
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs">{t("soon")}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
