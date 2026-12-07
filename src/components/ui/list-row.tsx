import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { IconBox } from "./icon-box";
import { TONE_TEXT, type Tone } from "./tone";

/** A white card that holds a list of ListRows, with a hairline between them. */
export function ListCard({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("divide-y overflow-hidden rounded-2xl border bg-card", className)}>{children}</ul>;
}

interface ListRowProps {
  icon: LucideIcon;
  tone?: Tone;
  title: ReactNode;
  /** A small grey line under the title. */
  subtitle?: ReactNode;
  /** The figure on the right, already formatted. */
  value?: ReactNode;
  valueTone?: Tone;
  /** A small grey line under the value ("3 left"). */
  valueHint?: ReactNode;
  /** Makes the whole row a link (adds a small arrow). */
  href?: string;
  /** The link leaves the translated site (admin), so it uses a plain link. */
  plainLink?: boolean;
  /** Extra things after the value (a menu button). They sit outside the link. */
  trailing?: ReactNode;
  className?: string;
}

/**
 * One line of a list: an icon box on the left, the title with a small grey line
 * under it, and the value on the right (Part E3 list rows).
 */
export function ListRow({
  icon,
  tone = "brand",
  title,
  subtitle,
  value,
  valueTone = "neutral",
  valueHint,
  href,
  plainLink = false,
  trailing,
  className,
}: ListRowProps) {
  const body = (
    <>
      <IconBox icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-semibold wrap-anywhere">{title}</p>
        {subtitle && <p className="line-clamp-2 text-sm text-muted-foreground wrap-anywhere">{subtitle}</p>}
      </div>
      {(value !== undefined || valueHint) && (
        <div className="shrink-0 text-right">
          {value !== undefined && <p className={cn("money font-bold", TONE_TEXT[valueTone])}>{value}</p>}
          {valueHint && <p className="text-sm text-muted-foreground">{valueHint}</p>}
        </div>
      )}
      {href && <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  const rowClass = "flex min-h-16 items-center gap-3 px-4 py-3 sm:px-5";

  return (
    <li className={cn("flex items-center", className)}>
      {href ? (
        plainLink ? (
          <NextLink href={href} className={cn(rowClass, "min-w-0 flex-1 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none")}>
            {body}
          </NextLink>
        ) : (
          <Link href={href} className={cn(rowClass, "min-w-0 flex-1 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none")}>
            {body}
          </Link>
        )
      ) : (
        <div className={cn(rowClass, "min-w-0 flex-1")}>{body}</div>
      )}
      {trailing}
    </li>
  );
}
