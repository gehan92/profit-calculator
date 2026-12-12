"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface ContentsItem {
  id: string;
  label: string;
}

/**
 * The numbered list of sections beside a long text page. It stays in view while the
 * person reads and marks the section that is at the top of the screen right now.
 */
export function ContentsNav({ items, label, className }: { items: ContentsItem[]; label: string; className?: string }) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  useEffect(() => {
    const targets = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => element !== null);
    if (targets.length === 0 || typeof IntersectionObserver === "undefined") return;

    // The band under the sticky header: the highest section inside it is the one being read.
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (first) setActive(first.target.id);
      },
      { rootMargin: "-96px 0px -65% 0px" },
    );
    for (const target of targets) observer.observe(target);
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav aria-label={label} className={className}>
      <ol className="sticky top-24 space-y-0.5 border-l text-sm">
        {items.map((item, index) => {
          const current = item.id === active;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={current ? "location" : undefined}
                className={cn(
                  "-ml-px flex gap-3 border-l-2 py-2 pr-2 pl-4 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  current
                    ? "border-primary font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                <span aria-hidden="true" className={cn("w-5 shrink-0 text-right tabular-nums", current && "text-primary")}>
                  {index + 1}
                </span>
                <span className="min-w-0 text-pretty">{item.label}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
