import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import { IconBox } from "@/components/ui/icon-box";
import type { Tone } from "@/components/ui/tone";
import { Link } from "@/i18n/navigation";
import type { ACCOUNT_PATH } from "@/lib/account/tabs";
import type { DashboardRoute } from "@/lib/roles";

/** A tile on Settings that opens one of the shop's lists (Categories, Products) or the Account page. */
export function SettingsLink({
  href,
  icon: Icon,
  title,
  body,
  tone = "brand",
}: {
  href: DashboardRoute | typeof ACCOUNT_PATH;
  icon: LucideIcon;
  title: string;
  body: string;
  tone?: Tone;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-20 items-center gap-3 rounded-2xl border bg-card p-4 transition-colors sm:p-5 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <IconBox icon={Icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-pretty text-muted-foreground">{body}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
