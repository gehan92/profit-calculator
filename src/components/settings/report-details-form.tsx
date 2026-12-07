"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { saveReportDetails } from "@/actions/reports";
import { useDateLabels } from "@/components/use-date-labels";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { REPORT_DETAILS_LIMITS, type ReportDetails } from "@/lib/reports/report-details";
import { cn } from "@/lib/utils";

const FIELD_CLASS = cn(
  "h-14 w-full rounded-xl border border-input bg-card px-4 text-base transition-colors outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
  "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
);

interface ReportDetailsFormProps {
  initial: ReportDetails;
  /** 1 = January … 12 = December. */
  initialYearStartMonth: number;
}

/**
 * Settings → Report details (spec D10): what is printed at the top of the
 * reports (owner name, address, phone, registration number), whether entry
 * notes are included, and the month the tax year starts in. Nothing is printed
 * that is not typed here.
 */
export function ReportDetailsForm({ initial, initialYearStartMonth }: ReportDetailsFormProps) {
  const t = useTranslations("reportSettings");
  const dates = useDateLabels();
  const ids = { owner: useId(), address: useId(), phone: useId(), registration: useId(), notes: useId(), year: useId() };

  const [ownerName, setOwnerName] = useState(initial.ownerName);
  const [address, setAddress] = useState(initial.address);
  const [phone, setPhone] = useState(initial.phone);
  const [registrationNo, setRegistrationNo] = useState(initial.registrationNo);
  const [includeNotes, setIncludeNotes] = useState(initial.includeNotes);
  const [yearStartMonth, setYearStartMonth] = useState(initialYearStartMonth);
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) {
      toast.error(t("saveFailed"));
      return;
    }

    setSaving(true);
    try {
      const result = await saveReportDetails({ ownerName, address, phone, registrationNo, includeNotes, yearStartMonth });
      if (result.ok) toast.success(t("saved"));
      else toast.error(t(result.error));
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-5 lg:grid-cols-2 lg:items-start" noValidate>
      <div className="space-y-2">
        <Label htmlFor={ids.owner} className="text-base font-medium">
          {t("ownerName")}
        </Label>
        <input
          id={ids.owner}
          type="text"
          value={ownerName}
          maxLength={REPORT_DETAILS_LIMITS.ownerName}
          autoComplete="name"
          onChange={(event) => setOwnerName(event.target.value)}
          className={FIELD_CLASS}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={ids.address} className="text-base font-medium">
          {t("address")}
        </Label>
        <textarea
          id={ids.address}
          value={address}
          rows={3}
          maxLength={REPORT_DETAILS_LIMITS.address}
          autoComplete="street-address"
          onChange={(event) => setAddress(event.target.value)}
          className={cn(FIELD_CLASS, "h-auto py-3")}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={ids.phone} className="text-base font-medium">
          {t("phone")}
        </Label>
        <input
          id={ids.phone}
          type="tel"
          inputMode="tel"
          value={phone}
          maxLength={REPORT_DETAILS_LIMITS.phone}
          autoComplete="tel"
          onChange={(event) => setPhone(event.target.value)}
          className={FIELD_CLASS}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={ids.registration} className="text-base font-medium">
          {t("registrationNo")}
        </Label>
        <input
          id={ids.registration}
          type="text"
          value={registrationNo}
          maxLength={REPORT_DETAILS_LIMITS.registrationNo}
          onChange={(event) => setRegistrationNo(event.target.value)}
          className={FIELD_CLASS}
        />
      </div>

      <div className="flex min-h-12 items-start gap-3">
        <input
          id={ids.notes}
          type="checkbox"
          checked={includeNotes}
          onChange={(event) => setIncludeNotes(event.target.checked)}
          aria-describedby={`${ids.notes}-hint`}
          className="mt-1 size-6 shrink-0 accent-primary"
        />
        <div>
          <Label htmlFor={ids.notes} className="text-base font-medium">
            {t("includeNotes")}
          </Label>
          <p id={`${ids.notes}-hint`} className="text-sm text-muted-foreground">
            {t("includeNotesHint")}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={ids.year} className="text-base font-medium">
          {t("yearStart")}
        </Label>
        <select
          id={ids.year}
          value={yearStartMonth}
          onChange={(event) => setYearStartMonth(Number(event.target.value))}
          aria-describedby={`${ids.year}-hint`}
          className={FIELD_CLASS}
        >
          {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
            <option key={month} value={month}>
              {dates.monthLong(`2026-${String(month).padStart(2, "0")}`)}
            </option>
          ))}
        </select>
        <p id={`${ids.year}-hint`} className="text-sm text-muted-foreground">
          {t("yearStartHint")}
        </p>
      </div>

      <Button type="submit" className="w-full text-base sm:w-auto sm:justify-self-start sm:px-8 lg:col-span-2" disabled={saving}>
        {saving ? t("saving") : t("save")}
      </Button>
    </form>
  );
}
