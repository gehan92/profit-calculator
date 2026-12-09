import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActivityIcon, ListChecksIcon, MessageSquareIcon, StoreIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import { Suspense } from "react";
import { DailyCountChart } from "@/components/admin/daily-count-chart";
import { AdminTable, Badge, PageHeader, Panel, StatCard, Td, Th } from "@/components/admin/admin-ui";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { adminLanding, adminRoutes } from "@/lib/admin/admin-roles";
import { AdminRepository, type AdminStats, type EndingPlan, type FeatureUsage } from "@/lib/admin/admin-repository";
import { getPlatformContext, requireAdminPage } from "@/lib/admin/admin-guard";
import { endsInText, formatAdminDate, formatCount, planSourceLabel, tierLabel } from "@/lib/admin/format";
import { userLabel } from "@/lib/admin/mask";

export const metadata: Metadata = { title: "Dashboard" };

/** "Plans ending soon" looks this many days ahead. */
const ENDING_SOON_DAYS = 14;

/**
 * /admin — the dashboard (Part D4, Part C2 "Admin — Dashboard"): totals from
 * `admin_stats()`, never one shop's money. Support is sent on to the Users list.
 *
 * Visitors, calculator use, shares, top pages and countries come from the
 * website analytics, which is not connected to this panel yet.
 */
