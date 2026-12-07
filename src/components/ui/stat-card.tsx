import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconBox } from "./icon-box";
import { TONE_TEXT, type Tone } from "./tone";

interface StatCardProps {
  label: string;
  /** The big number (already formatted by the caller). */
  value: ReactNode;
  icon: LucideIcon;
  /** Colours the icon and the number. Default brand teal. */
  tone?: Tone;
  /** A small grey line under the number: "vs last month", "3 sales". */
  hint?: ReactNode;
  /** Dark teal card for the one number a screen leads with. */
  highlight?: boolean;
  className?: string;
}

/**
 * One important number: icon box + small grey label on top, a large bold number
 * under them, and an optional hint (Part E3 "StatCard"). `highlight` makes it the
 * dark teal card, used once per screen for the headline figure. The number's size
 * follows the card's width (not the screen's), so it stays on one line.
 */
export function StatCard({ label, value, icon, tone = "brand", hint, highlight = false, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "@container min-w-0 rounded-2xl border p-3 min-[360px]:p-4 sm:p-5 2xl:p-6",
        highlight ? "panel-highlight border-transparent" : "bg-card",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <IconBox icon={icon} tone={highlight ? "neutral" : tone} className={highlight ? "bg-white/15 text-white" : undefined} />
        <p className={cn("text-xs font-medium wrap-anywhere @[7rem]:text-sm", highlight ? "text-white/80" : "text-muted-foreground")}>{label}</p>
      </div>
      <p
        className={cn(
          "money mt-4 text-xl font-bold tracking-tight wrap-anywhere @[11rem]:text-2xl @[15rem]:text-3xl",
          highlight ? "text-white" : TONE_TEXT[tone],
        )}
      >
        {value}
      </p>
      {hint && <p className={cn("mt-1 text-sm", highlight ? "text-white/75" : "text-muted-foreground")}>{hint}</p>}
    </div>
  );
}
