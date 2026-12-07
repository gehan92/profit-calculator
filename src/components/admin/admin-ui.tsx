import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState as SharedEmptyState } from "@/components/ui/empty-state";
import { IconBox } from "@/components/ui/icon-box";
import { PageHeader as SharedPageHeader } from "@/components/ui/page-header";
import { TONE_TEXT, type Tone } from "@/components/ui/tone";
import { pageCount } from "@/lib/admin/paging";
import { cn } from "@/lib/utils";

/** Title of an admin screen with an optional line of help and buttons on the right. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return <SharedPageHeader title={title} description={description} actions={actions} />;
}

/** A white block with a heading, used for each section of a screen. */
export function Panel({
  title,
  description,
  children,
  className,
}: {
  title?: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-2xl border bg-card p-5 sm:p-6", className)}>
      {(title || description) && (
        <div className="mb-4 space-y-1">
          {title && <h2 className="text-lg leading-snug font-semibold">{title}</h2>}
          {description && <p className="text-sm text-pretty text-muted-foreground">{description}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

/** One big number with its label (Part E3 "StatCard"), with an icon so the row of numbers is easy to scan. */
export function StatCard({
  label,
  value,
  hint,
  href,
  icon,
  tone = "brand",
}: {
  label: string;
  value: string;
  hint?: string;
  /** Makes the card a link, e.g. new feedback → the inbox. */
  href?: string;
  icon?: LucideIcon;
  tone?: Tone;
}) {
  const body = (
    <>
      <dt className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
        {icon && <IconBox icon={icon} tone={tone} />}
        {label}
      </dt>
      <dd className={cn("mt-4 text-3xl font-bold tracking-tight tabular-nums", icon ? TONE_TEXT[tone] : "text-foreground")}>{value}</dd>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </>
  );
  const base = "min-w-0 rounded-2xl border bg-card p-5 sm:p-6";

  return href ? (
    <Link href={href} className={cn(base, "transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none")}>
      <dl>{body}</dl>
    </Link>
  ) : (
    <dl className={base}>{body}</dl>
  );
}

const BADGE_TONES = {
  neutral: "bg-muted text-foreground",
  good: "bg-profit-soft text-profit",
  bad: "bg-loss-soft text-loss",
  warn: "bg-warning-soft text-warning-foreground",
  brand: "bg-primary-soft text-secondary-foreground",
} as const;

/** A small label such as "Blocked" or "Pro". The word always carries the meaning, colour only helps. */
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof BADGE_TONES; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", BADGE_TONES[tone])}>
      {children}
    </span>
  );
}

/** A table that scrolls sideways on a phone (Part E3 "AdminTable"). */
export function AdminTable({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return <th scope="col" className={cn("bg-muted/60 px-4 py-3 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase", className)} {...props} />;
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-t px-4 py-3 align-top", className)} {...props} />;
}

/** A friendly line when a list is empty (Part E4: "Friendly line + one action"). */
export function EmptyState({ children }: { children: ReactNode }) {
  return <SharedEmptyState className="py-10">{children}</SharedEmptyState>;
}

/**
 * Previous / Next for a long list, as plain links (so it works without
 * JavaScript and the address keeps the page). `hrefFor(page)` builds the
 * address, keeping the search and filters.
 */
export function Pager({
  page,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
}) {
  const pages = pageCount(total, pageSize);
  if (total <= pageSize && page === 1) {
    return <p className="mt-3 text-sm text-muted-foreground">{total === 1 ? "1 result" : `${total.toLocaleString("en-US")} results`}</p>;
  }

  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Page {page} of {pages} · {total.toLocaleString("en-US")} results
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button asChild variant="outline" className="bg-card">
            <Link href={hrefFor(page - 1)}>Previous</Link>
          </Button>
        ) : (
          <Button variant="outline" disabled className="bg-card">Previous</Button>
        )}
        {page < pages ? (
          <Button asChild variant="outline" className="bg-card">
            <Link href={hrefFor(page + 1)}>Next</Link>
          </Button>
        ) : (
          <Button variant="outline" disabled className="bg-card">Next</Button>
        )}
      </div>
    </nav>
  );
}
