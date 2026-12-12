import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

interface SectionHeadingProps {
  id: string;
  title: string;
  subtitle?: string;
  className?: string;
}

/** The centred title and one short line that start every home page section. */
export function SectionHeading({ id, title, subtitle, className }: SectionHeadingProps) {
  return (
    <Reveal className={cn("mx-auto mb-10 max-w-2xl space-y-3 text-center lg:mb-14", className)}>
      <h2 id={id} className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
        {title}
      </h2>
      {subtitle && <p className="text-lg text-pretty text-muted-foreground">{subtitle}</p>}
    </Reveal>
  );
}
