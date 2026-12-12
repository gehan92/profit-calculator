import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PageHero } from "./page-hero";

interface SplitPageProps {
  icon: LucideIcon;
  /** A small label above the title. */
  eyebrow?: string;
  title: string;
  /** One or two short sentences under the title. */
  intro?: string;
  /** Anything extra for the header panel, for example the WhatsApp help card. */
  aside?: ReactNode;
  /** The card with the form or the answer. */
  children: ReactNode;
}

/**
 * The wide layout of a page that is one form (Feedback, "Set up your shop"): the page
 * header as a panel on the left and the card beside it on a laptop, or below it on a
 * phone. The header is the page's only <h1>.
 */
export function SplitPage({ icon, eyebrow, title, intro, aside, children }: SplitPageProps) {
  return (
    <div className="mx-auto grid w-full max-w-page gap-6 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10 lg:px-8 lg:py-16">
      <PageHero icon={icon} eyebrow={eyebrow} title={title} intro={intro} className="lg:sticky lg:top-24 lg:p-10 xl:p-14">
        {aside}
      </PageHero>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
