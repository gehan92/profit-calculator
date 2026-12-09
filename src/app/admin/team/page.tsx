import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminTable, Badge, EmptyState, PageHeader, Panel, Td, Th } from "@/components/admin/admin-ui";
import { AddTeamMember, TeamMemberControls } from "@/components/admin/team-controls";
import { Skeleton } from "@/components/ui/skeleton";
import { requireAdminPage } from "@/lib/admin/admin-guard";
import { AdminRepository } from "@/lib/admin/admin-repository";
import { adminRoutes } from "@/lib/admin/admin-roles";
import { formatAdminDate } from "@/lib/admin/format";
import { userLabel } from "@/lib/admin/mask";

export const metadata: Metadata = { title: "Team" };

/**
 * /admin/team — who is Support or Admin (spec D4 "Team"): give or take those roles.
 * Admin only. A new team member sets up two-step login the first time they open the
 * panel. You cannot change your own role, and the last Admin can never be removed.
 */
export default function TeamPage() {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamContent />
    </Suspense>
  );
}

async function TeamContent() {
  const { supabase, user: actor } = await requireAdminPage("manageTeam");
  const { users } = await new AdminRepository(supabase).listUsers({ role: "team", pageSize: 100 });
  // Admins first, then Support; newest first inside each group.
  const members = [...users].sort((a, b) => Number(b.platformRole === "admin") - Number(a.platformRole === "admin"));

  return (
    <>
      <PageHeader
        title="Team"
        description="Support can look at users and feedback and send login links. Admin can do everything. Both must use two-step login."
      />

      <div className="space-y-4">
        <Panel title="Add a team member">
          <AddTeamMember />
        </Panel>

        {members.length === 0 ? (
          <EmptyState>No team members.</EmptyState>
        ) : (
          <AdminTable caption="Team members">
            <thead>
              <tr>
                <Th>Member</Th>
                <Th>Role</Th>
                <Th>Last active</Th>
                <Th>Status</Th>
                <Th>Change</Th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id}>
                  <Td>
                    <Link
                      href={`${adminRoutes.users}/${member.id}`}
                      className="font-medium text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      {userLabel(member)}
                    </Link>
                    <span className="mt-0.5 block text-xs text-muted-foreground">ID {member.id.slice(0, 8)}</span>
                  </Td>
                  <Td>
                    <Badge tone={member.platformRole === "admin" ? "brand" : "warn"}>{member.platformRole === "admin" ? "Admin" : "Support"}</Badge>
                  </Td>
                  <Td className="whitespace-nowrap">{formatAdminDate(member.lastActiveAt)}</Td>
                  <Td>
                    <Badge tone={member.status === "active" ? "good" : "bad"}>{member.status === "active" ? "Active" : "Blocked"}</Badge>
                  </Td>
                  <Td>
                    <TeamMemberControls
                      member={{ id: member.id, name: userLabel(member), role: member.platformRole, isSelf: member.id === actor.id }}
                    />
                  </Td>
                </tr>
              ))}
            </tbody>
          </AdminTable>
        )}
      </div>
    </>
  );
}

function TeamSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
