"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { authRoutes, safeNextPath } from "@/lib/auth/routes";

/**
 * The way between the two pages (Part C1.7): "New here? Create free account"
 * on Log in, "Already have an account? Log in" on Create free account. It is a
 * real button under the card, not a small line of text, so nobody has to hunt
 * for it. It keeps `?next=`, so a person who was on their way somewhere still
 * gets there.
 */
export function AuthSwitchLink({ mode }: { mode: "login" | "signup" }) {
  const tLogin = useTranslations("login");
  const tSignup = useTranslations("signup");
  const searchParams = useSearchParams();

  const next = safeNextPath(searchParams.get("next"), "");
  const href = {
    pathname: mode === "login" ? authRoutes.signup : authRoutes.login,
    ...(next ? { query: { next } } : {}),
  };
  const t = mode === "login" ? tLogin : tSignup;

  return (
    <div className="space-y-3 text-center">
      <p className="text-pretty text-muted-foreground">{t("switchPrompt")}</p>
      {/* Sinhala and Tamil labels are long: let the button wrap instead of cutting the text. */}
      <Button
        asChild
        variant="outline"
        className="h-auto min-h-11 w-full py-2 text-center leading-tight whitespace-normal"
      >
        <Link href={href}>{t("switchAction")}</Link>
      </Button>
    </div>
  );
}
