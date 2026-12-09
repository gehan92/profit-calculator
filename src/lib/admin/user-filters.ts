/**
 * The filters on Admin → Users: who (role), whether they may log in (status) and
 * which plan. They live in the address (`?role=team&plan=pro`), so a filtered list
 * can be shared and the browser's Back button works. Anything unknown is ignored,
 * so a made-up address can never reach the database as a filter.
 */

export const ROLE_FILTERS = ["team", "support", "admin", "user"] as const;
export const STATUS_FILTERS = ["active", "blocked"] as const;
export const TIER_FILTERS = ["free", "pro", "business"] as const;

export type RoleFilter = (typeof ROLE_FILTERS)[number];
export type StatusFilter = (typeof STATUS_FILTERS)[number];
export type TierFilter = (typeof TIER_FILTERS)[number];

export interface UserFilters {
  role: RoleFilter | null;
  status: StatusFilter | null;
  plan: TierFilter | null;
}

export const ROLE_FILTER_LABELS: Record<RoleFilter, string> = {
  team: "Team (Support and Admin)",
  support: "Support",
  admin: "Admin",
  user: "Ordinary users",
};
export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = { active: "Active", blocked: "Blocked" };
export const TIER_FILTER_LABELS: Record<TierFilter, string> = { free: "Free", pro: "Pro", business: "Business" };

function pick<T extends string>(allowed: readonly T[], raw: string | string[] | undefined): T | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return allowed.find((item) => item === value) ?? null;
}

/** Reads the filters from the address's query (`searchParams`). */
export function parseUserFilters(query: Record<string, string | string[] | undefined>): UserFilters {
  return {
    role: pick(ROLE_FILTERS, query.role),
    status: pick(STATUS_FILTERS, query.status),
    plan: pick(TIER_FILTERS, query.plan),
  };
}

export function hasUserFilters(filters: UserFilters): boolean {
  return filters.role !== null || filters.status !== null || filters.plan !== null;
}

/** The query text for a list address: search, filters and page, leaving out whatever is empty. */
export function userListQuery(options: { search?: string; filters: UserFilters; page?: number }): string {
  const params = new URLSearchParams();
  if (options.search) params.set("q", options.search);
  if (options.filters.role) params.set("role", options.filters.role);
  if (options.filters.status) params.set("status", options.filters.status);
  if (options.filters.plan) params.set("plan", options.filters.plan);
  if (options.page && options.page > 1) params.set("page", String(options.page));
  return params.toString();
}
