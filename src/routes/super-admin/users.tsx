import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Users } from "lucide-react";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { RoleBadge } from "@/components/shared/status-badge";
import { getPlatformUsersOverviewFn } from "@/modules/platform-admin/platform-admin.functions";

export const Route = createFileRoute("/super-admin/users")({
  head: () => ({
    meta: [{ title: "Platform Users — DineFlow" }],
  }),
  component: PlatformUsersScreen,
});

function PlatformUsersScreen() {
  const usersQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "users"],
    queryFn: () => getPlatformUsersOverviewFn(),
  });

  if (usersQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!usersQuery.data?.ok) {
    return (
      <ErrorAlert
        title="Unable to load platform users"
        message={usersQuery.data?.error.message ?? "Failed to query user directory."}
        onRetry={() => void usersQuery.refetch()}
      />
    );
  }

  const users = usersQuery.data.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access Governance"
        title="Platform Users & Memberships"
        description="Directory of verified accounts, Platform Super Admins, and tenant role bindings."
      />

      {users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No user profiles recorded"
          description="User profiles appear automatically as administrators and invited owners activate accounts."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/70 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Platform Role</th>
                  <th className="px-5 py-3.5">Restaurant Memberships</th>
                  <th className="px-5 py-3.5">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => (
                  <tr key={u.userId}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">{u.fullName}</p>
                      <p className="text-xs text-muted-foreground">{u.phone || "No phone"}</p>
                    </td>
                    <td className="px-5 py-4">
                      {u.isPlatformAdmin ? (
                        <RoleBadge role="super_admin" />
                      ) : (
                        <span className="text-xs text-muted-foreground">Tenant User</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {u.memberships.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {u.memberships.map((m) => (
                            <Link
                              key={`${u.userId}-${m.restaurantId}`}
                              to="/super-admin/restaurants/$restaurantId"
                              params={{ restaurantId: m.restaurantId }}
                              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs font-medium text-foreground hover:border-primary/40"
                            >
                              <span>{m.restaurantName}</span>
                              <RoleBadge role={m.role} />
                            </Link>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
