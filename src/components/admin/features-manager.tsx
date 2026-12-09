"use client";

import { LockIcon, SearchIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { updateFeature, type UpdateFeatureResult } from "@/actions/admin/features";
import { Panel } from "@/components/admin/admin-ui";
import { FeatureTesters } from "@/components/admin/feature-testers";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  editableFields,
  FEATURE_LOCALES,
  FEATURE_PLANS,
  FEATURE_STATUSES,
  isFeatureLocale,
  WHATS_NEW_MAX_LENGTH,
  type FeatureFlag,
  type FeatureLocale,
  type FeaturePatch,
  type FeaturePlan,
  type FeatureStatus,
} from "@/lib/features/flag";
import { MEMBER_ROLES, type MemberRole } from "@/lib/roles";
import { cn } from "@/lib/utils";

const FIELD = cn(
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none",
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-60",
);

const CATEGORY_LABELS: Record<string, string> = {
  core: "Core (always on)",
  calculators: "Calculators",
  money: "Money",
  habits: "Habits",
  safety: "Safety",
  look: "Look",
  growth: "Growth",
  billing: "Billing",
  pro: "Pro",
  general: "General",
};

const LOCALE_NAMES: Record<string, string> = {
  en: "English",
  si: "Sinhala",
  ta: "Tamil",
  "en-GB": "English (UK)",
  hi: "Hindi",
  zh: "Chinese",
  es: "Spanish",
  fr: "French",
  de: "German",
  ru: "Russian",
  uk: "Ukrainian",
};

const PLAN_LABELS: Record<FeaturePlan, string> = { free: "Free", pro: "Pro", business: "Business" };
const STATUS_LABELS: Record<FeatureStatus, string> = { off: "Off", beta: "Beta", on: "On" };

const ERROR_TEXT: Record<Extract<UpdateFeatureResult, { ok: false }>["error"], string> = {
  invalid: "That value is not allowed. Please check it.",
  notAllowed: "You are not allowed to change features.",
  coreAlwaysOn: "This is a core feature. It is always on.",
  freePromise: "This feature was promised free for ever, so it must stay on the Free plan.",
  failed: "It did not work. Please try again.",
};

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

/** Core first, then A–Z. */
function compareCategories(a: string, b: string): number {
  if (a === "core") return -1;
  if (b === "core") return 1;
  return categoryLabel(a).localeCompare(categoryLabel(b));
}

/**
 * Admin → Features (spec D7): the list of every feature switch. Off / Beta / On and
 * the plan save the moment they are changed; rollout, roles, languages and the
 * "What's new" note save with their own button. The server and the database check
 * every change again.
 */
