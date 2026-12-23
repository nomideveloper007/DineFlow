import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, CreditCard, Loader2, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import { generateIdempotencyKey } from "@/modules/orders/use-guest-cart";
import {
  getOwnerSubscriptionOverviewFn,
  submitManualSubscriptionPaymentFn,
} from "@/modules/subscriptions/subscription.functions";
import type { SubscriptionBillingCycle, SubscriptionPaymentMethod } from "@/types/domain";

export const Route = createFileRoute("/owner/subscription")({
  head: () => ({
    meta: [{ title: "Subscription & Renewal — DineFlow" }],
  }),
  component: OwnerSubscriptionScreen,
});

function OwnerSubscriptionScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isOwner = membership?.role === "owner";

  const overviewQuery = useQuery({
    queryKey: ["dineflow", "owner", "subscription", restaurantId],
    queryFn: () => getOwnerSubscriptionOverviewFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>("monthly");
  const [paymentMethod, setPaymentMethod] = useState<SubscriptionPaymentMethod>("bank_transfer");
  const [amountInput, setAmountInput] = useState("");
  const [reference, setReference] = useState("");
  const [proofNote, setProofNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (viewer.isLoading || overviewQuery.isLoading) return <DashboardLoadingSkeleton />;
  if (!overviewQuery.data?.ok) {
    return (
      <ErrorAlert
        message={overviewQuery.data?.error.message ?? "Unable to load subscription details."}
      />
    );
  }

  const overview = overviewQuery.data.data;
  const activePlanId = selectedPlanId || overview.plan?.id || overview.availablePlans[0]?.id || "";
  const chosenPlan = overview.availablePlans.find((p) => p.id === activePlanId) ?? overview.plan;

  const handleSubmitPayment = async () => {
    if (!restaurantId || !activePlanId || submitting) return;
    setSubmitting(true);
    try {
      const amount =
        amountInput.trim() ||
        String(
          billingCycle === "yearly"
            ? (chosenPlan?.yearlyPricePkr ?? 0)
            : (chosenPlan?.monthlyPricePkr ?? 0),
        );

      const res = await submitManualSubscriptionPaymentFn({
        data: {
          restaurantId,
          planId: activePlanId,
          billingCycle,
          paymentMethod,
          submittedAmountPkr: amount,
          paymentReference: reference,
          proofNote,
          idempotencyKey: generateIdempotencyKey(),
        },
      });

      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }

      toast.success("Payment proof submitted for Super Admin verification.");
      setReference("");
      setProofNote("");
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "subscription", restaurantId],
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SaaS Plan & Renewal"
        title="DineFlow Subscription"
        description="View your active plan entitlements, current workspace usage, and submit manual renewal payments."
      />

      {/* Status & Entitlement Banner */}
      <div
        className={`rounded-2xl border p-5 ${
          overview.entitlement.canOperateWrites
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            : "border-rose-200 bg-rose-50/70 text-rose-950"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            {overview.entitlement.canOperateWrites ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-rose-600" />
            )}
            <span>{overview.entitlement.statusMessage}</span>
          </div>
          <Badge variant="outline" className="capitalize">
            {overview.entitlement.effectiveStatus.replace("_", " ")}
          </Badge>
        </div>
        <p className="mt-1.5 text-xs opacity-90">{overview.entitlement.renewalInstructions}</p>
      </div>

      {/* Current Plan & Usage */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-foreground">Current Plan</h2>
          {overview.plan && overview.subscription ? (
            <div className="mt-3 space-y-2 text-xs">
              <p className="text-lg font-bold text-foreground">
                {overview.plan.name} ·{" "}
                <span className="capitalize">{overview.subscription.billingCycle}</span>
              </p>
              <p className="text-muted-foreground">
                Period ends:{" "}
                {new Date(overview.subscription.currentPeriodEnd).toLocaleDateString()}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              No active plan assigned yet. Submit a payment below to activate.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-foreground">Workspace Usage vs. Plan Limits</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-secondary/40 p-2.5">
              Branches: <strong>{overview.usage.branches}</strong> /{" "}
              {overview.plan?.maxBranches ?? "—"}
            </div>
            <div className="rounded-lg bg-secondary/40 p-2.5">
              Tables: <strong>{overview.usage.tables}</strong> / {overview.plan?.maxTables ?? "—"}
            </div>
            <div className="rounded-lg bg-secondary/40 p-2.5">
              Menu Items: <strong>{overview.usage.menuItems}</strong> /{" "}
              {overview.plan?.maxMenuItems ?? "—"}
            </div>
            <div className="rounded-lg bg-secondary/40 p-2.5">
              Staff: <strong>{overview.usage.staff}</strong> / {overview.plan?.maxStaff ?? "—"}
            </div>
          </div>
        </div>
      </div>

      {/* Available Platform Plans (Synced Live with Super Admin) */}
      {overview.availablePlans.length > 0 ? (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">Available Subscription Plans</h2>
            <p className="text-xs text-muted-foreground">
              Select a plan below to renew or upgrade your restaurant subscription.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {overview.availablePlans.map((plan) => {
              const isCurrent = overview.plan?.id === plan.id;
              const isSelected = activePlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? "border-primary bg-accent/40 ring-2 ring-primary/20"
                      : "border-border bg-card hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-foreground">{plan.name}</span>
                    {isCurrent ? (
                      <Badge className="bg-emerald-600 text-white">Current</Badge>
                    ) : plan.code === "starter" ? (
                      <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
                        Recommended
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-2 text-lg font-bold text-primary">
                    {formatCurrency(
                      billingCycle === "yearly" ? plan.yearlyPricePkr : plan.monthlyPricePkr,
                    )}
                    <span className="text-xs font-normal text-muted-foreground">
                      /{billingCycle === "yearly" ? "yr" : "mo"}
                    </span>
                  </p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Up to {plan.maxBranches} branches · {plan.maxTables} tables ·{" "}
                    {plan.maxMenuItems} menu items · {plan.maxStaff} staff
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Submit Manual Payment Proof (Owner Only) */}
      {isOwner ? (
        <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">
              Submit Manual Subscription Payment
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Manual bank transfers and cash deposits are reviewed and verified by DineFlow Platform
            Admins before activating or extending your subscription.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <label className="font-semibold">Plan</label>
              <select
                value={activePlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {overview.availablePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatCurrency(p.monthlyPricePkr)}/mo ·{" "}
                    {formatCurrency(p.yearlyPricePkr)}/yr
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-semibold">Billing Cycle</label>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as SubscriptionBillingCycle)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-semibold">Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as SubscriptionPaymentMethod)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash_deposit">Cash Deposit</option>
                <option value="manual_invoice">Manual Invoice</option>
              </select>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-semibold">Amount Paid (PKR)</label>
              <Input
                type="number"
                placeholder={String(
                  billingCycle === "yearly"
                    ? (chosenPlan?.yearlyPricePkr ?? 14990)
                    : (chosenPlan?.monthlyPricePkr ?? 1499),
                )}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
              />
            </div>

            <div className="space-y-1 text-xs sm:col-span-2">
              <label className="font-semibold">Bank / Deposit Reference *</label>
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g., HBL-TXN-9845123"
              />
            </div>

            <div className="space-y-1 text-xs sm:col-span-2">
              <label className="font-semibold">Notes (Optional)</label>
              <Textarea
                rows={2}
                value={proofNote}
                onChange={(e) => setProofNote(e.target.value)}
                placeholder="Account title, deposit branch, or transfer date..."
              />
            </div>
          </div>

          <Button
            type="button"
            className="mt-4"
            disabled={submitting || reference.trim().length < 2}
            onClick={() => void handleSubmitPayment()}
          >
            {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Submit Payment for Verification
          </Button>
        </div>
      ) : null}

      {/* Payment Submissions History */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-foreground">Subscription Payment History</h2>
        {overview.payments.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">No subscription payments submitted.</p>
        ) : (
          <div className="mt-3 space-y-2 text-xs">
            {overview.payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
              >
                <div>
                  <p className="font-semibold">
                    {p.planName} ({p.billingCycle}) · {formatCurrency(p.submittedAmountPkr)}
                  </p>
                  <p className="text-muted-foreground">
                    Ref: {p.paymentReference} · {new Date(p.submittedAt).toLocaleString()}
                  </p>
                  {p.rejectionReason ? (
                    <p className="text-rose-700">Rejection reason: {p.rejectionReason}</p>
                  ) : null}
                </div>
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
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
