import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MessageScreenProps {
  icon: LucideIcon;
  title: string;
  /** The friendly explanation. */
  children: ReactNode;
  /** The one thing the person can do next (Part E4 "Friendly message + one action"). */
  actions?: ReactNode;
  /** `warning` for things that are not the person's fault or choice (offline, paused). */
  tone?: "brand" | "warning";
}

/**
 * The card inside a "something is different" screen: a round icon, a short title,
 * one or two sentences, then the buttons. The card is as wide as the other pages;
 * the words stay in a short, easy-to-read line in the middle of it.
 */
export function MessagePanel({ icon: Icon, title, children, actions, tone = "brand" }: MessageScreenProps) {
  return (
    <div className="flex w-full flex-col items-center justify-center gap-6 rounded-3xl border bg-card px-6 py-14 text-center shadow-card sm:py-20 lg:py-24">
      <span
        className={cn(
          "flex size-14 items-center justify-center rounded-2xl",
          tone === "brand" ? "bg-primary-soft text-primary" : "bg-warning-soft text-warning-foreground",
        )}
      >
        <Icon aria-hidden="true" className="size-7" />
      </span>
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">{title}</h1>
        <div className="mx-auto max-w-lg text-pretty text-muted-foreground">{children}</div>
      </div>
      {actions && <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">{actions}</div>}
    </div>
  );
}

/**
 * The full screen of the offline, error, paused and "not found" messages
 * (Part E4: friendly message + one action).
 */
export function MessageScreen(props: MessageScreenProps) {
  return (
    <main className="mx-auto flex w-full max-w-page flex-1 items-center px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <MessagePanel {...props} />
    </main>
  );
}
