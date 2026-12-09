import { isAuditAction } from "./audit-format";
import type { AuditAction } from "./audit-log";

/**
 * The filters of Admin → Audit log: one action and a range of days. They live in the
 * address (`?action=user.block&from=2026-12-01&to=2026-12-09`) and the CSV download
 * uses the very same address, so the file holds exactly what the screen shows.
 * Anything that is not a real action or a real date is ignored.
 */

export interface AuditFilters {
  action: AuditAction | null;
  /** First day (a date written `2026-12-01`), included. */
  from: string | null;
  /** Last day, included. */
  to: string | null;
}

type Param = string | string[] | undefined;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The admin panel shows Sri Lanka time, so a "day" starts and ends there (UTC+5:30, no daylight saving). */
const OFFSET = "+05:30";

function first(param: Param): string | undefined {
  return Array.isArray(param) ? param[0] : param;
}

/** A real calendar day (2026-02-30 is not), or `null`. */
function realDay(param: Param): string | null {
  const text = first(param);
  if (!text || !DAY.test(text)) return null;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text ? null : text;
}

export function parseAuditFilters(query: Record<string, Param>): AuditFilters {
  const action = first(query.action);
  let from = realDay(query.from);
  let to = realDay(query.to);
  // Typed the wrong way round: swap them instead of showing nothing.
  if (from && to && from > to) [from, to] = [to, from];
  return { action: isAuditAction(action) ? action : null, from, to };
}

/** The times to ask the database for: from the start of the first day to the start of the day after the last (Sri Lanka time). */
export function auditRangeToIso(filters: Pick<AuditFilters, "from" | "to">): { from: string | null; to: string | null } {
  const start = filters.from ? new Date(`${filters.from}T00:00:00${OFFSET}`).toISOString() : null;
  const end = filters.to ? new Date(new Date(`${filters.to}T00:00:00${OFFSET}`).getTime() + 86_400_000).toISOString() : null;
  return { from: start, to: end };
}

export function hasAuditFilters(filters: AuditFilters): boolean {
  return filters.action !== null || filters.from !== null || filters.to !== null;
}

/** The query text for an address: the filters and the page, leaving out whatever is empty. */
export function auditQuery(filters: AuditFilters, page?: number): string {
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (page && page > 1) params.set("page", String(page));
  return params.toString();
}
