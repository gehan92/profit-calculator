import { AUDIT_ACTIONS, type AuditAction } from "./audit-log";
import type { AuditRow } from "./admin-repository";

/** Plain words for each action, for the audit log page and its filter. */
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  "user.block": "Blocked a user",
  "user.unblock": "Unblocked a user",
  "user.delete": "Deleted a user",
  "user.login_help": "Sent login help",
  "user.grant_pro": "Gave free Pro",
  "user.remove_pro": "Took a given Pro away",
  "user.role_change": "Changed a team role",
  "user.sign_out_all": "Signed a user out of every device",
  "user.view_with_permission": "Opened the support view (user allowed it)",
  "feedback.status": "Changed a feedback status",
  "settings.update": "Changed a setting",
  "feature.update": "Changed a feature switch",
  "feature.tester": "Changed a feature's testers",
  "audit.export": "Downloaded the audit log",
};

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && (AUDIT_ACTIONS as readonly string[]).includes(value);
}

export function auditActionLabel(action: string): string {
  return isAuditAction(action) ? AUDIT_ACTION_LABELS[action] : action;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/** Who did it: their email as it was then, otherwise a shortened id, otherwise "deleted account". */
export function auditWho(row: Pick<AuditRow, "actorId" | "details">): string {
  return text(row.details.actor_email) ?? (row.actorId ? `${row.actorId.slice(0, 8)}…` : "deleted account");
}

/** Who it was about: the email or name saved with the row, otherwise a shortened id; `null` when there is no target. */
export function auditTarget(row: Pick<AuditRow, "targetUserId" | "details">): string | null {
  const named = text(row.details.email) ?? text(row.details.name);
  if (named) return named;
  return row.targetUserId ? `${row.targetUserId.slice(0, 8)}…` : null;
}

function show(value: unknown): string {
  const json = JSON.stringify(value);
  if (json === undefined) return "?";
  return json.length > 120 ? `${json.slice(0, 117)}…` : json;
}

/** One line about what changed. Never a shop's money: the details hold settings, statuses and emails only. */
export function auditSummary(row: Pick<AuditRow, "action" | "details">): string {
  const { details } = row;
  switch (row.action) {
    case "settings.update":
      return `${text(details.key) ?? "setting"}: ${show(details.from)} → ${show(details.to)}`;
    case "feature.update":
      return `${text(details.key) ?? "feature"}: ${show(details.from)} → ${show(details.to)}`;
    case "feedback.status":
      return `status → ${text(details.status) ?? "?"}`;
    case "user.grant_pro": {
      const months = typeof details.months === "number" ? `${details.months} ${details.months === 1 ? "month" : "months"}` : "";
      return [months, text(details.until) && `until ${text(details.until)!.slice(0, 10)}`, text(details.reason) && `“${text(details.reason)}”`]
        .filter(Boolean)
        .join(" · ");
    }
    case "user.remove_pro":
      return text(details.reason) ? `“${text(details.reason)}”` : "";
    case "user.role_change":
      return `${text(details.from) ?? "?"} → ${text(details.to) ?? "?"}`;
    case "user.sign_out_all":
      return typeof details.sessions === "number" ? `${details.sessions} ${details.sessions === 1 ? "login" : "logins"} removed` : "";
    case "feature.tester":
      return `${text(details.key) ?? "feature"}: ${text(details.change) ?? "changed"}`;
    case "audit.export":
      return typeof details.rows === "number" ? `${details.rows} rows` : "";
    default:
      return "";
  }
}