export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const context = await getPlatformContext();
  if (context?.role === "support") redirect(adminLanding("support"));

  const { supabase } = await requireAdminPage("viewStats");
  const repository = new AdminRepository(supabase);
  const [stats, daily, reports, usage, ending] = await Promise.all([
    repository.stats(),
    repository.dailyStats(30),
    repository.reportCounts(30),
    repository.featureUsage().catch(() => null),
    repository.plansEnding(ENDING_SOON_DAYS).catch(() => null),
  ]);
  const reportsMade = reports.reduce((sum, row) => sum + row.made, 0);

  return (
    <>
      <PageHeader title="Dashboard" description="Totals for the whole website. Nothing here shows what any shop earns." />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Users" value={formatCount(stats.usersTotal)} hint={`${formatCount(stats.blockedUsers)} blocked`} href={adminRoutes.users} icon={UsersIcon} tone="brand" />
        <StatCard label="Sign-ups today" value={formatCount(stats.signupsToday)} hint={`${formatCount(stats.signups7d)} in 7 days · ${formatCount(stats.signups30d)} in 30 days`} icon={UserPlusIcon} tone="profit" />
        <StatCard label="Active this week" value={formatCount(stats.weeklyActive)} hint="People who added an entry in 7 days" icon={ActivityIcon} tone="info" />
        <StatCard label="Entries today" value={formatCount(stats.entriesToday)} icon={ListChecksIcon} tone="violet" />
        <StatCard label="Shops" value={formatCount(stats.businessesTotal)} hint={`${formatCount(stats.proBusinesses)} on Pro`} icon={StoreIcon} tone="warning" />
        <StatCard label="New feedback" value={formatCount(stats.feedbackNew)} hint="Waiting for a reply" href={`${adminRoutes.feedback}?status=new`} icon={MessageSquareIcon} tone="loss" />
        <div className="col-span-2">
          <LanguageSplit split={stats.languageSplit} />
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel title="Sign-ups per day" description="Last 30 days">
          <DailyCountChart
            data={daily.map((day) => ({ date: day.date, value: day.signups }))}
            unit="sign-ups"
            ariaLabel="Bar chart of new sign-ups for each of the last 30 days."
          />
        </Panel>
        <Panel title="Active people per day" description="People who added at least one entry that day">
          <DailyCountChart
            data={daily.map((day) => ({ date: day.date, value: day.activeUsers }))}
            unit="active people"
            ariaLabel="Bar chart of the people who added an entry on each of the last 30 days."
          />
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Feature use" description="How many shops use each part. Only counts: what a shop holds is never shown.">
          <FeatureUseRows usage={usage} />
        </Panel>
        <Panel title="Plans ending soon" description={`Pro plans that end in the next ${ENDING_SOON_DAYS} days.`}>
          <PlansEnding plans={ending} />
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Reports made" description="Last 30 days, by kind. Only the number: what a report says is never shown here.">
          {reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reports were made yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {reports.map((row) => (
                <li key={row.kind} className="flex items-center justify-between gap-3 py-2">
                  <span>{REPORT_NAMES[row.kind] ?? row.kind}</span>
                  <span className="money font-semibold">{formatCount(row.made)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 py-2 font-semibold">
                <span>All reports</span>
                <span className="money">{formatCount(reportsMade)}</span>
              </li>
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

/** One row per part of the app: how many shops use it, as a number, a share and a bar. */
function FeatureUseRows({ usage }: { usage: FeatureUsage | null }) {
  if (usage === null) return <p className="text-sm text-muted-foreground">Could not load this. Please refresh the page.</p>;

  const rows = [
    { label: "Products", shops: usage.shopsWithProducts },
    { label: "Stock", shops: usage.shopsWithStock },
    { label: "Suppliers", shops: usage.shopsWithSuppliers },
    { label: "Reports (last 30 days)", shops: usage.shopsWithReports },
  ];

  return (
    <>
      <ul className="space-y-3">
        {rows.map((row) => {
          const share = usage.shopsTotal === 0 ? 0 : Math.round((row.shops / usage.shopsTotal) * 100);
          return (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{row.label}</span>
                <span className="money font-semibold">
                  {formatCount(row.shops)} of {formatCount(usage.shopsTotal)} shops ({share}%)
                </span>
              </div>
              <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">
        {formatCount(usage.proUsers)} people are on Pro, {formatCount(usage.givenProUsers)} of them given by hand.
      </p>
    </>
  );
}

function PlansEnding({ plans }: { plans: EndingPlan[] | null }) {
  if (plans === null) return <p className="text-sm text-muted-foreground">Could not load this. Please refresh the page.</p>;
  if (plans.length === 0) return <p className="text-sm text-muted-foreground">No plan ends in the next {ENDING_SOON_DAYS} days.</p>;

  return (
    <AdminTable caption="Plans ending soon">
      <thead>
        <tr>
          <Th>User</Th>
          <Th>Plan</Th>
          <Th>Ends</Th>
        </tr>
      </thead>
      <tbody>
        {plans.map((plan) => (
          <tr key={plan.userId}>
            <Td>
              <Link href={`${adminRoutes.users}/${plan.userId}`} className="font-medium text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
                {userLabel({ id: plan.userId, emailMasked: plan.emailMasked })}
              </Link>
            </Td>
            <Td>
              <Badge tone="brand">{tierLabel(plan.tier)}</Badge>
              <span className="mt-1 block text-xs text-muted-foreground">{planSourceLabel(plan.gateway)}</span>
            </Td>
            <Td className="whitespace-nowrap">
              {endsInText(plan.endsAt)}
              <span className="block text-xs text-muted-foreground">{formatAdminDate(plan.endsAt)}</span>
            </Td>
          </tr>
        ))}
      </tbody>
    </AdminTable>
  );
}

/** The admin panel is English only, so the report names are written here. */
const REPORT_NAMES: Record<string, string> = {
  daily: "Daily report",
  monthly: "Monthly report",
  expenses: "Expense report",
  real_profit: "Real profit report",
  pnl: "Profit & Loss",
  bank: "Bank-ready report",
  products: "Product report",
  year_end: "Year-end report",
  stock_on_hand: "Stock on hand",
  stock_movement: "Stock movement",
  stock_purchases: "Purchase report",
  stock_batch_profit: "Batch profit",
  stock_slow: "Slow-moving stock",
  stock_expiry: "Expiry report",
  stock_losses: "Losses report",
  stock_count: "Stock count report",
};

const LANGUAGE_NAMES: Record<string, string> = { en: "English", si: "Sinhala", ta: "Tamil" };

/** Shops per language as one bar split in parts, with the numbers written out. */
function LanguageSplit({ split }: { split: AdminStats["languageSplit"] }) {
  const entries = Object.entries(split).sort(([, a], [, b]) => b - a);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);

  return (
    <div className="h-full rounded-2xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">Shops by language</p>
      {total === 0 ? (
        <p className="mt-2 text-sm">No shops yet.</p>
      ) : (
        <>
          <div aria-hidden="true" className="mt-3 flex h-3 overflow-hidden rounded-full bg-muted">
            {entries.map(([locale, count], index) => (
              <div
                key={locale}
                className="h-full border-r-2 border-background last:border-r-0"
                style={{ width: `${(count / total) * 100}%`, background: SPLIT_SHADES[index % SPLIT_SHADES.length] }}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {entries.map(([locale, count], index) => (
              <li key={locale} className="flex items-center gap-2">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: SPLIT_SHADES[index % SPLIT_SHADES.length] }} />
                {LANGUAGE_NAMES[locale] ?? locale} {formatCount(count)} ({Math.round((count / total) * 100)}%)
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Dark to light steps of the brand teal; the words and numbers beside them carry the meaning. */
const SPLIT_SHADES = ["#0f766e", "#14b8a6", "#99f6e4"];

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