export function FeaturesManager({ initial }: { initial: FeatureFlag[] }) {
  const [flags, setFlags] = useState(initial);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const searchId = useId();

  const categories = useMemo(() => [...new Set(flags.map((flag) => flag.category))].toSorted(compareCategories), [flags]);

  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const matches = (flag: FeatureFlag) =>
      needle === "" || `${flag.name} ${flag.key} ${flag.description ?? ""}`.toLowerCase().includes(needle);
    return categories
      .filter((name) => category === "all" || name === category)
      .map((name) => ({ name, items: flags.filter((flag) => flag.category === name && matches(flag)) }))
      .filter((group) => group.items.length > 0);
  }, [flags, categories, category, search]);

  const onCount = flags.filter((flag) => flag.status === "on").length;
  const betaCount = flags.filter((flag) => flag.status === "beta").length;

  function replace(updated: FeatureFlag) {
    setFlags((current) => current.map((flag) => (flag.key === updated.key ? updated : flag)));
  }

  return (
    <div className="space-y-5">
      <Panel>
        <p className="text-sm text-pretty text-muted-foreground">
          <strong className="font-semibold text-foreground">Off</strong>: nobody sees it.{" "}
          <strong className="font-semibold text-foreground">Beta</strong>: only chosen testers inside the app.{" "}
          <strong className="font-semibold text-foreground">On</strong>: everyone the plan and limits allow. The public
          calculator pages are the same for everybody, so a calculator shows there only while it is On for everybody:
          Beta, Pro-only, a slow rollout, or a limit by role or country keeps it hidden. A change shows within a few
          seconds.
        </p>
      </Panel>

      <div className="space-y-3">
        <div className="relative">
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search features"
            placeholder="Search by name or key"
            className={cn(FIELD, "pl-10")}
          />
        </div>

        <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
          {["all", ...categories].map((name) => (
            <Button
              key={name}
              type="button"
              size="sm"
              variant={category === name ? "default" : "outline"}
              aria-pressed={category === name}
              className="h-9 rounded-full px-3"
              onClick={() => setCategory(name)}
            >
              {name === "all" ? "All" : categoryLabel(name)}
            </Button>
          ))}
        </div>

        <p className="text-sm text-muted-foreground" aria-live="polite">
          {flags.length} features: {onCount} On, {betaCount} Beta, {flags.length - onCount - betaCount} Off
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-muted-foreground">No feature matches.</p>
      ) : (
        groups.map((group) => (
          <section key={group.name} aria-label={categoryLabel(group.name)} className="space-y-2">
            <h2 className="px-1 text-sm font-semibold text-muted-foreground">{categoryLabel(group.name)}</h2>
            <ul className="grid gap-2 xl:grid-cols-2 xl:items-start">
              {group.items.map((flag) => (
                <li key={flag.key}>
                  <FeatureRow flag={flag} onSaved={replace} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------------- one switch

function FeatureRow({ flag, onSaved }: { flag: FeatureFlag; onSaved: (flag: FeatureFlag) => void }) {
  const [saving, setSaving] = useState(false);
  const editable = editableFields(flag);

  /** Saves a change and tells the admin what happened. Returns true when it was saved. */
  async function save(patch: FeaturePatch, done: string): Promise<boolean> {
    setSaving(true);
    try {
      const result = await updateFeature(flag.key, patch);
      if (!result.ok) {
        toast.error(ERROR_TEXT[result.error]);
        return false;
      }
      onSaved(result.flag);
      if (result.auditSaved) toast.success(done);
      else toast.warning(`${done}, but the audit log could not be written.`);
      return true;
    } catch {
      toast.error(ERROR_TEXT.failed);
      return false;
    } finally {
      setSaving(false);
    }
  }

  return (
    <article aria-label={flag.name} className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold">{flag.name}</h3>
            {flag.alwaysOn && <Badge>Core</Badge>}
            {flag.lockedFree && (
              <Badge>
                <LockIcon aria-hidden="true" className="size-3" />
                Free for ever
              </Badge>
            )}
          </div>
          <p className="font-mono text-xs text-muted-foreground">{flag.key}</p>
          {flag.description && <p className="text-sm text-pretty text-muted-foreground">{flag.description}</p>}
        </div>

        <StatusButtons
          name={flag.name}
          value={flag.status}
          disabled={saving || !editable.status}
          onChange={(status) => void save({ status }, `${flag.name}: ${STATUS_LABELS[status]}`)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Plan</span>
          <select
            value={flag.minPlan}
            disabled={saving || !editable.minPlan}
            onChange={(event) => void save({ minPlan: event.target.value as FeaturePlan }, `${flag.name}: ${PLAN_LABELS[event.target.value as FeaturePlan]} plan`)}
            className="h-10 rounded-lg border border-input bg-card px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-60"
          >
            {FEATURE_PLANS.map((plan) => (
              <option key={plan} value={plan}>
                {PLAN_LABELS[plan]}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted-foreground">
          {flag.rolloutPercent < 100 && `${flag.rolloutPercent}% rollout · `}
          {flag.roles && `Roles: ${flag.roles.join(", ")} · `}
          {flag.locales && `Languages: ${flag.locales.join(", ")} · `}
          {flag.countries && `Countries: ${flag.countries.join(", ")} · `}
        </p>
      </div>

      {editable.limits && <MoreOptions key={`${flag.key}-${flag.updatedAt}`} flag={flag} saving={saving} onSave={save} />}
      <FeatureTesters flagKey={flag.key} flagName={flag.name} />
    </article>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {children}
    </span>
  );
}

const STATUS_STYLE: Record<FeatureStatus, string> = {
  off: "bg-card text-foreground shadow-sm",
  beta: "bg-warning text-warning-foreground",
  on: "bg-primary text-primary-foreground",
};

function StatusButtons({
  name,
  value,
  disabled,
  onChange,
}: {
  name: string;
  value: FeatureStatus;
  disabled: boolean;
  onChange: (status: FeatureStatus) => void;
}) {
  return (
    <div role="radiogroup" aria-label={`${name}: status`} className="inline-flex shrink-0 rounded-xl bg-muted p-1">
      {FEATURE_STATUSES.map((status) => {
        const checked = value === status;
        return (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => !checked && onChange(status)}
            className={cn(
              "min-h-10 min-w-14 rounded-lg px-3 text-sm font-semibold transition-colors outline-none",
              "focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
              checked ? STATUS_STYLE[status] : "text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground",
              disabled && !checked && "opacity-60",
            )}
          >
            {STATUS_LABELS[status]}
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ more options

function toggle<Item>(list: readonly Item[], item: Item): Item[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

function sameSet<Item>(a: readonly Item[] | null, b: readonly Item[] | null): boolean {
  if (a === null || b === null) return a === b;
  return a.length === b.length && a.every((item) => b.includes(item));
}

/** Rollout, roles, languages and the "What's new" note: saved together with one button. */
function MoreOptions({
  flag,
  saving,
  onSave,
}: {
  flag: FeatureFlag;
  saving: boolean;
  onSave: (patch: FeaturePatch, done: string) => Promise<boolean>;
}) {
  const id = useId();
  const [rollout, setRollout] = useState(String(flag.rolloutPercent));
  const [roles, setRoles] = useState<MemberRole[]>(flag.roles ?? []);
  const [locales, setLocales] = useState<FeatureLocale[]>((flag.locales ?? []).filter(isFeatureLocale));
  const [whatsNew, setWhatsNew] = useState(flag.whatsNew ?? "");

  const rolloutNumber = Number(rollout);
  const rolloutValid = rollout.trim() !== "" && Number.isInteger(rolloutNumber) && rolloutNumber >= 0 && rolloutNumber <= 100;
  const newRoles = roles.length === 0 ? null : roles;
  const newLocales = locales.length === 0 ? null : locales;
  const newWhatsNew = whatsNew.trim() === "" ? null : whatsNew.trim();

  const patch: FeaturePatch = {};
  if (rolloutValid && rolloutNumber !== flag.rolloutPercent) patch.rolloutPercent = rolloutNumber;
  if (!sameSet(newRoles, flag.roles)) patch.roles = newRoles;
  if (!sameSet(newLocales, flag.locales)) patch.locales = newLocales;
  if (newWhatsNew !== flag.whatsNew) patch.whatsNew = newWhatsNew;
  const changed = Object.keys(patch).length > 0;

  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        More options
        <span className="ml-2 text-xs font-normal text-muted-foreground">rollout, roles, languages, what&apos;s new</span>
      </summary>

      <form
        className="space-y-4 border-t p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed && rolloutValid) void onSave(patch, `${flag.name}: options saved`);
        }}
      >
        <div className="max-w-40 space-y-1">
          <Label htmlFor={`${id}-rollout`} className="text-sm font-medium">
            Rollout %
          </Label>
          <input
            id={`${id}-rollout`}
            inputMode="numeric"
            value={rollout}
            onChange={(event) => setRollout(event.target.value.replace(/\D/g, "").slice(0, 3))}
            aria-invalid={!rolloutValid || undefined}
            className={FIELD}
          />
          <p className="text-xs text-muted-foreground">100 = everyone. Lower = the same share of people each time.</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Roles</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {MEMBER_ROLES.map((role) => (
              <label key={role} className="flex min-h-9 items-center gap-2 text-sm capitalize">
                <input type="checkbox" checked={roles.includes(role)} onChange={() => setRoles((current) => toggle(current, role))} className="size-4 accent-primary" />
                {role}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Tick none for every role.</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Languages</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {FEATURE_LOCALES.map((code) => (
              <label key={code} className="flex min-h-9 items-center gap-2 text-sm">
                <input type="checkbox" checked={locales.includes(code)} onChange={() => setLocales((current) => toggle(current, code))} className="size-4 accent-primary" />
                {LOCALE_NAMES[code] ?? code}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Tick none for every language.</p>
        </fieldset>

        <div className="space-y-1">
          <Label htmlFor={`${id}-new`} className="text-sm font-medium">
            What&apos;s new note
          </Label>
          <input
            id={`${id}-new`}
            value={whatsNew}
            maxLength={WHATS_NEW_MAX_LENGTH}
            onChange={(event) => setWhatsNew(event.target.value)}
            className={FIELD}
          />
          <p className="text-xs text-muted-foreground">A short line users may see. Up to {WHATS_NEW_MAX_LENGTH} letters; empty removes it.</p>
        </div>

        <Button type="submit" className="h-11 px-6" disabled={saving || !changed || !rolloutValid}>
          {saving ? "Saving…" : "Save options"}
        </Button>
      </form>
    </details>
  );
}
