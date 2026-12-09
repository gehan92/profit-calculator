"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  /** The label above the box, e.g. "Why are you taking it away?". */
  reasonLabel: string;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  destructive?: boolean;
  onConfirm: (reason: string) => void;
}

/** A confirmation that also asks for a short reason (3 to 200 letters), which goes into the audit log. */
export function ReasonDialog({ open, onOpenChange, title, description, reasonLabel, confirmLabel, busyLabel, busy, destructive = false, onConfirm }: ReasonDialogProps) {
  const id = useId();
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= 3;

  function changeOpen(next: boolean) {
    if (busy) return;
    onOpenChange(next);
    if (!next) setReason("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && !busy) onConfirm(reason.trim());
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-lg leading-snug">{title}</DialogTitle>
            <DialogDescription className="text-base">{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={id} className="text-base font-medium">{reasonLabel}</Label>
            <input
              id={id}
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              autoComplete="off"
              className={cn(
                "h-12 w-full rounded-xl border border-input bg-card px-4 text-base outline-none",
                "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
              )}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-auto min-h-12 bg-card py-2" onClick={() => changeOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} className="h-auto min-h-12 py-2" disabled={!valid || busy}>
              {busy ? busyLabel : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
