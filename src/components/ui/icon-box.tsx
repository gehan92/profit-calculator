import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_BOX, type Tone } from "./tone";

const SIZES = {
  sm: "size-8 rounded-lg [&_svg]:size-4",
  md: "size-10 rounded-xl [&_svg]:size-5",
  lg: "size-12 rounded-xl [&_svg]:size-6",
  xl: "size-14 rounded-2xl [&_svg]:size-7",
} as const;

interface IconBoxProps {
  icon: LucideIcon;
  tone?: Tone;
  size?: keyof typeof SIZES;
  className?: string;
}

/** A coloured square with an icon in it: the left side of a list row, the top of a stat card. */
export function IconBox({ icon: Icon, tone = "brand", size = "md", className }: IconBoxProps) {
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center", SIZES[size], TONE_BOX[tone], className)}>
      <Icon />
    </span>
  );
}
