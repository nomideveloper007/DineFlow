import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  History,
  Loader2,
  RefreshCw,
  Search,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import {
  getKitchenOrderDetailFn,
  listKitchenOrdersFn,
  transitionOrderStatusFn,
} from "@/modules/kitchen/kitchen.functions";
import type { KitchenStatusFilter } from "@/modules/kitchen/kitchen.schema";
import type {
  KitchenOrderView,
  OrderStatusHistoryEntry,
} from "@/modules/kitchen/kitchen.types";
import { playKitchenOrderChime } from "@/modules/kitchen/sound";
import type { OrderStatus, RestaurantRole } from "@/types/domain";

export const Route = createFileRoute("/owner/kitchen")({
  head: () => ({
    meta: [{ title: "Kitchen Display & Orders — DineFlow" }],
  }),
  component: KitchenDashboardScreen,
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

function KitchenDashboardScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) =>
      m.role === "owner" || m.role === "manager" || m.role === "staff" || m.role === "kitchen",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const userRole: RestaurantRole = membership?.role ?? "staff";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [branchFilter, setBranchFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<KitchenStatusFilter>("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [limit, setLimit] = useState(50);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [realtimeState, setRealtimeState] = useState<RealtimeState>("connecting");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KitchenOrderView | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [historyTarget, setHistoryTarget] = useState<KitchenOrderView | null>(null);
  const [historyEntries, setHistoryEntries] = useState<OrderStatusHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Deduplication sets so sound & toast only fire once per newly received order ID
  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const hasInitializedOrdersRef = useRef(false);
  const hasConnectedOnceRef = useRef(false);

  // Live elapsed-time ticker (15s)
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && (userRole === "owner" || userRole === "manager"),
  });

  const ordersQueryKey = useMemo(
    () =>
      [
        "dineflow",
        "kitchen",
        "orders",
        restaurantId,
        branchFilter || "all",
        statusFilter,
        searchQuery.trim(),
        limit,
      ] as const,
    [restaurantId, branchFilter, statusFilter, searchQuery, limit],
  );

  const ordersQuery = useQuery({
    queryKey: ordersQueryKey,
    queryFn: () =>
      listKitchenOrdersFn({
        data: {
          restaurantId,
          branchId: branchFilter || null,
          statusFilter,
          search: searchQuery.trim() || undefined,
          limit,
          offset: 0,
        },
      }),
    enabled: Boolean(restaurantId),
  });

  const ordersData = ordersQuery.data?.ok ? ordersQuery.data.data : null;
  const orders = useMemo(() => {
    const list = ordersData?.orders ?? [];
    // Deduplicate by order ID in case of concurrent realtime + query updates
    const seen = new Set<string>();
    return list.filter((o) => {
      if (seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
  }, [ordersData]);

  // Trigger sound & toast for genuinely new "placed" orders
  useEffect(() => {
    if (!ordersData) return;
    if (!hasInitializedOrdersRef.current) {
      for (const o of orders) {
        seenOrderIdsRef.current.add(o.id);
      }
      hasInitializedOrdersRef.current = true;
      return;
    }

    const brandNewOrders = orders.filter((o) => !seenOrderIdsRef.current.has(o.id));
    if (brandNewOrders.length === 0) return;

    for (const o of brandNewOrders) {
      seenOrderIdsRef.current.add(o.id);
    }

    const newPlaced = brandNewOrders.filter((o) => o.status === "placed");
    if (newPlaced.length > 0) {
      toast.info(
        newPlaced.length === 1
          ? `New order ${newPlaced[0]!.orderNumber} (Table #${newPlaced[0]!.tableNumber})`
          : `${newPlaced.length} new orders received`,
      );
      if (soundEnabled) {
        void playKitchenOrderChime().then((played) => {
          if (!played) setAutoplayBlocked(true);
          else setAutoplayBlocked(false);
        });
      }
    }
  }, [orders, ordersData, soundEnabled]);

  // Supabase Realtime subscription scoped to this restaurant (and branch if selected)
  useEffect(() => {
    if (!restaurantId) return;

    let active = true;
    let cleanupChannel: (() => void) | undefined;

    void import("@/integrations/supabase/client").then(({ supabase }) => {
      if (!active) return;

      const filter = branchFilter
        ? `restaurant_id=eq.${restaurantId}`
        : `restaurant_id=eq.${restaurantId}`;

      const channel = supabase
        .channel(`kitchen-orders:${restaurantId}:${branchFilter || "all"}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "orders",
            filter,
          },
          (payload) => {
            const changedBranchId =
              (payload.new as { branch_id?: string } | null)?.branch_id ??
              (payload.old as { branch_id?: string } | null)?.branch_id;
            if (branchFilter && changedBranchId && changedBranchId !== branchFilter) {
              return;
            }
            void queryClient.invalidateQueries({
              queryKey: ["dineflow", "kitchen", "orders", restaurantId],
            });
          },
        )
        .subscribe((status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") {
            setRealtimeState("live");
            if (hasConnectedOnceRef.current) {
              // Refetch latest server state after reconnection
              void queryClient.invalidateQueries({
                queryKey: ["dineflow", "kitchen", "orders", restaurantId],
              });
            }
            hasConnectedOnceRef.current = true;
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setRealtimeState("reconnecting");
          } else if (status === "CLOSED") {
            setRealtimeState("offline");
          }
        });

      cleanupChannel = () => {
        void supabase.removeChannel(channel);
      };
    });

    return () => {
      active = false;
      cleanupChannel?.();
    };
  }, [restaurantId, branchFilter, queryClient]);

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      const played = await playKitchenOrderChime();
      setAutoplayBlocked(!played);
      if (played) toast.success("Kitchen sound alerts enabled.");
    }
  };

  const handleTransition = async (
    order: KitchenOrderView,
    newStatus: OrderStatus,
    reason?: string,
  ) => {
    if (busyOrderId) return;
    setBusyOrderId(order.id);
    try {
      const res = await transitionOrderStatusFn({
        data: {
          restaurantId,
          orderId: order.id,
          newStatus,
          expectedCurrentStatus: order.status,
          reason: reason ?? null,
        },
      });

      if (!res.ok) {
        toast.error(res.error.message);
        await queryClient.invalidateQueries({
          queryKey: ["dineflow", "kitchen", "orders", restaurantId],
        });
        return;
      }

      toast.success(`Order ${order.orderNumber} marked ${ORDER_STATUS_BADGE[newStatus].label}.`);
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "kitchen", "orders", restaurantId],
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleOpenHistory = async (order: KitchenOrderView) => {
    setHistoryTarget(order);
    setHistoryLoading(true);
    setHistoryEntries([]);
    try {
      const res = await getKitchenOrderDetailFn({
        data: { restaurantId, orderId: order.id },
      });
      if (res.ok) {
        setHistoryEntries(res.data.history);
      } else {
        toast.error(res.error.message);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  const branches = branchesQuery.data?.ok ? branchesQuery.data.data : [];
  const counts = ordersData?.counts ?? {
    placed: 0,
    confirmed: 0,
    preparing: 0,
    ready: 0,
    served: 0,
    cancelled: 0,
  };
  const activeCount = counts.placed + counts.confirmed + counts.preparing + counts.ready;

  const canFullKitchenActions =
    userRole === "owner" || userRole === "manager" || userRole === "kitchen";

  if (viewer.isLoading || (ordersQuery.isLoading && !ordersData)) {
    return <DashboardLoadingSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kitchen Display System"
        title="Kitchen & Live Orders"
        description="Receive table orders in realtime, manage preparation stages, and coordinate service."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Realtime Status Indicator */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                realtimeState === "live"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : realtimeState === "reconnecting" || realtimeState === "connecting"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {realtimeState === "live" ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {realtimeState === "live"
                ? "Live"
                : realtimeState === "reconnecting"
                  ? "Reconnecting..."
                  : realtimeState === "connecting"
                    ? "Connecting..."
                    : "Offline"}
            </span>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleToggleSound()}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="mr-1.5 h-4 w-4 text-primary" />
                  Sound On
                </>
              ) : (
                <>
                  <VolumeX className="mr-1.5 h-4 w-4 text-muted-foreground" />
                  Sound Off
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void queryClient.invalidateQueries({
                  queryKey: ["dineflow", "kitchen", "orders", restaurantId],
                })
              }
            >
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Refresh
            </Button>
          </div>
        }
      />

      {autoplayBlocked && soundEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>
            Browser autoplay blocked the chime. Click &ldquo;Enable Audio&rdquo; once to allow sound
            notifications for new orders.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void playKitchenOrderChime().then((played) => setAutoplayBlocked(!played));
            }}
          >
            Enable Audio
          </Button>
        </div>
      ) : null}

      {/* Filters & Status Tabs */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order # (e.g. DF-...)"
              className="pl-9"
            />
          </div>

          {branches.length > 0 ? (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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

        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "active", label: "Active Queue", count: activeCount },
              { key: "placed", label: "New Orders", count: counts.placed },
              { key: "confirmed", label: "Confirmed", count: counts.confirmed },
              { key: "preparing", label: "Preparing", count: counts.preparing },
              { key: "ready", label: "Ready", count: counts.ready },
              { key: "served", label: "Served", count: counts.served },
              { key: "cancelled", label: "Cancelled", count: counts.cancelled },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                  statusFilter === tab.key
                    ? "bg-white/20 text-white"
                    : "bg-background text-foreground"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {ordersQuery.data && !ordersQuery.data.ok ? (
        <ErrorAlert message={ordersQuery.data.error.message} />
      ) : null}

      {/* Order Cards Grid */}
      {orders.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="No orders in this view"
          description="New customer table orders will appear here automatically in realtime."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {orders.map((order) => {
            const elapsed = formatElapsed(order.placedAt, nowMs);
            const isActiveOrder = ["placed", "confirmed", "preparing"].includes(order.status);
            const isCriticalWait = isActiveOrder && elapsed.minutes >= 25;
            const isWarningWait = isActiveOrder && elapsed.minutes >= 15 && elapsed.minutes < 25;
            const statusMeta = ORDER_STATUS_BADGE[order.status];
            const isBusy = busyOrderId === order.id;

            return (
              <article
                key={order.id}
                className={`flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-2xs transition-all ${
                  order.status === "placed"
                    ? "border-primary/50 ring-1 ring-primary/15"
                    : isCriticalWait
                      ? "border-rose-300 ring-1 ring-rose-200"
                      : isWarningWait
                        ? "border-amber-300"
                        : "border-border"
                }`}
              >
                <div className="space-y-4">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">
                          {order.orderNumber}
                        </span>
                        {order.status === "placed" ? (
                          <span className="inline-flex items-center gap-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                            <Flame className="h-3 w-3" />
                            New
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {order.branchName} ·{" "}
                        <span className="font-semibold text-foreground">
                          Table #{order.tableNumber}
                        </span>
                      </p>
                    </div>

                    <Badge variant="outline" className={statusMeta.className}>
                      {statusMeta.label}
                    </Badge>
                  </div>

                  {/* Timestamps & Elapsed */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      {new Date(order.placedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isCriticalWait
                          ? "text-rose-700"
                          : isWarningWait
                            ? "text-amber-700"
                            : "text-foreground"
                      }`}
                    >
                      {isCriticalWait ? <AlertTriangle className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                      {elapsed.label}
                    </span>
                  </div>

                  {/* Ordered Items */}
                  <div className="space-y-2.5 border-t border-border pt-3">
                    {order.items.map((item) => (
                      <div key={item.id} className="text-sm">
                        <div className="flex items-start gap-2">
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-secondary px-1 text-xs font-bold text-foreground">
                            {item.quantity}×
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-foreground">
                              {item.itemName}
                              {item.variantName ? (
                                <span className="ml-1 font-normal text-muted-foreground">
                                  ({item.variantName})
                                </span>
                              ) : null}
                            </p>
                            {item.modifiers.length > 0 ? (
                              <p className="text-xs text-muted-foreground">
                                + {item.modifiers.map((m) => m.optionName).join(", ")}
                              </p>
                            ) : null}
                            {item.specialInstructions ? (
                              <p className="mt-0.5 rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
                                Note: {item.specialInstructions}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {order.customerNote ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                      <span className="font-semibold">Table Note:</span> {order.customerNote}
                    </div>
                  ) : null}
                </div>

                {/* Card Footer & Status Actions */}
                <div className="mt-5 space-y-3 border-t border-border pt-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {order.paymentMethod === "cash_at_table"
                        ? "Cash at Table"
                        : "Cash at Counter"}{" "}
                      · {formatCurrency(order.totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleOpenHistory(order)}
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      <History className="h-3.5 w-3.5" />
                      History
                    </button>
                  </div>

                  {isRestaurantActive ? (
                    <div className="flex flex-wrap gap-2">
                      {order.status === "placed" ? (
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() => void handleTransition(order, "confirmed")}
                        >
                          {isBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                          Confirm Order
                        </Button>
                      ) : null}

                      {order.status === "confirmed" && canFullKitchenActions ? (
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1"
                          disabled={isBusy}
                          onClick={() => void handleTransition(order, "preparing")}
                        >
                          {isBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                          Start Preparing
                        </Button>
                      ) : null}

                      {order.status === "preparing" && canFullKitchenActions ? (
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
                          disabled={isBusy}
                          onClick={() => void handleTransition(order, "ready")}
                        >
                          {isBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          Mark Ready
                        </Button>
                      ) : null}

                      {order.status === "ready" ? (
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1 bg-emerald-600 text-white hover:bg-emerald-700"
                          disabled={isBusy}
                          onClick={() => void handleTransition(order, "served")}
                        >
                          {isBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                          <UtensilsCrossed className="mr-1.5 h-3.5 w-3.5" />
                          Mark Served
                        </Button>
                      ) : null}

                      {["placed", "confirmed", "preparing"].includes(order.status) &&
                      canFullKitchenActions ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-700 hover:bg-rose-50"
                          disabled={isBusy}
                          onClick={() => {
                            setCancelTarget(order);
                            setCancelReason("");
                          }}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {ordersData?.hasMore ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => setLimit((prev) => prev + 50)}
          >
            Load More Orders
          </Button>
        </div>
      ) : null}

      {/* Cancel Confirmation Modal */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => (!open ? setCancelTarget(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Order {cancelTarget?.orderNumber}?</DialogTitle>
            <DialogDescription>
              This action is terminal and will be recorded in the order audit trail.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label className="text-xs font-semibold text-foreground">
              Cancellation Reason (Optional)
            </label>
            <Textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="e.g., Item out of stock, customer requested cancellation..."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Order
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={Boolean(busyOrderId)}
              onClick={() => {
                if (!cancelTarget) return;
                const target = cancelTarget;
                setCancelTarget(null);
                void handleTransition(target, "cancelled", cancelReason);
              }}
            >
              Confirm Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Order Status History Modal */}
      <Dialog open={Boolean(historyTarget)} onOpenChange={(open) => (!open ? setHistoryTarget(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Status History · {historyTarget?.orderNumber}</DialogTitle>
            <DialogDescription>
              Audit log of staff status changes for Table #{historyTarget?.tableNumber}.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2.5 overflow-y-auto py-2">
            {historyLoading ? (
              <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading history...
              </div>
            ) : historyEntries.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Order is currently in its initial placed state.
              </p>
            ) : (
              historyEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-border bg-secondary/30 p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-foreground">
                    <span>
                      {entry.previousStatus ?? "initial"} → {entry.newStatus}
                    </span>
                    <span className="font-normal text-muted-foreground">
                      {new Date(entry.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    By: {entry.changedByName ?? "Staff"}
                  </p>
                  {entry.reason ? (
                    <p className="mt-1 text-rose-700">Reason: {entry.reason}</p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
