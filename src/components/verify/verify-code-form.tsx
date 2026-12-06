"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { isBankCode, normalizeBankCode } from "@/lib/reports/bank-code";

/** "Check another code": the code is typed from paper, so spaces and small letters are fine. */
export function VerifyCodeForm({ initial = "" }: { initial?: string }) {
  const t = useTranslations("verify");
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [value, setValue] = useState(initial);
  const [invalid, setInvalid] = useState(false);

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = normalizeBankCode(value);
    if (!isBankCode(code)) return setInvalid(true);
    setInvalid(false);
    router.push(`/verify/${code}`);
  }

  return (
    <form onSubmit={check} className="space-y-3" noValidate>
      <div className="space-y-2">
        <Label htmlFor={inputId} className="text-base font-medium">
          {t("codeLabel")}
        </Label>
        <Input
          id={inputId}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={14}
          placeholder="ABCDE FGHIJ"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          className="money h-12 text-lg tracking-widest"
        />
        {invalid && (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {t("invalidCode")}
          </p>
        )}
      </div>
      <Button type="submit" className="h-12 w-full sm:w-auto">
        {t("check")}
      </Button>
    </form>
  );
}
