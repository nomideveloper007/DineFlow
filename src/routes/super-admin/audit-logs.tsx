import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { Input } from "@/components/ui/input";
import { getPlatformDashboardStatsFn } from "@/modules/platform-admin/platform-admin.functions";

export const Route = createFileRoute("/super-admin/audit-logs")({
  head: () => ({
    meta: [{ title: "Platform Audit Logs — DineFlow" }],
  }),
  component: PlatformAuditLogsScreen,
});

function PlatformAuditLogsScreen() {
  const [search, setSearch] = useState("");
  const statsQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "dashboard"],
    queryFn: () => getPlatformDashboardStatsFn(),
  });

  const logs = useMemo(() => {
    const all = statsQuery.data?.ok ? statsQuery.data.data.recentActivity : [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        (l.restaurantName?.toLowerCase().includes(q) ?? false) ||
        (l.actorName?.toLowerCase().includes(q) ?? false),
    );
  }, [statsQuery.data, search]);

  if (statsQuery.isLoading) return <DashboardLoadingSkeleton />;
  if (!statsQuery.data?.ok) {
    return <ErrorAlert message={statsQuery.data?.error.message ?? "Failed to load audit logs."} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Compliance"
        title="Platform Admin Audit Logs"
        description="Immutable record of restaurant onboarding, suspensions, subscription assignments, and payment approvals."
      />

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by action, restaurant, or admin..."
          className="pl-9"
        />
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No matching audit logs"
          description="Administrative actions will be recorded here automatically."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-secondary/40 font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Restaurant</th>
                <th className="px-4 py-3">Admin / Actor</th>
                <th className="px-4 py-3">Metadata</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-foreground">
                    {log.action}
                  </td>
                  <td className="px-4 py-3">{log.restaurantName ?? "Platform"}</td>
                  <td className="px-4 py-3">{log.actorName ?? log.actorId ?? "System"}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                    {JSON.stringify(log.metadata)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
