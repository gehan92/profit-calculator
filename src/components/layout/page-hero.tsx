import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeroProps {
  icon: LucideIcon;
  /** A small label above the title, for example "Privacy". */
  eyebrow?: string;
  title: string;
  intro?: string;
  /** Buttons or small facts under the introduction (the caller sets their spacing). */
  children?: ReactNode;
  className?: string;
}

/**
 * The header of a public page (About, Privacy, Terms, Feedback, Set up your shop): a deep
 * teal panel with a soft glow and a large faint icon, a small label, the page title and a
 * short introduction. It is the page's only <h1>.
 */
export function PageHero({ icon: Icon, eyebrow, title, intro, children, className }: PageHeroProps) {
  return (
    <header
      className={cn(
        "relative isolate overflow-hidden rounded-3xl bg-primary-deep p-6 text-primary-foreground sm:p-10 xl:p-14",
        className,
      )}
    >
      {/* Decoration only: a gradient, a soft glow and one big faint icon. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-br from-primary-deep via-primary-deep to-primary/70" />
      <div aria-hidden="true" className="absolute -top-32 -right-24 -z-10 size-96 rounded-full bg-primary-foreground/5 blur-3xl" />
      <Icon
        aria-hidden="true"
        strokeWidth={1.25}
        className="absolute -right-6 -bottom-10 -z-10 size-56 text-primary-foreground/10 sm:right-8 lg:size-72 xl:right-16 xl:size-96"
      />

      {eyebrow && (
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary-foreground/10 px-3 py-1 text-sm font-medium">
          <Icon aria-hidden="true" className="size-4" />
          {eyebrow}
        </p>
      )}
      <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-balance sm:text-4xl xl:text-5xl">{title}</h1>
      {intro && <p className="mt-4 max-w-2xl text-lg text-pretty text-primary-foreground/85">{intro}</p>}
      {children}
    </header>
  );
}
