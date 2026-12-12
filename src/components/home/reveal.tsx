import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface RevealProps {
  children: ReactNode;
  /** Wait this long (milliseconds) after the block comes into view; used to let cards arrive one by one. */
  delay?: number;
  className?: string;
  /** The tag to draw: a list item inside a list, a plain block everywhere else. */
  as?: "div" | "li";
}

/**
 * Marks a block that should fade and slide up when it scrolls into view. It only draws
 * the block with a `data-reveal` mark: the moving is done by `RevealObserver` (once per page)
 * and the styles in globals.css. Without JavaScript the block is simply there.
 */
export function Reveal({ children, delay = 0, className, as: Tag = "div" }: RevealProps) {
  const style = delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined;
  return (
    <Tag data-reveal="" style={style} className={cn("group/reveal", className)}>
      {children}
    </Tag>
  );
}
