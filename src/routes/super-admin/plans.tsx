import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Edit2, Loader2, Package, Plus, Power } from "lucide-react";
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
import {
  createSubscriptionPlanFn,
  listSubscriptionPlansFn,
  updateSubscriptionPlanFn,
} from "@/modules/subscriptions/subscription.functions";
import type { SubscriptionPlanView } from "@/modules/subscriptions/subscription.types";

export const Route = createFileRoute("/super-admin/plans")({
  head: () => ({
    meta: [{ title: "Subscription Plans — DineFlow" }],
  }),
  component: SubscriptionPlansScreen,
});

function SubscriptionPlansScreen() {
  const queryClient = useQueryClient();
  const plansQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "plans"],
    queryFn: () => listSubscriptionPlansFn({ data: { includeInactive: true } }),
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanView | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [monthlyPrice, setMonthlyPrice] = useState("1499");
  const [yearlyPrice, setYearlyPrice] = useState("14990");
  const [maxBranches, setMaxBranches] = useState("1");
  const [maxTables, setMaxTables] = useState("15");
  const [maxMenuItems, setMaxMenuItems] = useState("60");
  const [maxStaff, setMaxStaff] = useState("10");
  const [trialDays, setTrialDays] = useState("14");
  const [graceDays, setGraceDays] = useState("7");
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setFormError(null);
    setEditingPlan(null);
    setCode("");
    setName("");
    setDescription("");
    setMonthlyPrice("1499");
    setYearlyPrice("14990");
    setMaxBranches("1");
    setMaxTables("15");
    setMaxMenuItems("60");
    setMaxStaff("10");
    setTrialDays("14");
    setGraceDays("7");
    setAnalyticsEnabled(false);
    setDialogOpen(true);
  };

  const openEdit = (plan: SubscriptionPlanView) => {
    setFormError(null);
    setEditingPlan(plan);
    setCode(plan.code);
    setName(plan.name);
    setDescription(plan.description ?? "");
    setMonthlyPrice(String(plan.monthlyPricePkr));
    setYearlyPrice(String(plan.yearlyPricePkr));
    setMaxBranches(String(plan.maxBranches));
    setMaxTables(String(plan.maxTables));
    setMaxMenuItems(String(plan.maxMenuItems));
    setMaxStaff(String(plan.maxStaff));
    setTrialDays(String(plan.trialDays));
    setGraceDays(String(plan.gracePeriodDays));
    setAnalyticsEnabled(plan.features.analytics);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        monthlyPricePkr: monthlyPrice,
        yearlyPricePkr: yearlyPrice,
        maxBranches: Number(maxBranches) || 1,
        maxTables: Number(maxTables) || 1,
        maxMenuItems: Number(maxMenuItems) || 1,
        maxStaff: Number(maxStaff) || 1,
        trialDays: Number(trialDays) || 0,
        gracePeriodDays: Number(graceDays) || 0,
        features: {
          kitchen_display: true,
          cash_payments: true,
          analytics: analyticsEnabled,
        },
      };

      const res = editingPlan
        ? await updateSubscriptionPlanFn({ data: { planId: editingPlan.id, ...payload } })
        : await createSubscriptionPlanFn({ data: { code: code.trim().toLowerCase(), ...payload } });

      if (!res.ok) {
        setFormError(res.error.message);
        toast.error(res.error.message);
        return;
      }

      toast.success(editingPlan ? "Plan updated." : "Subscription plan created.");
      setDialogOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin", "plans"] }),
        queryClient.invalidateQueries({ queryKey: ["public-pricing-plans"] }),
        queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "subscription"] }),
      ]);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan: SubscriptionPlanView) => {
    const res = await updateSubscriptionPlanFn({
      data: { planId: plan.id, isActive: !plan.isActive },
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`${plan.name} ${plan.isActive ? "deactivated" : "activated"}.`);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin", "plans"] }),
      queryClient.invalidateQueries({ queryKey: ["public-pricing-plans"] }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "subscription"] }),
    ]);
  };

  if (plansQuery.isLoading) return <DashboardLoadingSkeleton />;
  if (!plansQuery.data?.ok) {
    return <ErrorAlert message={plansQuery.data?.error.message ?? "Failed to load plans."} />;
  }

  const plans = plansQuery.data.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SaaS Billing Catalog"
        title="Subscription Plans"
        description="Configure centralized PKR pricing, usage limits, trial days, and feature entitlements."
        actions={
          <Button type="button" onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Create Plan
          </Button>
        }
      />

      {plans.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No subscription plans"
          description="Create your first SaaS plan to assign to restaurants."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-2xs"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-foreground">{plan.name}</h2>
                    <p className="font-mono text-xs text-muted-foreground">/{plan.code}</p>
                  </div>
                  <Badge variant={plan.isActive ? "default" : "secondary"}>
                    {plan.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>

                {plan.description ? (
                  <p className="text-xs text-muted-foreground">{plan.description}</p>
                ) : null}

                <div className="rounded-xl bg-secondary/40 p-3">
                  <p className="text-xl font-bold text-foreground">
                    {formatCurrency(plan.monthlyPricePkr)}
                    <span className="text-xs font-normal text-muted-foreground"> / month</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatCurrency(plan.yearlyPricePkr)} / year
                  </p>
                </div>

                <ul className="space-y-1 text-xs text-muted-foreground">
                  <li>Up to {plan.maxBranches} branches</li>
                  <li>Up to {plan.maxTables} tables</li>
                  <li>Up to {plan.maxMenuItems} menu items</li>
                  <li>Up to {plan.maxStaff} active staff</li>
                  <li>
                    Trial: {plan.trialDays}d · Grace: {plan.gracePeriodDays}d
                  </li>
                  <li>Analytics: {plan.features.analytics ? "Included" : "Not included"}</li>
                </ul>
              </div>

              <div className="mt-4 flex gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => openEdit(plan)}
                >
                  <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleToggleActive(plan)}
                >
                  <Power className="mr-1 h-3.5 w-3.5" />
                  {plan.isActive ? "Disable" : "Enable"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? `Edit Plan · ${editingPlan.name}` : "Create Subscription Plan"}
            </DialogTitle>
            <DialogDescription>
              Configure central PKR pricing and tenant usage entitlements.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {formError ? <ErrorAlert message={formError} /> : null}
            {!editingPlan ? (
              <div className="space-y-1">
                <label className="font-semibold">Plan Code *</label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="pro" />
              </div>
            ) : null}
            <div className="space-y-1">
              <label className="font-semibold">Plan Name *</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Pro" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Description</label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">Monthly Price (PKR)</label>
                <Input
                  type="number"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Yearly Price (PKR)</label>
                <Input
                  type="number"
                  value={yearlyPrice}
                  onChange={(e) => setYearlyPrice(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">Max Branches</label>
                <Input
                  type="number"
                  value={maxBranches}
                  onChange={(e) => setMaxBranches(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Max Tables</label>
                <Input
                  type="number"
                  value={maxTables}
                  onChange={(e) => setMaxTables(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Max Menu Items</label>
                <Input
                  type="number"
                  value={maxMenuItems}
                  onChange={(e) => setMaxMenuItems(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Max Staff</label>
                <Input
                  type="number"
                  value={maxStaff}
                  onChange={(e) => setMaxStaff(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">Trial Days</label>
                <Input
                  type="number"
                  value={trialDays}
                  onChange={(e) => setTrialDays(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Grace Period Days</label>
                <Input
                  type="number"
                  value={graceDays}
                  onChange={(e) => setGraceDays(e.target.value)}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-3 py-2">
              <span className="font-semibold">Enable Reports &amp; Analytics</span>
              <input
                type="checkbox"
                checked={analyticsEnabled}
                onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void handleSave()}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save Plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
