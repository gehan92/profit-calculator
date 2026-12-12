import { BadgeCheckIcon, LanguagesIcon, LockKeyholeIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthSwitchLink } from "@/components/auth/auth-switch-link";
import { Skeleton } from "@/components/ui/skeleton";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";

const LEGAL_LINK_CLASS = "font-medium text-primary underline underline-offset-4";

/**
 * The page behind both "Log in" and "Create free account" (Part C1.7): the
 * same card and the same buttons, with their own title and words. Logged-in
 * people never see it: the proxy sends them on.
 */
export async function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const t = await getTranslations("login");
  const tSignup = await getTranslations("signup");
  const tHome = await getTranslations("home");
  const title = mode === "login" ? t("title") : tSignup("title");
  const subtitle = mode === "login" ? t("subtitle") : tSignup("subtitle");

  // The same promises as the home page, so the wide screen is not an empty strip beside the card.
  const promises = [
    { icon: LockKeyholeIcon, text: tHome("trustPrivate") },
    { icon: BadgeCheckIcon, text: tHome("trustNoAds") },
    { icon: LanguagesIcon, text: tHome("trustLanguages") },
  ];

  return (
    <div className="mx-auto grid w-full max-w-page gap-8 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12 lg:px-8">
      {/* Only a picture for wide screens: the real title and form are in the card, so screen readers skip this. */}
      <div
        aria-hidden="true"
        className="hidden flex-col justify-center gap-6 rounded-3xl bg-primary-deep p-10 text-primary-foreground lg:flex xl:p-16"
      >
        <p className="text-4xl leading-[1.1] font-bold tracking-tight text-balance xl:text-5xl">
          {tHome("heroTitle")}
        </p>
        <p className="max-w-md text-lg text-pretty text-primary-foreground/85">{tHome("heroSubtitle")}</p>
        <ul className="space-y-3 pt-2">
          {promises.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-primary-foreground/90">
              <Icon className="size-5 shrink-0" />
              {text}
            </li>
          ))}
        </ul>
      </div>

      <div className="mx-auto w-full max-w-md self-center lg:max-w-lg">
        <div className="rounded-2xl border bg-card p-6 shadow-card sm:p-8">
          <div className="mb-8 space-y-2 text-center">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-balance">{title}</h1>
            <p className="text-pretty text-muted-foreground">{subtitle}</p>
          </div>

          {/* The form reads ?next= and ?error= from the address, so it streams in. */}
          <Suspense fallback={<AuthFormSkeleton />}>
            <AuthForm mode={mode} />
          </Suspense>

          <div className="mt-6 border-t pt-5">
            <Suspense fallback={<Skeleton aria-hidden="true" className="mx-auto h-6 w-3/4" />}>
              <AuthSwitchLink mode={mode} />
            </Suspense>
          </div>
        </div>

        <p className="mt-6 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <LockKeyholeIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("privacy")}
        </p>

        <p className="mt-3 text-center text-sm text-muted-foreground">
          {t.rich("agree", {
            terms: (text) => (
              <Link href={publicRoutes.terms} className={LEGAL_LINK_CLASS}>
                {text}
              </Link>
            ),
            privacy: (text) => (
              <Link href={publicRoutes.privacy} className={LEGAL_LINK_CLASS}>
                {text}
              </Link>
            ),
          })}
        </p>
      </div>
    </div>
  );
}

function AuthFormSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-lg" />
    </div>
  );
}
