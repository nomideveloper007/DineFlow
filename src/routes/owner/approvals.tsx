import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useViewerSession } from "@/lib/auth/client-auth";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import {
  decideSuspiciousSessionFn,
  listSessionsForStaffReviewFn,
} from "@/modules/session-approval/approval.functions";
import type { StaffSessionReviewItem } from "@/modules/session-approval/approval.types";

type StatusFilter = "pending_staff_approval" | "active" | "rejected" | "revoked" | "all";

export const Route = createFileRoute("/owner/approvals")({
  head: () => ({
    meta: [{ title: "Session Approvals — DineFlow" }],
  }),
  component: StaffSessionApprovalsScreen,
});

function RiskScorePill({ score }: { score: number }) {
  const tone =
    score >= 70
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : score >= 40
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}
    >
      <AlertTriangle className="h-3 w-3" />
      Risk {score}/100
    </span>
  );
}

function StaffSessionApprovalsScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager" || m.role === "staff",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [branchFilter, setBranchFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending_staff_approval");
  const [notesBySession, setNotesBySession] = useState<Record<string, string>>({});
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && membership?.role !== "staff",
  });

  const sessionsQuery = useQuery({
    queryKey: ["dineflow", "staff", "sessions", restaurantId, branchFilter, statusFilter],
    queryFn: () =>
      listSessionsForStaffReviewFn({
        data: {
          restaurantId,
          ...(branchFilter ? { branchId: branchFilter } : {}),
          statusFilter,
        },
      }),
    enabled: Boolean(restaurantId),
    refetchInterval: statusFilter === "pending_staff_approval" ? 10_000 : false,
  });

  const handleDecision = async (
    session: StaffSessionReviewItem,
    decision: "approve" | "reject" | "revoke",
  ) => {
    setBusySessionId(session.id);
    const note = notesBySession[session.id]?.trim();
    const res = await decideSuspiciousSessionFn({
      data: {
        sessionId: session.id,
        decision,
        ...(note ? { note } : {}),
      },
    });
    setBusySessionId(null);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    const label =
      decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "revoked";
    toast.success(`Session for ${session.tableDisplayName} ${label}.`);

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dineflow", "staff", "sessions"] }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "table-overview"] }),
    ]);
  };

  const branches = branchesQuery.data?.ok ? branchesQuery.data.data : [];
  const sessions = sessionsQuery.data?.ok ? sessionsQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Risk-Based Session Security"
        title="Guest Session Approvals"
        description="Review flagged table check-ins where GPS verification failed, accuracy was poor, or anomalous patterns were detected."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void sessionsQuery.refetch()}
            disabled={sessionsQuery.isFetching}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${sessionsQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh Queue
          </Button>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "pending_staff_approval", label: "Pending Approval" },
              { id: "active", label: "Active" },
              { id: "rejected", label: "Rejected" },
              { id: "revoked", label: "Revoked" },
              { id: "all", label: "All Sessions" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {branches.length > 0 ? (
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter by branch"
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Sessions List */}
      {sessionsQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : sessionsQuery.data && !sessionsQuery.data.ok ? (
        <ErrorAlert
          title="Unable to load guest sessions"
          message={sessionsQuery.data.error.message}
          onRetry={() => void sessionsQuery.refetch()}
        />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title={
            statusFilter === "pending_staff_approval"
              ? "No sessions awaiting staff approval"
              : "No matching guest sessions"
          }
          description={
            statusFilter === "pending_staff_approval"
              ? "All table check-ins are verified or already reviewed. Flagged sessions will appear here automatically."
              : "Try switching the status or branch filter to view other guest sessions."
          }
        />
      ) : (
        <div className="space-y-4">
          {sessions.map((session) => {
            const isBusy = busySessionId === session.id;
            const latestVerification = session.verifications[0] ?? null;

            return (
              <article
                key={session.id}
                className="rounded-xl border border-border bg-card p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-foreground">
                        {session.tableDisplayName}{" "}
                        <span className="font-mono text-sm text-muted-foreground">
                          (#{session.tableNumber})
                        </span>
                      </h3>
                      <StatusBadge status={session.status} />
                      <RiskScorePill score={session.riskScore} />
                    </div>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{session.branchName}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Started {new Date(session.createdAt).toLocaleString()}
                      </span>
                      <span>·</span>
                      <span>Expires {new Date(session.expiresAt).toLocaleTimeString()}</span>
                    </p>
                  </div>

                  {session.status === "pending_staff_approval" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy || !isRestaurantActive}
                        onClick={() => void handleDecision(session, "approve")}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        {isBusy ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Approve Table
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy || !isRestaurantActive}
                        onClick={() => void handleDecision(session, "reject")}
                        className="border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        <XCircle className="mr-1.5 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  ) : session.status === "active" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy || !isRestaurantActive}
                      onClick={() => void handleDecision(session, "revoke")}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      {isBusy ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Ban className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Revoke Session
                    </Button>
                  ) : null}
                </div>

                {/* Risk Reasons */}
                {session.riskReasons.length > 0 ? (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
                    <p className="text-xs font-semibold text-amber-900">
                      Verification Flags &amp; Risk Signals
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-900">
                      {session.riskReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* Verification Attempt Details */}
                {latestVerification ? (
                  <div className="mt-4 grid gap-3 rounded-lg border border-border bg-secondary/30 p-3.5 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-muted-foreground">GPS Check Status</p>
                      <p className="mt-0.5 font-semibold text-foreground capitalize">
                        {latestVerification.gpsStatus.replace(/_/g, " ")}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Distance vs Geofence</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-foreground">
                        <MapPin className="h-3 w-3 text-primary" />
                        {latestVerification.distanceM !== null
                          ? `${Math.round(latestVerification.distanceM)}m / ${latestVerification.geofenceRadiusM}m`
                          : `N/A (limit ${latestVerification.geofenceRadiusM}m)`}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Reported GPS Accuracy</p>
                      <p className="mt-0.5 font-semibold text-foreground">
                        {latestVerification.accuracyM !== null
                          ? `±${Math.round(latestVerification.accuracyM)}m`
                          : "Unavailable"}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Verification Attempts</p>
                      <p className="mt-0.5 font-semibold text-foreground">
                        {session.verifications.length} recorded
                      </p>
                    </div>
                  </div>
                ) : null}

                {/* Optional Decision Note */}
                {session.status === "pending_staff_approval" ? (
                  <div className="mt-3">
                    <Input
                      type="text"
                      placeholder="Optional staff verification note (e.g. 'Confirmed guest seated at Table 4')"
                      value={notesBySession[session.id] ?? ""}
                      onChange={(e) =>
                        setNotesBySession((prev) => ({ ...prev, [session.id]: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                ) : session.decisionNote ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    <strong className="text-foreground">Staff Note:</strong> {session.decisionNote}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
