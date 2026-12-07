"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { saveStockSetting } from "@/actions/stock";
import { Switch } from "@/components/ui/switch";
import { useRouter } from "@/i18n/navigation";
import { STOCK_SETTING_KEYS, type StockSettingKey, type StockSettings } from "@/lib/stock/stock-settings";
import { useStockError } from "./use-stock-error";

/**
 * Which stock features this shop uses (spec D11 "Stock settings"). Each starts from
 * the business type; a switch the owner flips is saved at once. When "Count my stock"
 * is off the other switches wait, because nothing else applies.
 */
export function StockSettingsForm({ initial }: { initial: StockSettings }) {
  const t = useTranslations("stock.settings");
  const errorText = useStockError();
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [saving, setSaving] = useState<StockSettingKey | null>(null);

  async function change(key: StockSettingKey, value: boolean) {
    if (!navigator.onLine) return toast.error(t("offline"));
    const before = settings;
    setSettings({ ...settings, [key]: value });
    setSaving(key);
    const result = await saveStockSetting(key, value).catch(() => null);
    setSaving(null);
    if (!result?.ok) {
      setSettings(before);
      return toast.error(errorText(result && !result.ok ? result.error : "saveFailed"));
    }
    toast.success(t("saved"));
    router.refresh();
  }

  return (
    <ul className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      {STOCK_SETTING_KEYS.map((key) => {
        const disabled = saving !== null || (key !== "stock" && !settings.stock);
        const id = `stock-setting-${key}`;
        return (
          <li key={key} className="flex items-start gap-4 rounded-2xl border bg-card p-4 sm:p-5">
            <label htmlFor={id} className="min-w-0 flex-1 space-y-1">
              <span className="block font-medium">{t(`${key}.title`)}</span>
              <span className="block text-sm text-pretty text-muted-foreground">{t(`${key}.body`)}</span>
            </label>
            <Switch id={id} checked={settings[key]} disabled={disabled} onCheckedChange={(value) => void change(key, value)} className="mt-1" />
          </li>
        );
      })}
    </ul>
  );
}
