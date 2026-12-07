import { InboxIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IconBox } from "./icon-box";
import type { Tone } from "./tone";

interface EmptyStateProps {
  icon?: LucideIcon;
  tone?: Tone;
  /** Short heading: "No entries yet". */
  title?: ReactNode;
  /** One friendly line that says what to do. `children` works the same. */
  description?: ReactNode;
  children?: ReactNode;
  /** The one clear next step, usually a Button. */
  action?: ReactNode;
  className?: string;
}

/** Nothing here yet: an icon, a short message and one clear button (Part E4). */
export function EmptyState({ icon = InboxIcon, tone = "brand", title, description, children, action, className }: EmptyStateProps) {
  const text = description ?? children;
  return (
    <div className={cn("flex flex-col items-center rounded-2xl border border-dashed bg-card px-6 py-10 text-center", className)}>
      <IconBox icon={icon} tone={tone} size="xl" />
      {title && <h3 className="mt-4 text-lg font-semibold">{title}</h3>}
      {text && <p className={cn("max-w-md text-base text-pretty text-muted-foreground", title ? "mt-1" : "mt-4")}>{text}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
