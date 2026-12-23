import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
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
import {
  isSupabaseBrowserConfigured,
  signOutCurrentUser,
  useViewerSession,
  VIEWER_QUERY_KEY,
} from "@/lib/auth/client-auth";
import {
  listKitchenOrdersFn,
  transitionOrderStatusFn,
} from "@/modules/kitchen/kitchen.functions";
import type { KitchenStatusFilter } from "@/modules/kitchen/kitchen.schema";
import type { KitchenOrderView } from "@/modules/kitchen/kitchen.types";
import { playKitchenOrderChime } from "@/modules/kitchen/sound";
import { STAFF_ROLE_LABELS } from "@/modules/staff/staff-permissions";
import { resolveKitchenPortalContextFn } from "@/modules/staff/staff.functions";
import type { OrderStatus } from "@/types/domain";

export const Route = createFileRoute("/kitchen/dashboard")({
  head: () => ({
    meta: [{ title: "Kitchen Portal — DineFlow" }],
  }),
  component: KitchenPortalDashboardScreen,
});

type RealtimeState = "connecting" | "live" | "reconnecting" | "offline";

const ORDER_STATUS_BADGE: Record<OrderStatus, { label: string; className: string }> = {
  placed: { label: "New Order", className: "border-blue-200 bg-blue-50 text-blue-700" },
  confirmed: { label: "Confirmed", className: "border-indigo-200 bg-indigo-50 text-indigo-700" },
  preparing: { label: "Preparing", className: "border-amber-200 bg-amber-50 text-amber-800" },
  ready: { label: "Ready", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  served: { label: "Served", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  cancelled: { label: "Cancelled", className: "border-rose-200 bg-rose-50 text-rose-700" },
};

function formatElapsed(placedAtIso: string, nowMs: number): { label: string; minutes: number } {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(placedAtIso).getTime()) / 1000));
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 1) return { label: `${diffSec}s ago`, minutes: 0 };
  if (minutes < 60) return { label: `${minutes}m ago`, minutes };
  const hours = Math.floor(minutes / 60);
  return { label: `${hours}h ${minutes % 60}m`, minutes };
}

function KitchenPortalDashboardScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewer = useViewerSession();

  const [statusFilter, setStatusFilter] = useState<KitchenStatusFilter>("active");
  const [branchFilter, setBranchFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [realtimeState, setRealtimeState] = useState<RealtimeState>("connecting");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KitchenOrderView | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedRef = useRef(false);

  const contextQuery = useQuery({
    queryKey: ["kitchen", "portal-context"],
    queryFn: async () => {
      const res = await resolveKitchenPortalContextFn();
      if (!res.ok) {
        throw new Error(res.error.message);
      }
      return res.data;
    },
    enabled: Boolean(viewer.data?.authenticated),
    retry: false,
  });

  const ctx = contextQuery.data ?? null;
  const restaurantId = ctx?.restaurantId ?? "";
  const effectiveBranchId =
    branchFilter || (ctx && ctx.branchIds.length === 1 ? ctx.branchIds[0]! : "");

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const ordersQueryKey = useMemo(
    () => ["kitchen-portal", "orders", restaurantId, effectiveBranchId, statusFilter, searchQuery],
    [restaurantId, effectiveBranchId, statusFilter, searchQuery],
  );

  const ordersQuery = useQuery({
    queryKey: ordersQueryKey,
    queryFn: () =>
      listKitchenOrdersFn({
        data: {
          restaurantId,
          branchId: effectiveBranchId || null,
          statusFilter,
          search: searchQuery.trim() || undefined,
          limit: 60,
          offset: 0,
        },
      }),
    enabled: Boolean(restaurantId),
  });

  const ordersData = ordersQuery.data?.ok ? ordersQuery.data.data : null;
  const orders = useMemo(() => {
    const list = ordersData?.orders ?? [];
    const allowedSet =
      ctx && ctx.branchIds.length > 0 ? new Set(ctx.branchIds) : null;
    const seen = new Set<string>();
    return list.filter((order) => {
      if (allowedSet && !allowedSet.has(order.branchId)) return false;
      if (seen.has(order.id)) return false;
      seen.add(order.id);
      return true;
    });
  }, [ordersData, ctx]);

  useEffect(() => {
    if (!ordersData) return;
    if (!hasInitializedRef.current) {
      for (const order of orders) {
        seenOrderIdsRef.current.add(order.id);
      }
      hasInitializedRef.current = true;
      return;
    }

    const incoming = orders.filter((order) => !seenOrderIdsRef.current.has(order.id));
    if (incoming.length === 0) return;

    for (const order of incoming) {
      seenOrderIdsRef.current.add(order.id);
    }

    const placedNew = incoming.filter((order) => order.status === "placed");
    if (placedNew.length > 0) {
      toast.info(
        placedNew.length === 1
          ? `New order ${placedNew[0]!.orderNumber} (Table ${placedNew[0]!.tableNumber})`
          : `${placedNew.length} new orders received`,
      );
      if (soundEnabled) {
        void playKitchenOrderChime();
      }
    }
  }, [orders, ordersData, soundEnabled]);

  useEffect(() => {
    if (!restaurantId || !isSupabaseBrowserConfigured()) return;

    let active = true;
    let channelRef: { unsubscribe: () => Promise<unknown> } | null = null;
    setRealtimeState("connecting");

    void (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      if (!active) return;

      const allowedSet =
        ctx && ctx.branchIds.length > 0 ? new Set(ctx.branchIds) : null;

      const channel = supabase
        .channel(`kitchen-portal-${restaurantId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "orders",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          (payload) => {
            const changedBranchId =
              (payload.new as { branch_id?: string } | null)?.branch_id ??
              (payload.old as { branch_id?: string } | null)?.branch_id;
            if (allowedSet && changedBranchId && !allowedSet.has(changedBranchId)) {
              return;
            }
            if (effectiveBranchId && changedBranchId && changedBranchId !== effectiveBranchId) {
              return;
            }
            void queryClient.invalidateQueries({
              queryKey: ["kitchen-portal", "orders", restaurantId],
            });
          },
        )
        .subscribe((status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") {
            setRealtimeState("live");
            void queryClient.invalidateQueries({
              queryKey: ["kitchen-portal", "orders", restaurantId],
            });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setRealtimeState("reconnecting");
          } else if (status === "CLOSED") {
            setRealtimeState("offline");
          }
        });

      channelRef = channel;
    })();

    return () => {
      active = false;
      if (channelRef) {
        void channelRef.unsubscribe();
      }
    };
  }, [restaurantId, effectiveBranchId, ctx, queryClient]);

  const handleTransition = async (
    order: KitchenOrderView,
    newStatus: OrderStatus,
    reason?: string,
  ) => {
    setUpdatingOrderId(order.id);
    try {
      const res = await transitionOrderStatusFn({
        data: {
          restaurantId,
          orderId: order.id,
          newStatus,
          expectedCurrentStatus: order.status,
          reason: reason?.trim() || undefined,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Order ${order.orderNumber} moved to ${ORDER_STATUS_BADGE[newStatus].label}.`);
      setCancelTarget(null);
      setCancelReason("");
      await queryClient.invalidateQueries({
        queryKey: ["kitchen-portal", "orders", restaurantId],
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSignOut = async () => {
    await signOutCurrentUser();
    queryClient.clear();
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
    await navigate({ to: "/kitchen/login" });
  };

  if (viewer.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (!viewer.data?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <ChefHat className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">Kitchen Sign-In Required</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in through the dedicated Kitchen Portal to view live preparation orders.
          </p>
          <div className="mt-5">
            <Link to="/kitchen/login">
              <Button className="w-full bg-blue-600 text-white hover:bg-blue-700">
                Go to Kitchen Login
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (contextQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (contextQuery.isError || !ctx) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h1 className="text-base font-bold text-slate-900">Kitchen Access Denied</h1>
              <p className="mt-1 text-sm text-slate-600">
                {contextQuery.error instanceof Error
                  ? contextQuery.error.message
                  : "You do not have active kitchen portal access."}
              </p>
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <Button variant="outline" onClick={() => void contextQuery.refetch()}>
              Retry
            </Button>
            <Button variant="outline" onClick={() => void handleSignOut()}>
              <LogOut className="mr-1.5 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const counts = ordersData?.counts ?? {
    placed: 0,
    confirmed: 0,
    preparing: 0,
    ready: 0,
    served: 0,
    cancelled: 0,
  };
  const activeCount = counts.placed + counts.confirmed + counts.preparing + counts.ready;

  const filterTabs: { id: KitchenStatusFilter; label: string; count: number }[] = [
    { id: "active", label: "Active Queue", count: activeCount },
    { id: "placed", label: "New Orders", count: counts.placed },
    { id: "confirmed", label: "Confirmed", count: counts.confirmed },
    { id: "preparing", label: "Preparing", count: counts.preparing },
    { id: "ready", label: "Ready", count: counts.ready },
    { id: "served", label: "Served", count: counts.served },
    { id: "cancelled", label: "Cancelled", count: counts.cancelled },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ChefHat className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                  {ctx.restaurantName} · Kitchen
                </h1>
                <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
                  {ctx.staffRole === "owner"
                    ? "Owner"
                    : ctx.staffRole === "manager"
                      ? "Manager"
                      : STAFF_ROLE_LABELS[ctx.staffRole]}
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                Branches: {ctx.branchNames.join(", ") || "Authorized Branches"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={
                realtimeState === "live"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : realtimeState === "reconnecting" || realtimeState === "connecting"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
              }
            >
              {realtimeState === "live" ? (
                <Wifi className="mr-1 h-3.5 w-3.5" />
              ) : (
                <WifiOff className="mr-1 h-3.5 w-3.5" />
              )}
              {realtimeState === "live" ? "Live" : realtimeState}
            </Badge>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setSoundEnabled((prev) => !prev)}
            >
              {soundEnabled ? (
                <Volume2 className="mr-1.5 h-4 w-4 text-blue-600" />
              ) : (
                <VolumeX className="mr-1.5 h-4 w-4 text-slate-400" />
              )}
              {soundEnabled ? "Sound On" : "Muted"}
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => void ordersQuery.refetch()}
              disabled={ordersQuery.isFetching}
            >
              <RefreshCw
                className={`mr-1.5 h-4 w-4 ${ordersQuery.isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>

            <Button size="sm" variant="outline" onClick={() => void handleSignOut()}>
              <LogOut className="mr-1.5 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order # (e.g. DF-...)"
                className="pl-9"
              />
            </div>

            {ctx.branchIds.length > 1 ? (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter by authorized branch"
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
              >
                <option value="">All Authorized Branches</option>
                {ctx.branchIds.map((id, idx) => (
                  <option key={id} value={id}>
                    {ctx.branchNames[idx] ?? id}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active ? "bg-white/20 text-white" : "bg-white text-slate-700"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {ordersQuery.data && !ordersQuery.data.ok ? (
          <ErrorAlert message={ordersQuery.data.error.message} />
        ) : ordersQuery.isLoading ? (
          <DashboardLoadingSkeleton />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ChefHat}
            title="No orders in this queue"
            description="Incoming table orders for your authorized branch will appear here in realtime."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((order) => {
              const elapsed = formatElapsed(order.placedAt, nowMs);
              const badge = ORDER_STATUS_BADGE[order.status];
              const isOverdue =
                (order.status === "placed" ||
                  order.status === "confirmed" ||
                  order.status === "preparing") &&
                elapsed.minutes >= 15;
              const isUpdating = updatingOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm ${
                    isOverdue
                      ? "border-amber-300 ring-1 ring-amber-200"
                      : "border-slate-200"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-slate-900">
                            {order.orderNumber}
                          </span>
                          <Badge variant="outline" className={badge.className}>
                            {badge.label}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Table {order.tableNumber} · {order.branchName}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          isOverdue
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {elapsed.label}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      {order.items.map((item) => (
                        <div key={item.id} className="text-sm">
                          <div className="font-semibold text-slate-900">
                            {item.quantity}x {item.itemName}
                            {item.variantName ? (
                              <span className="ml-1 font-normal text-slate-500">
                                ({item.variantName})
                              </span>
                            ) : null}
                          </div>
                          {item.modifiers.length > 0 ? (
                            <p className="text-xs text-slate-500">
                              {item.modifiers
                                .map((m) => `${m.groupName}: ${m.optionName}`)
                                .join(" · ")}
                            </p>
                          ) : null}
                          {item.specialInstructions ? (
                            <p className="mt-0.5 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                              Note: {item.specialInstructions}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    {order.customerNote ? (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <span className="font-semibold">Customer Note:</span>{" "}
                        {order.customerNote}
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    {order.status === "placed" ? (
                      <Button
                        size="sm"
                        className="flex-1 bg-blue-600 text-white hover:bg-blue-700"
                        disabled={isUpdating}
                        onClick={() => void handleTransition(order, "confirmed")}
                      >
                        {isUpdating ? (
                          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-1.5 h-4 w-4" />
                        )}
                        Confirm Order
                      </Button>
                    ) : null}

                    {order.status === "confirmed" ? (
                      <Button
                        size="sm"
                        className="flex-1 bg-amber-600 text-white hover:bg-amber-700"
                        disabled={isUpdating}
                        onClick={() => void handleTransition(order, "preparing")}
                      >
                        <Flame className="mr-1.5 h-4 w-4" />
                        Start Preparing
                      </Button>
                    ) : null}

                    {order.status === "preparing" ? (
                      <Button
                        size="sm"
                        className="flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
                        disabled={isUpdating}
                        onClick={() => void handleTransition(order, "ready")}
                      >
                        <CheckCircle2 className="mr-1.5 h-4 w-4" />
                        Mark Ready
                      </Button>
                    ) : null}

                    {ctx.capabilities.canCancelKitchenOrders &&
                    (order.status === "placed" ||
                      order.status === "confirmed" ||
                      order.status === "preparing") ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-rose-200 text-rose-600 hover:bg-rose-50"
                        disabled={isUpdating}
                        onClick={() => {
                          setCancelTarget(order);
                          setCancelReason("");
                        }}
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
              Cancel Order {cancelTarget?.orderNumber}
            </DialogTitle>
            <DialogDescription>
              Provide a reason for cancelling this order. This action is recorded in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Item out of stock..."
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Order
            </Button>
            <Button
              variant="destructive"
              disabled={!cancelTarget || !cancelReason.trim() || updatingOrderId === cancelTarget?.id}
              onClick={() => {
                if (cancelTarget) {
                  void handleTransition(cancelTarget, "cancelled", cancelReason);
                }
              }}
            >
              Confirm Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
