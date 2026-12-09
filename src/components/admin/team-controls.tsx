"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { addTeamMember, changePlatformRole, type AdminUserActionResult } from "@/actions/admin/users";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { TypedConfirmDialog } from "@/components/ui/typed-confirm-dialog";
import { adminActionError } from "@/lib/admin/action-errors";
import type { PlatformRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

const ROLE_NAMES: Record<PlatformRole, string> = { user: "an ordinary user", support: "Support", admin: "Admin" };

const FIELD = cn(
  "h-11 min-w-0 rounded-xl border border-input bg-card px-3 text-base outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
);

type Change = { to: PlatformRole; typed: boolean };

/**
 * The buttons on one team member's row: Support ↔ Admin, or back to an ordinary user.
 * Giving or taking Admin asks for the person's email to be typed; the server checks it
 * again (and never lets you change your own role or remove the last Admin).
 */
export function TeamMemberControls({ member }: { member: { id: string; name: string; role: PlatformRole; isSelf: boolean } }) {
  const router = useRouter();
  const [change, setChange] = useState<Change | null>(null);
  const [busy, setBusy] = useState(false);

  if (member.isSelf) return <span className="text-sm text-muted-foreground">This is you</span>;

  const options: Change[] =
    member.role === "support"
      ? [
          { to: "admin", typed: true },
          { to: "user", typed: false },
        ]
      : [
          { to: "support", typed: true },
          { to: "user", typed: true },
        ];

  async function apply(typedEmail: string | null) {
    if (!change) return;
    setBusy(true);
    try {
      const result: AdminUserActionResult = await changePlatformRole(member.id, change.to, typedEmail);
      if (!result.ok) {
        toast.error(adminActionError(result.error));
        return;
      }
      toast.success(change.to === "user" ? "Role removed" : `Now ${ROLE_NAMES[change.to]}`);
      if (!result.auditSaved) toast.warning("Done, but the audit log row could not be saved.");
      setChange(null);
      router.refresh();
    } catch {
      toast.error(adminActionError("failed"));
    } finally {
      setBusy(false);
    }
  }

  const label = (option: Change) => (option.to === "user" ? "Remove role…" : option.to === "admin" ? "Make Admin…" : "Make Support…");

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <Button key={option.to} type="button" variant="outline" className="h-10 bg-card" disabled={busy} onClick={() => setChange(option)}>
          {label(option)}
        </Button>
      ))}

      {change?.typed && (
        <TypedConfirmDialog
          open
          onOpenChange={(open) => !open && setChange(null)}
          title={`Make ${member.name} ${ROLE_NAMES[change.to]}?`}
          description={
            change.to === "admin"
              ? "An Admin sees every number on the dashboard, and can block, delete and change plans and settings."
              : "They lose their Admin powers at once."
          }
          typeLabel="Type their full email address to confirm"
          placeholder="name@example.com"
          isConfirmed={(typed) => typed.trim().includes("@")}
          confirmLabel="Yes, change the role"
          cancelLabel="Cancel"
          busyLabel="Saving…"
          busy={busy}
          destructive={change.to !== "admin"}
          onConfirm={(typed) => void apply(typed)}
        />
      )}
      {change && !change.typed && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setChange(null)}
          title={`Take the Support role from ${member.name}?`}
          description="They become an ordinary user and lose access to the admin panel at once."
          confirmLabel="Yes, remove it"
          cancelLabel="Cancel"
          destructive
          onConfirm={() => void apply(null)}
        />
      )}
    </div>
  );
}

/** "Add a team member": the person must already have an account; they are found by their exact email. */
export function AddTeamMember() {
  const router = useRouter();
  const id = useId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"support" | "admin">("support");
  const [confirmAdmin, setConfirmAdmin] = useState(false);
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    try {
      const result = await addTeamMember(email, role);
      if (!result.ok) {
        toast.error(adminActionError(result.error));
        return;
      }
      toast.success(`Added as ${ROLE_NAMES[role]}. They set up two-step login the first time they open the admin panel.`);
      if (!result.auditSaved) toast.warning("Done, but the audit log row could not be saved.");
      setEmail("");
      setConfirmAdmin(false);
      router.refresh();
    } catch {
      toast.error(adminActionError("failed"));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || email.trim() === "") return;
    if (role === "admin") setConfirmAdmin(true);
    else void add();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Label htmlFor={`${id}-email`} className="text-sm font-medium">
        Their exact email (they must already have an account)
      </Label>
      <div className="flex flex-wrap gap-2">
        <input
          id={`${id}-email`}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
          autoComplete="off"
          className={cn(FIELD, "basis-full sm:max-w-sm sm:flex-1 sm:basis-auto")}
        />
        <label className="sr-only" htmlFor={`${id}-role`}>
          Role
        </label>
        <select id={`${id}-role`} value={role} onChange={(event) => setRole(event.target.value as "support" | "admin")} className={FIELD}>
          <option value="support">Support</option>
          <option value="admin">Admin</option>
        </select>
        <Button type="submit" className="h-11 px-6" disabled={busy || email.trim() === ""}>
          {busy ? "Adding…" : "Add"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmAdmin}
        onOpenChange={setConfirmAdmin}
        title="Make this person an Admin?"
        description="An Admin sees every number on the dashboard, and can block, delete and change plans and settings. Only do this for someone you trust."
        confirmLabel="Yes, make them Admin"
        cancelLabel="Cancel"
        onConfirm={() => void add()}
      />
    </form>
  );
}
