"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { toast } from "sonner";
import { setBankCheckOff } from "@/actions/reports";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface BankCheckSwitchProps {
  id: string;
  /** The owner switched the code off. */
  off: boolean;
  /** The code has run out of days: switching it does nothing more. */
  expired: boolean;
}

/**
 * The On / Off switch of one bank check code (spec D10). Off: the public check page
 * says "Switched off by the owner" and shows no numbers. Owner only.
 */
export function BankCheckSwitch({ id, off, expired }: BankCheckSwitchProps) {
  const t = useTranslations("reports.bankChecks");
  const switchId = useId();
  const [isOff, setIsOff] = useState(off);
  const [saving, setSaving] = useState(false);

  async function change(on: boolean) {
    if (!navigator.onLine) return void toast.error(t("offline"));
    const before = isOff;
    setIsOff(!on);
    setSaving(true);
    try {
      const result = await setBankCheckOff({ id, off: !on });
      if (!result.ok) {
        setIsOff(before);
        toast.error(t("failed"));
      }
    } catch {
      setIsOff(before);
      toast.error(t("failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-11 items-center gap-3">
      <Label htmlFor={switchId} className="text-sm font-medium">
        {isOff ? t("off") : t("on")}
      </Label>
      <Switch id={switchId} checked={!isOff} onCheckedChange={change} disabled={saving || expired} />
    </div>
  );
}
