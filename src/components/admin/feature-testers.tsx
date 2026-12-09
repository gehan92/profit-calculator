"use client";

import { Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import {
  loadFeatureDetails,
  removeFeatureTester,
  setFeatureTester,
  type TesterChangeResult,
} from "@/actions/admin/feature-testers";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { AdminFeatureTester, AuditRow } from "@/lib/admin/admin-repository";
import { auditActionLabel, auditSummary, auditTarget, auditWho } from "@/lib/admin/audit-format";
import { formatAdminDateTime } from "@/lib/admin/format";
import { cn } from "@/lib/utils";

const ERRORS = {
  invalid: "Please type one full email address.",
  notAllowed: "You are not allowed to change features.",
  notFound: "No user has exactly this email. They must create an account first.",
  failed: "It did not work. Please try again.",
} as const;

type Load = { state: "idle" | "loading" | "error" } | { state: "ready"; testers: AdminFeatureTester[]; changes: AuditRow[] };

/**
 * Admin → Features → one switch: the people it is turned On or Off for one by one
 * (beta testers), and the last changes made to it. Loaded only when the section is
 * opened, so the list of switches stays fast. Contact details are masked; a tester
 * is added by their exact email.
 */
export function FeatureTesters({ flagKey, flagName }: { flagKey: string; flagName: string }) {
  const id = useId();
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function open() {
    if (load.state !== "idle") return;
    setLoad({ state: "loading" });
    const result = await loadFeatureDetails(flagKey);
    setLoad(result.ok ? { state: "ready", testers: result.testers, changes: result.changes } : { state: "error" });
  }

  /** Shows the new tester list, and re-reads the change log (the change just made is in it). */
  async function after(result: TesterChangeResult, done: string) {
    if (!result.ok) {
      toast.error(ERRORS[result.error]);
      return;
    }
    toast.success(done);
    if (!result.auditSaved) toast.warning("Done, but the audit log row could not be saved.");
    const details = await loadFeatureDetails(flagKey);
    setLoad(details.ok ? { state: "ready", testers: details.testers, changes: details.changes } : { state: "ready", testers: result.testers, changes: [] });
  }

  async function add(event: { preventDefault: () => void }, enabled: boolean) {
    event.preventDefault();
    if (busy || email.trim() === "") return;
    setBusy(true);
    try {
      const result = await setFeatureTester(flagKey, email, enabled);
      await after(result, enabled ? "Switched on for this person" : "Switched off for this person");
      if (result.ok) setEmail("");
    } finally {
      setBusy(false);
    }
  }

  async function remove(tester: AdminFeatureTester) {
    if (busy) return;
    setBusy(true);
    try {
      await after(await removeFeatureTester(flagKey, tester.userId), "Removed from the testers");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="group rounded-xl border bg-card" onToggle={(event) => event.currentTarget.open && void open()}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        Testers and change log
        <span className="ml-2 hidden text-xs font-normal text-muted-foreground sm:inline">who has it just for them</span>
      </summary>

      <div className="space-y-5 border-t p-4">
        {(load.state === "idle" || load.state === "loading") && <p className="text-sm text-muted-foreground">Loading…</p>}
        {load.state === "error" && <p role="alert" className="text-sm text-destructive">Could not load this. Please close it and open it again.</p>}

        {load.state === "ready" && (
          <>
            <section aria-labelledby={`${id}-testers`} className="space-y-3">
              <h3 id={`${id}-testers`} className="text-sm font-semibold">Testers</h3>
              <p className="text-xs text-muted-foreground">
                A tester has {flagName} switched On (or Off) for them alone, whatever the status above says. An Off switch is still Off for everyone.
              </p>

              {load.testers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No testers yet.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {load.testers.map((tester) => (
                    <li key={tester.userId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span className="min-w-0 break-all">
                        {tester.emailMasked ?? `User ${tester.userId.slice(0, 8)}`}
                        <span className={cn("ml-2 rounded-full px-2 py-0.5 text-xs font-semibold", tester.enabled ? "bg-profit-soft text-profit" : "bg-loss-soft text-loss")}>
                          {tester.enabled ? "On for them" : "Off for them"}
                        </span>
                      </span>
                      <Button type="button" variant="ghost" className="h-10" disabled={busy} onClick={() => void remove(tester)} aria-label={`Remove ${tester.emailMasked ?? tester.userId} from the testers`}>
                        <Trash2Icon aria-hidden="true" className="size-4" />
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              <form className="space-y-2" onSubmit={(event) => void add(event, true)}>
                <Label htmlFor={`${id}-email`} className="text-sm font-medium">Add a tester by their exact email</Label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id={`${id}-email`}
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                    autoComplete="off"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 sm:max-w-xs"
                  />
                  <Button type="submit" className="h-11 px-5" disabled={busy || email.trim() === ""}>Switch on for them</Button>
                  <Button type="button" variant="outline" className="h-11 bg-card px-5" disabled={busy || email.trim() === ""} onClick={(event) => void add(event, false)}>
                    Switch off for them
                  </Button>
                </div>
              </form>
            </section>

            <section aria-labelledby={`${id}-log`} className="space-y-2">
              <h3 id={`${id}-log`} className="text-sm font-semibold">Change log</h3>
              {load.changes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
              ) : (
                <ul className="divide-y rounded-lg border text-sm">
                  {load.changes.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2">
                      <span className="min-w-0">
                        <span className="font-medium">{auditActionLabel(row.action)}</span>
                        <span className="text-muted-foreground"> by {auditWho(row)}</span>
                        {row.action === "feature.tester" && auditTarget(row) && <span className="text-muted-foreground"> · {auditTarget(row)}</span>}
                        {auditSummary(row) && <span className="block break-words text-xs text-muted-foreground">{auditSummary(row)}</span>}
                      </span>
                      <time dateTime={row.createdAt} className="text-xs whitespace-nowrap text-muted-foreground">{formatAdminDateTime(row.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </details>
  );
}
