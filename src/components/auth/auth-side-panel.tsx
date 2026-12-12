import { BadgeCheckIcon, LanguagesIcon, LockKeyholeIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { ShopScene } from "@/components/home/illustrations";
import { cn } from "@/lib/utils";

const after = (milliseconds: number): CSSProperties => ({ animationDelay: `${milliseconds}ms` });

const PANEL =
  "relative hidden flex-col justify-center gap-8 overflow-hidden rounded-3xl bg-primary-deep p-10 text-primary-foreground lg:flex xl:p-14";
const HEADLINE = "text-4xl leading-[1.1] font-bold tracking-tight text-balance motion-safe:animate-rise xl:text-5xl";

/**
 * The dark panel beside the card on wide screens (Part C1.7). Log in and Create
 * free account no longer share one picture: a returning person sees a welcome
 * back, a new person sees the three steps ahead. It is only a picture for wide
 * screens: the real title and the form are in the card, so screen readers skip it.
 */
export function AuthSidePanel({ mode }: { mode: "login" | "signup" }) {
  return mode === "login" ? <LoginPanel /> : <SignupPanel />;
}

function Glow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-28 -right-28 size-80 rounded-full bg-primary/35 blur-3xl"
    />
  );
}

/**
 * The short dark banner above the card on tablets and phones, where the wide
 * panel is not shown. Without it the two pages would only differ in small
 * print, so a narrow browser window would show the same screen twice.
 */
export async function AuthIntroBanner({ mode }: { mode: "login" | "signup" }) {
  const tLogin = await getTranslations("login");
  const tSignup = await getTranslations("signup");
  const isLogin = mode === "login";

  const steps = [tSignup("step1Title"), tSignup("step2Title"), tSignup("step3Title")];

  return (
    <div
      aria-hidden="true"
      className="relative mb-6 overflow-hidden rounded-2xl bg-primary-deep p-6 text-primary-foreground sm:p-8 lg:hidden"
    >
      <div className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-primary/35 blur-3xl" />
      <div className="relative space-y-2">
        <p className="text-2xl leading-tight font-bold tracking-tight text-balance sm:text-3xl">
          {isLogin ? tLogin("panelTitle") : tSignup("panelTitle")}
        </p>
        <p className="text-pretty text-primary-foreground/85">{isLogin ? tLogin("panelBody") : tSignup("panelBody")}</p>
      </div>

      {isLogin ? null : (
        <ol className="relative mt-5 space-y-2 border-t border-white/15 pt-4 text-sm">
          {steps.map((title, index) => (
            <li key={title} className="flex items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold ring-1 ring-white/25">
                {index + 1}
              </span>
              <span className="min-w-0 font-medium text-pretty">{title}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

async function LoginPanel() {
  const t = await getTranslations("login");

  return (
    <div aria-hidden="true" className={PANEL}>
      <Glow />
      <div className="relative space-y-4">
        <p className={HEADLINE}>{t("panelTitle")}</p>
        <p className="max-w-md text-lg text-pretty text-primary-foreground/85 motion-safe:animate-rise" style={after(150)}>
          {t("panelBody")}
        </p>
      </div>
      <div
        className="relative aspect-[8/5] w-full overflow-hidden rounded-2xl ring-1 ring-white/20 motion-safe:animate-rise"
        style={after(300)}
      >
        <ShopScene />
      </div>
    </div>
  );
}

async function SignupPanel() {
  const t = await getTranslations("signup");
  const tHome = await getTranslations("home");

  const steps = [
    { title: t("step1Title"), body: t("step1Body") },
    { title: t("step2Title"), body: t("step2Body") },
    { title: t("step3Title"), body: t("step3Body") },
  ];
  const promises = [
    { icon: LockKeyholeIcon, text: tHome("trustPrivate") },
    { icon: BadgeCheckIcon, text: tHome("trustNoAds") },
    { icon: LanguagesIcon, text: tHome("trustLanguages") },
  ];

  return (
    <div aria-hidden="true" className={cn(PANEL, "gap-7")}>
      <Glow />
      <div className="relative space-y-4">
        <p className={HEADLINE}>{t("panelTitle")}</p>
        <p className="max-w-md text-lg text-pretty text-primary-foreground/85 motion-safe:animate-rise" style={after(150)}>
          {t("panelBody")}
        </p>
      </div>

      <ol className="relative space-y-5">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-4 motion-safe:animate-rise" style={after(250 + index * 120)}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg font-bold ring-1 ring-white/25">
              {index + 1}
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-lg font-semibold text-balance">{step.title}</p>
              <p className="text-primary-foreground/80 text-pretty">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <ul className="relative space-y-2 border-t border-white/15 pt-5 text-sm">
        {promises.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3 text-primary-foreground/85">
            <Icon className="size-4 shrink-0" />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
