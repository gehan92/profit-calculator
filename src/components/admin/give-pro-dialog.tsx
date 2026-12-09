"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { GRANT_MONTH_CHOICES, GRANT_MAX_MONTHS } from "@/lib/admin/plan-grant";
import { cn } from "@/lib/utils";

interface GiveProDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The user's name as the panel shows it (masked), for the title. */
  name: string;
  /** True when the user already has a given Pro: the months are added to it. */
  extending: boolean;
  busy: boolean;
  onConfirm: (input: { months: number; reason: string }) => void;
}

const FIELD = cn(
  "h-12 w-full rounded-xl border border-input bg-card px-4 text-base outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

/**
 * "Give free Pro": choose how many months and say why (the reason goes into the audit
 * log). The quick choices are 1, 3, 6 and 12 months; "Other" takes up to 24.
 */
export function GiveProDialog({ open, onOpenChange, name, extending, busy, onConfirm }: GiveProDialogProps) {
  const id = useId();
  const [choice, setChoice] = useState<number | "other">(3);
  const [other, setOther] = useState("");
  const [reason, setReason] = useState("");

  const otherNumber = Number(other);
  const months = choice === "other" ? otherNumber : choice;
  const monthsValid = Number.isInteger(months) && months >= 1 && months <= GRANT_MAX_MONTHS;
  const reasonValid = reason.trim().length >= 3;

  function changeOpen(next: boolean) {
    if (busy) return;
    onOpenChange(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (monthsValid && reasonValid && !busy) onConfirm({ months, reason: reason.trim() });
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-lg leading-snug">{extending ? `Add Pro time for ${name}` : `Give ${name} free Pro`}</DialogTitle>
            <DialogDescription className="text-base">
              {extending
                ? "The months are added after the end of the Pro they already have."
                : "They get every Pro feature for these months, then go back to Free. Nothing is deleted."}
            </DialogDescription>
          </DialogHeader>

          <fieldset className="space-y-2">
            <legend className="text-base font-medium">How long?</legend>
            <div className="flex flex-wrap gap-2">
              {GRANT_MONTH_CHOICES.map((value) => (
                <label
                  key={value}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center rounded-xl border px-4 text-base font-medium has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40",
                    choice === value ? "border-primary bg-primary-soft text-secondary-foreground" : "bg-card",
                  )}
                >
                  <input type="radio" name={`${id}-months`} className="sr-only" checked={choice === value} onChange={() => setChoice(value)} />
                  {value} {value === 1 ? "month" : "months"}
                </label>
              ))}
              <label
                className={cn(
                  "flex min-h-11 cursor-pointer items-center rounded-xl border px-4 text-base font-medium has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/40",
                  choice === "other" ? "border-primary bg-primary-soft text-secondary-foreground" : "bg-card",
                )}
              >
                <input type="radio" name={`${id}-months`} className="sr-only" checked={choice === "other"} onChange={() => setChoice("other")} />
                Other
              </label>
            </div>
            {choice === "other" && (
              <div className="max-w-48 space-y-1">
                <Label htmlFor={`${id}-other`} className="text-sm">Months (1 to {GRANT_MAX_MONTHS})</Label>
                <input
                  id={`${id}-other`}
                  inputMode="numeric"
                  value={other}
                  onChange={(event) => setOther(event.target.value.replace(/\D/g, "").slice(0, 2))}
                  aria-invalid={!monthsValid || undefined}
                  className={FIELD}
                />
              </div>
            )}
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor={`${id}-reason`} className="text-base font-medium">Why? (saved in the audit log)</Label>
            <input
              id={`${id}-reason`}
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              placeholder="For example: beta tester, partner, thank-you"
              autoComplete="off"
              className={FIELD}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="h-auto min-h-12 bg-card py-2" onClick={() => changeOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" className="h-auto min-h-12 py-2" disabled={!monthsValid || !reasonValid || busy}>
              {busy ? "Saving…" : extending ? "Add the time" : "Give Pro"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
