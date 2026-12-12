import { LockKeyholeIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthIntroBanner, AuthSidePanel } from "@/components/auth/auth-side-panel";
import { AuthSwitchLink } from "@/components/auth/auth-switch-link";
import { Skeleton } from "@/components/ui/skeleton";
import { publicRoutes } from "@/config/site";
import { Link } from "@/i18n/navigation";

const LEGAL_LINK_CLASS = "font-medium text-primary underline underline-offset-4";

/**
 * The page behind both "Log in" and "Create free account" (Part C1.7): the
 * same card and the same two ways in (Google, a link by email), but each page
 * has its own title, its own side panel and its own short note, so a returning
 * person and a new person are not looking at the same screen. Logged-in people
 * never see it: the proxy sends them on.
 */
export async function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const t = await getTranslations("login");
  const tSignup = await getTranslations("signup");
  const title = mode === "login" ? t("title") : tSignup("title");
  const subtitle = mode === "login" ? t("subtitle") : tSignup("subtitle");

  return (
    <div className="mx-auto grid w-full max-w-page gap-8 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-12 lg:px-8">
      <AuthSidePanel mode={mode} />

      <div className="mx-auto w-full max-w-md self-center lg:max-w-lg">
        <AuthIntroBanner mode={mode} />

        <div className="rounded-2xl border bg-card p-6 shadow-card sm:p-8">
          <div className="mb-8 space-y-2 text-center">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-balance">{title}</h1>
            <p className="text-pretty text-muted-foreground">{subtitle}</p>
          </div>

          {/* The form reads ?next= and ?error= from the address, so it streams in. */}
          <Suspense fallback={<AuthFormSkeleton />}>
            <AuthForm mode={mode} />
          </Suspense>

          {/* Honest about what happens next. On Create free account the wide panel already lists the steps. */}
          {mode === "login" ? (
            <p className="mt-5 text-center text-sm text-pretty text-muted-foreground">{t("firstTime")}</p>
          ) : (
            <p className="mt-5 text-center text-sm text-pretty text-muted-foreground lg:hidden">
              {tSignup("nextSteps")}
            </p>
          )}

          <div className="mt-6 border-t pt-5">
            <Suspense
              fallback={
                <div aria-hidden="true" className="space-y-3">
                  <Skeleton className="mx-auto h-6 w-1/3" />
                  <Skeleton className="h-11 w-full rounded-lg" />
                </div>
              }
            >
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
