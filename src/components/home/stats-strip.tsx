import { GiftIcon, LanguagesIcon, MegaphoneOffIcon, TimerIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { IconBox } from "@/components/ui/icon-box";
import { Reveal } from "./reveal";

const STATS = [
  { id: "stat1", icon: TimerIcon, tone: "brand" },
  { id: "stat2", icon: LanguagesIcon, tone: "violet" },
  { id: "stat3", icon: MegaphoneOffIcon, tone: "warning" },
  { id: "stat4", icon: GiftIcon, tone: "profit" },
] as const;

/** Four quick facts in one white strip under the hero. */
export async function StatsStrip() {
  const t = await getTranslations("home.stats");

  return (
    <Reveal>
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-card lg:grid-cols-4">
        {STATS.map(({ id, icon, tone }) => (
          <li key={id} className="flex items-center gap-3 bg-card p-4 sm:gap-4 sm:p-6">
            <IconBox icon={icon} tone={tone} size="lg" className="hidden sm:flex" />
            <span className="min-w-0 space-y-1">
              <span className="block text-2xl leading-none font-bold tracking-tight text-primary sm:text-3xl">
                {t(`${id}.value`)}
              </span>
              <span className="block text-sm text-pretty text-muted-foreground">{t(`${id}.label`)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}
