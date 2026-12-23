import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, CreditCard, Loader2, Plus, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/validation/price";
import { getRestaurantsFn } from "@/modules/restaurants/restaurant.functions";
import {
  assignRestaurantSubscriptionFn,
  listAllSubscriptionsFn,
  listSubscriptionPaymentsAdminFn,
  listSubscriptionPlansFn,
  reviewSubscriptionPaymentFn,
  transitionSubscriptionStatusFn,
} from "@/modules/subscriptions/subscription.functions";
import type { SubscriptionPaymentView } from "@/modules/subscriptions/subscription.types";
import type { SubscriptionBillingCycle, SubscriptionStatus } from "@/types/domain";

export const Route = createFileRoute("/super-admin/subscriptions")({
  head: () => ({
    meta: [{ title: "Subscriptions & Manual Payments — DineFlow" }],
  }),
  component: SuperAdminSubscriptionsScreen,
});

function SuperAdminSubscriptionsScreen() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"subscriptions" | "payments">("payments");

  const subsQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "subscriptions"],
    queryFn: () => listAllSubscriptionsFn(),
  });
  const paymentsQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "subscription-payments"],
    queryFn: () => listSubscriptionPaymentsAdminFn({ data: {} }),
  });
  const plansQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "plans", "active"],
    queryFn: () => listSubscriptionPlansFn({ data: { includeInactive: false } }),
  });
  const restaurantsQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "restaurants-all"],
    queryFn: () => getRestaurantsFn({ data: {} }),
  });

  // Assign Subscription Modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignRestaurantId, setAssignRestaurantId] = useState("");
  const [assignPlanId, setAssignPlanId] = useState("");
  const [assignCycle, setAssignCycle] = useState<SubscriptionBillingCycle>("monthly");
  const [assignTrial, setAssignTrial] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);

  // Review Payment Modal
  const [reviewTarget, setReviewTarget] = useState<SubscriptionPaymentView | null>(null);
  const [reviewDecision, setReviewDecision] = useState<"approved" | "rejected">("approved");
  const [verifiedAmount, setVerifiedAmount] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  const handleAssign = async () => {
    if (!assignRestaurantId || !assignPlanId) return;
    setAssignBusy(true);
    try {
      const res = await assignRestaurantSubscriptionFn({
        data: {
          restaurantId: assignRestaurantId,
          planId: assignPlanId,
          billingCycle: assignCycle,
          startAsTrial: assignTrial,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Subscription assigned.");
      setAssignOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin"] });
    } finally {
      setAssignBusy(false);
    }
  };

  const handleStatusChange = async (restaurantId: string, newStatus: SubscriptionStatus) => {
    const res = await transitionSubscriptionStatusFn({
      data: { restaurantId, newStatus },
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Subscription moved to ${newStatus}.`);
    await queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin"] });
  };

  const openReview = (pay: SubscriptionPaymentView, decision: "approved" | "rejected") => {
    setReviewTarget(pay);
    setReviewDecision(decision);
    setVerifiedAmount(String(pay.submittedAmountPkr));
    setRejectionReason("");
  };

  const handleReviewSubmit = async () => {
    if (!reviewTarget || reviewBusy) return;
    setReviewBusy(true);
    try {
      const res = await reviewSubscriptionPaymentFn({
        data: {
          paymentId: reviewTarget.id,
          decision: reviewDecision,
          verifiedAmountPkr: reviewDecision === "approved" ? verifiedAmount : undefined,
          rejectionReason: reviewDecision === "rejected" ? rejectionReason : undefined,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(
        reviewDecision === "approved"
          ? "Payment approved and subscription activated."
          : "Payment submission rejected.",
      );
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin"] });
    } finally {
      setReviewBusy(false);
    }
  };

  if (subsQuery.isLoading || paymentsQuery.isLoading) return <DashboardLoadingSkeleton />;

  const subscriptions = subsQuery.data?.ok ? subsQuery.data.data : [];
  const payments = paymentsQuery.data?.ok ? paymentsQuery.data.data : [];
  const plans = plansQuery.data?.ok ? plansQuery.data.data : [];
  const restaurants = restaurantsQuery.data?.ok ? restaurantsQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SaaS Billing & Verification"
        title="Subscriptions & Manual Payments"
        description="Assign plans, manage subscription lifecycles, and verify manual restaurant subscription payments."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" type="button">
              <Link to="/super-admin/plans">Manage Plans &amp; Pricing</Link>
            </Button>
            <Button
              type="button"
              onClick={() => {
                setAssignRestaurantId(restaurants[0]?.id ?? "");
                setAssignPlanId(plans[0]?.id ?? "");
                setAssignOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Assign Subscription
            </Button>
          </div>
        }
      />

      {/* Live Configured Plans (Synced with Landing Page & Owner Portal) */}
      {plans.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-border bg-card p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-foreground">{p.name}</span>
                <Badge variant="outline">{p.trialDays}d trial</Badge>
              </div>
              <p className="mt-1.5 text-lg font-bold text-primary">
                {formatCurrency(p.monthlyPricePkr)}
                <span className="text-xs font-normal text-muted-foreground">/mo</span>
                <span className="mx-1.5 text-xs text-muted-foreground">·</span>
                <span className="text-xs font-semibold text-foreground">
                  {formatCurrency(p.yearlyPricePkr)}/yr
                </span>
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {p.maxBranches} branches · {p.maxTables} tables · {p.maxMenuItems} items ·{" "}
                {p.maxStaff} staff
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("payments")}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === "payments"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground"
          }`}
        >
          Manual Payment Reviews (
          {payments.filter((p) => p.status === "pending_verification").length} pending)
        </button>
        <button
          type="button"
          onClick={() => setTab("subscriptions")}
          className={`rounded-full px-4 py-2 text-xs font-semibold ${
            tab === "subscriptions"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground"
          }`}
        >
          Restaurant Subscriptions ({subscriptions.length})
        </button>
      </div>

      {tab === "payments" ? (
        payments.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No subscription payments submitted"
            description="Manual bank transfers and cash deposit proofs submitted by owners appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/40 font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">Plan &amp; Cycle</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Submitted Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{p.restaurantName}</p>
                      <p className="text-muted-foreground">
                        {new Date(p.submittedAt).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{p.planName}</p>
                      <p className="text-muted-foreground capitalize">{p.billingCycle}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{p.paymentReference}</p>
                      {p.proofNote ? (
                        <p className="text-muted-foreground">{p.proofNote}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatCurrency(p.submittedAmountPkr)}
                      {p.verifiedAmountPkr !== null ? (
                        <p className="text-emerald-700">
                          Verified: {formatCurrency(p.verifiedAmountPkr)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          p.status === "approved"
                            ? "default"
                            : p.status === "rejected"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {p.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === "pending_verification" ? (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                            onClick={() => openReview(p, "approved")}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-rose-200 text-rose-700 hover:bg-rose-50"
                            onClick={() => openReview(p, "rejected")}
                          >
                            <XCircle className="mr-1 h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          {p.reviewedByName ?? "Admin"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : subscriptions.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No subscriptions assigned"
          description="Assign a subscription plan to any restaurant."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-secondary/40 font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-4 py-3">Restaurant</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Current Period End</th>
                <th className="px-4 py-3 text-right">Lifecycle Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {subscriptions.map((sub) => (
                <tr key={sub.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{sub.restaurantName}</p>
                    <p className="text-muted-foreground">/{sub.restaurantSlug}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{sub.planName}</p>
                    <p className="text-muted-foreground capitalize">{sub.billingCycle}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className="capitalize">
                      {sub.effectiveStatus.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(sub.currentPeriodEnd).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      {sub.status !== "active" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleStatusChange(sub.restaurantId, "active")}
                        >
                          Activate
                        </Button>
                      ) : null}
                      {sub.status === "active" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleStatusChange(sub.restaurantId, "past_due")}
                        >
                          Mark Past Due
                        </Button>
                      ) : null}
                      {sub.status !== "suspended" && sub.status !== "cancelled" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-700"
                          onClick={() => void handleStatusChange(sub.restaurantId, "suspended")}
                        >
                          Suspend
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Assign Subscription Dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Subscription Plan</DialogTitle>
            <DialogDescription>
              Select a restaurant, plan, and billing cycle.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold">Restaurant</label>
              <select
                value={assignRestaurantId}
                onChange={(e) => setAssignRestaurantId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Plan</label>
              <select
                value={assignPlanId}
                onChange={(e) => setAssignPlanId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.monthlyPricePkr)}/mo)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Billing Cycle</label>
              <select
                value={assignCycle}
                onChange={(e) => setAssignCycle(e.target.value as SubscriptionBillingCycle)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="font-semibold">Start as Trial</span>
              <input
                type="checkbox"
                checked={assignTrial}
                onChange={(e) => setAssignTrial(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={assignBusy} onClick={() => void handleAssign()}>
              {assignBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save Subscription
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Manual Payment Dialog */}
      <Dialog open={Boolean(reviewTarget)} onOpenChange={(o) => (!o ? setReviewTarget(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewDecision === "approved" ? "Approve Subscription Payment" : "Reject Payment"}
            </DialogTitle>
            <DialogDescription>
              {reviewTarget?.restaurantName} · Ref: {reviewTarget?.paymentReference}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            {reviewDecision === "approved" ? (
              <div className="space-y-1">
                <label className="font-semibold">Verified Amount (PKR) *</label>
                <Input
                  type="number"
                  value={verifiedAmount}
                  onChange={(e) => setVerifiedAmount(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="font-semibold">Rejection Reason *</label>
                <Textarea
                  rows={2}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g., Reference not found in bank statement"
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={reviewDecision === "rejected" ? "destructive" : "default"}
              disabled={reviewBusy}
              onClick={() => void handleReviewSubmit()}
            >
              {reviewBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirm {reviewDecision === "approved" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
