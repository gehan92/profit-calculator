import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconBox } from "./icon-box";
import type { Tone } from "./tone";

interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  /** A small icon box before the title. */
  icon?: LucideIcon;
  tone?: Tone;
  /** A link or button on the right of the title ("See all"). */
  action?: ReactNode;
  children: ReactNode;
  /** Let a list or table reach the card's edges (no padding around the body). */
  flush?: boolean;
  className?: string;
}

/** A white card with a semibold title row and the content under it: the building block of every screen. */
export function SectionCard({ title, description, icon, tone = "brand", action, children, flush = false, className }: SectionCardProps) {
  const hasHeader = title || action;
  return (
    <section className={cn("min-w-0 rounded-2xl border bg-card", flush && "overflow-hidden", className)}>
      {hasHeader && (
        <header className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="flex min-w-0 items-center gap-3">
            {icon && <IconBox icon={icon} tone={tone} size="sm" />}
            <div className="min-w-0">
              {title && <h2 className="text-lg leading-snug font-semibold">{title}</h2>}
              {description && <p className="text-sm text-pretty text-muted-foreground">{description}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn(flush ? (hasHeader ? "mt-4" : "") : hasHeader ? "px-5 pt-4 pb-5 sm:px-6 sm:pb-6" : "p-5 sm:p-6")}>{children}</div>
    </section>
  );
}
