"use client";

import { BanIcon, CrownIcon, LogOutIcon, MailIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  blockUser,
  deleteUser,
  giveFreePro,
  removeFreePro,
  sendLoginHelp,
  signOutEverywhere,
  unblockUser,
  type AdminGrantProResult,
  type AdminUserActionResult,
} from "@/actions/admin/users";
import { GiveProDialog } from "@/components/admin/give-pro-dialog";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TypedConfirmDialog } from "@/components/ui/typed-confirm-dialog";
import { adminActionError } from "@/lib/admin/action-errors";
import { adminRoutes } from "@/lib/admin/admin-roles";
import { formatAdminDate } from "@/lib/admin/format";

interface UserActionsProps {
  user: { id: string; hasEmail: boolean; name: string; blocked: boolean };
  /** Block, unblock and delete: Admin only, and never for yourself or another Admin. */
  canManage: boolean;
  /** Login help: Support and Admin. */
  canLoginHelp: boolean;
  /** Give or take back a free Pro: Admin only. */
  canPlans: boolean;
  /** Sign a user out of every device: Admin only, never yourself. */
  canSignOut: boolean;
  /** The plan now: a paid Pro is never changed here, only a Pro given by hand. */
  plan: { tier: string; gateway: string | null };
}


/**
 * The buttons on a user's page (Part C2 "Admin — User detail": Block, Delete,
 * Login help). Deleting asks you to type the user's email (Part C1.6). Every
 * action is checked again on the server and written to the audit log.
 */
export function UserActions({ user, canManage, canLoginHelp, canPlans, canSignOut, plan }: UserActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<"block" | "unblock" | "delete" | "login" | "givePro" | "removePro" | "signOut" | null>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [givingPro, setGivingPro] = useState(false);
  const [removingPro, setRemovingPro] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const hasGivenPro = plan.tier !== "free" && plan.gateway === "manual";
  const canGive = canPlans && (plan.tier === "free" || hasGivenPro);

  /** Runs one action, then shows what happened. Returns true when it worked. */
  async function run(kind: NonNullable<typeof busy>, action: () => Promise<AdminUserActionResult | AdminGrantProResult>, done: string): Promise<boolean> {
    setBusy(kind);
    try {
      const result = await action();
      if (!result.ok) {
        toast.error(adminActionError(result.error));
        return false;
      }
      toast.success(done);
      if (!result.auditSaved) toast.warning("Done, but the audit log row could not be saved.");
      return true;
    } catch {
      toast.error(adminActionError("failed"));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function block() {
    setConfirmBlock(false);
    if (await run("block", () => blockUser(user.id), "User blocked")) router.refresh();
  }

  async function unblock() {
    if (await run("unblock", () => unblockUser(user.id), "User unblocked")) router.refresh();
  }

  async function givePro(input: { months: number; reason: string }) {
    let until = "";
    const worked = await run(
      "givePro",
      async () => {
        const result = await giveFreePro(user.id, input);
        if (result.ok) until = formatAdminDate(result.endsAt);
        return result;
      },
      "Pro given",
    );
    if (worked) {
      setGivingPro(false);
      toast.message(`Pro now lasts until ${until}.`);
      router.refresh();
    }
  }

  async function removePro(reason: string) {
    if (await run("removePro", () => removeFreePro(user.id, reason), "Pro taken away")) {
      setRemovingPro(false);
      router.refresh();
    }
  }

  async function signOut() {
    setConfirmSignOut(false);
    await run("signOut", () => signOutEverywhere(user.id), "Signed out of every device");
  }

  async function remove(typedEmail: string) {
    if (await run("delete", () => deleteUser(user.id, typedEmail), "User deleted")) {
      router.replace(adminRoutes.users);
    } else {
      setConfirmDelete(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canLoginHelp && (
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-card"
          disabled={busy !== null || !user.hasEmail}
          onClick={() => void run("login", () => sendLoginHelp(user.id), "Login link sent")}
        >
          <MailIcon data-icon="inline-start" aria-hidden="true" />
          {busy === "login" ? "Sending…" : "Send login link"}
        </Button>
      )}

      {canGive && (
        <Button type="button" variant="outline" className="h-11 bg-card" disabled={busy !== null} onClick={() => setGivingPro(true)}>
          <CrownIcon data-icon="inline-start" aria-hidden="true" />
          {hasGivenPro ? "Add Pro time…" : "Give free Pro…"}
        </Button>
      )}

      {canPlans && hasGivenPro && (
        <Button type="button" variant="outline" className="h-11 bg-card" disabled={busy !== null} onClick={() => setRemovingPro(true)}>
          Remove given Pro…
        </Button>
      )}

      {canSignOut && (
        <Button type="button" variant="outline" className="h-11 bg-card" disabled={busy !== null} onClick={() => setConfirmSignOut(true)}>
          <LogOutIcon data-icon="inline-start" aria-hidden="true" />
          {busy === "signOut" ? "Signing out…" : "Sign out everywhere"}
        </Button>
      )}

      {canManage &&
        (user.blocked ? (
          <Button type="button" variant="outline" className="h-11 bg-card" disabled={busy !== null} onClick={() => void unblock()}>
            <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
            {busy === "unblock" ? "Unblocking…" : "Unblock"}
          </Button>
        ) : (
          <Button type="button" variant="outline" className="h-11 bg-card" disabled={busy !== null} onClick={() => setConfirmBlock(true)}>
            <BanIcon data-icon="inline-start" aria-hidden="true" />
            Block
          </Button>
        ))}

      {canManage && (
        <Button
          type="button"
          variant="outline"
          className="h-11 border-destructive/40 bg-card text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={busy !== null}
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2Icon data-icon="inline-start" aria-hidden="true" />
          Delete…
        </Button>
      )}

      <GiveProDialog key={String(givingPro)} open={givingPro} onOpenChange={setGivingPro} name={user.name} extending={hasGivenPro} busy={busy === "givePro"} onConfirm={(input) => void givePro(input)} />

      <ReasonDialog
        key={`remove-${String(removingPro)}`}
        open={removingPro}
        onOpenChange={setRemovingPro}
        title={`Take away ${user.name}'s given Pro?`}
        description="They go back to the Free plan now. Nothing they saved is deleted. A Pro they pay for is not touched."
        reasonLabel="Why are you taking it away? (saved in the audit log)"
        confirmLabel="Take it away"
        busyLabel="Saving…"
        busy={busy === "removePro"}
        destructive
        onConfirm={(reason) => void removePro(reason)}
      />

      <ConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title={`Sign ${user.name} out everywhere?`}
        description="Every phone and laptop they are logged in on must log in again. A page they already have open may keep working for up to an hour."
        confirmLabel="Yes, sign out"
        cancelLabel="Cancel"
        onConfirm={() => void signOut()}
      />

      <ConfirmDialog
        open={confirmBlock}
        onOpenChange={setConfirmBlock}
        title={`Block ${user.name}?`}
        description="They will see “Your account is paused” and cannot add records. You can unblock them at any time."
        confirmLabel="Yes, block"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => void block()}
      />

      <TypedConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${user.name}?`}
        description="Their login, their shops and every record in them are deleted for ever. This cannot be undone."
        typeLabel="Type the user's full email address (the one they gave you)"
        placeholder="name@example.com"
        isConfirmed={(typed) => typed.trim().includes("@")}
        confirmLabel="Delete everything"
        cancelLabel="Cancel"
        busyLabel="Deleting…"
        busy={busy === "delete"}
        destructive
        onConfirm={(typed) => void remove(typed)}
      />
    </div>
  );
}
