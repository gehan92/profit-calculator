"use client";

import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { publicRoutes } from "@/config/site";

type FeedbackLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  /** Which feedback page to open. Signed-in screens pass the one inside the dashboard. */
  to?: string;
};

/**
 * A link to the feedback page that remembers the page the person is on, so
 * the team knows what the message is about (Part D2 Feedback: "page URL
 * auto-attached"). The page address goes in `?from=`; the form validates it.
 */
export function FeedbackLink({ to = publicRoutes.feedback, ...props }: FeedbackLinkProps) {
  const pathname = usePathname();
  const from = pathname && !pathname.endsWith(publicRoutes.feedback) ? pathname : undefined;

  return <Link {...props} href={{ pathname: to, query: from ? { from } : {} }} />;
}
