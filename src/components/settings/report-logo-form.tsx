"use client";

import { ImageIcon, SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { removeReportLogo, saveReportLogo, type LogoResult } from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { LOGO_MAX_BYTES } from "@/lib/reports/logo-file";

interface ReportLogoFormProps {
  /** The logo now in use, as a picture ready to draw, or `null`. */
  logo: string | null;
  /** The shop is on Pro: a logo can be added or changed. */
  canUseLogo: boolean;
}

/**
 * Settings → Report details → Logo (spec D10, Pro): a PNG or JPG of up to 500 KB that
 * is printed at the top of the reports. A shop that is not on Pro sees what the logo
 * is and how to get it; a shop that left Pro can still take its logo away.
 */
export function ReportLogoForm({ logo, canUseLogo }: ReportLogoFormProps) {
  const t = useTranslations("reportSettings.logo");
  const fileId = useId();
  const hintId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(logo);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null;
    if (chosen && chosen.size > LOGO_MAX_BYTES) {
      toast.error(t("tooBig"));
      event.target.value = "";
      setFile(null);
      return;
    }
    setFile(chosen);
  }

  function say(result: LogoResult, done: string) {
    if (result.ok) toast.success(done);
    else toast.error(t(`errors.${result.error}`));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    if (!navigator.onLine) return void toast.error(t("errors.saveFailed"));

    setBusy("save");
    try {
      const body = new FormData();
      body.set("logo", file);
      const result = await saveReportLogo(body);
      say(result, t("saved"));
      if (result.ok) {
        setPreview(URL.createObjectURL(file));
        setFile(null);
        if (input.current) input.current.value = "";
      }
    } catch {
      toast.error(t("errors.saveFailed"));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!navigator.onLine) return void toast.error(t("errors.saveFailed"));
    setBusy("remove");
    try {
      const result = await removeReportLogo();
      say(result, t("removed"));
      if (result.ok) setPreview(null);
    } catch {
      toast.error(t("errors.saveFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- the person's own small picture: nothing to optimise
            <img src={preview} alt={t("previewAlt")} className="size-full object-contain" />
          ) : (
            <ImageIcon aria-hidden="true" className="size-8 text-muted-foreground" />
          )}
        </div>
        <p className="text-sm text-pretty text-muted-foreground">{preview ? t("inUse") : t("none")}</p>
      </div>

      {canUseLogo ? (
        <form onSubmit={save} className="space-y-3" noValidate>
          <div className="space-y-2">
            <Label htmlFor={fileId} className="text-base font-medium">
              {t("choose")}
            </Label>
            <input
              ref={input}
              id={fileId}
              type="file"
              accept="image/png,image/jpeg"
              onChange={choose}
              aria-describedby={hintId}
              className="block w-full rounded-xl border border-input bg-background p-3 text-base file:me-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:font-medium file:text-primary"
            />
            <p id={hintId} className="text-sm text-muted-foreground">
              {t("hint")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" className="h-12 px-6" disabled={!file || busy !== null}>
              {busy === "save" ? t("saving") : t("save")}
            </Button>
            {preview && (
              <Button type="button" variant="outline" className="h-12 bg-background px-6" onClick={remove} disabled={busy !== null}>
                {busy === "remove" ? t("removing") : t("remove")}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
          <p className="flex items-start gap-2 text-sm text-pretty">
            <SparklesIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            {t("proOnly")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="h-11">
              <Link href="/account?tab=plan">{t("upgrade")}</Link>
            </Button>
            {preview && (
              <Button type="button" variant="outline" className="h-11 bg-background" onClick={remove} disabled={busy !== null}>
                {busy === "remove" ? t("removing") : t("remove")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
