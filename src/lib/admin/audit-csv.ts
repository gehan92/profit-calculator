import type { AuditRow } from "./admin-repository";
import { auditActionLabel, auditSummary, auditTarget, auditWho } from "./audit-format";
import { formatAdminDateTime } from "./format";

/**
 * The audit log as a CSV file (spec D4 "Audit log … export CSV"). The same words as
 * the screen, in Sri Lanka time, one line per action. Opens in Excel and Google Sheets.
 */

export const AUDIT_CSV_HEADER = ["When (Sri Lanka time)", "Who", "Action", "About", "Details", "Action code", "User ID"] as const;

/**
 * One cell, safe to open in a spreadsheet: text that starts with `=`, `+`, `-` or `@` would
 * be run as a formula by Excel, so it gets a `'` in front (what the audit log holds comes
 * from emails and reasons that people typed). Quotes are doubled, and a cell with a comma,
 * quote or line break is wrapped in quotes.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function auditCsvRow(row: AuditRow): string[] {
  return [
    formatAdminDateTime(row.createdAt),
    auditWho(row),
    auditActionLabel(row.action),
    auditTarget(row) ?? "",
    auditSummary(row),
    row.action,
    row.targetUserId ?? "",
  ];
}

/** The whole file, with a byte-order mark so Excel reads the letters (Sinhala, Tamil) correctly. */
export function buildAuditCsv(rows: readonly AuditRow[]): string {
  const lines = [AUDIT_CSV_HEADER, ...rows.map(auditCsvRow)].map((cells) => cells.map(csvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** `audit-log-2026-12-09.csv` (the day in Sri Lanka time). */
export function auditCsvFileName(now: Date = new Date()): string {
  const day = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return `audit-log-${day}.csv`;
}
