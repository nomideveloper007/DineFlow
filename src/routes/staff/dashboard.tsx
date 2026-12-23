import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  TableProperties,
  UtensilsCrossed,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
} from "@/components/shared/page-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  isSupabaseBrowserConfigured,
  signOutCurrentUser,
  useViewerSession,
  VIEWER_QUERY_KEY,
} from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import {
  getWaiterDashboardFn,
  markWaiterOrderServedFn,
} from "@/modules/staff/staff.functions";
import type { OrderStatus } from "@/types/domain";

export const Route = createFileRoute("/staff/dashboard")({
  head: () => ({
    meta: [{ title: "Staff Floor Dashboard — DineFlow" }],
  }),
  component: StaffDashboardScreen,
});

const STATUS_STYLE: Record<OrderStatus, { label: string; className: string }> = {
  placed: { label: "New Order", className: "border-blue-200 bg-blue-50 text-blue-700" },
  confirmed: { label: "Confirmed", className: "border-indigo-200 bg-indigo-50 text-indigo-700" },
  preparing: { label: "Preparing", className: "border-amber-200 bg-amber-50 text-amber-800" },
  ready: { label: "Ready to Serve", className: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  served: { label: "Served", className: "border-slate-200 bg-slate-100 text-slate-700" },
  cancelled: { label: "Cancelled", className: "border-rose-200 bg-rose-50 text-rose-700" },
};

function StaffDashboardScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewer = useViewerSession();
  const [servingOrderId, setServingOrderId] = useState<string | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string>("all");

  const dashboardQuery = useQuery({
    queryKey: ["staff", "waiter-dashboard"],
    queryFn: async () => {
      const res = await getWaiterDashboardFn();
      if (!res.ok) {
        throw new Error(res.error.message);
      }
      return res.data;
    },
    enabled: Boolean(viewer.data?.authenticated),
    retry: false,
  });

  const restaurantId = dashboardQuery.data?.staff.restaurantId ?? null;

  useEffect(() => {
    if (!restaurantId || !isSupabaseBrowserConfigured()) return;
    let active = true;
    let channelRef: { unsubscribe: () => Promise<unknown> } | null = null;

    void (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      if (!active) return;

      const channel = supabase
        .channel(`staff-floor-orders-${restaurantId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "orders",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          () => {
            void queryClient.invalidateQueries({ queryKey: ["staff", "waiter-dashboard"] });
          },
        )
        .subscribe();

      channelRef = channel;
    })();

    return () => {
      active = false;
      if (channelRef) {
        void channelRef.unsubscribe();
      }
    };
  }, [restaurantId, queryClient]);

  const handleMarkServed = async (orderId: string, orderNumber: string) => {
    setServingOrderId(orderId);
    try {
      const res = await markWaiterOrderServedFn({ data: { orderId } });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Order ${orderNumber} marked as served.`);
      await queryClient.invalidateQueries({ queryKey: ["staff", "waiter-dashboard"] });
    } finally {
      setServingOrderId(null);
    }
  };

  const handleSignOut = async () => {
    await signOutCurrentUser();
    queryClient.clear();
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
    await navigate({ to: "/login" });
  };

  if (viewer.isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (!viewer.data?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">Staff Sign-In Required</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in with your restaurant staff account to view your assigned tables and service tasks.
          </p>
          <div className="mt-5">
            <Link to="/login">
              <Button className="w-full bg-blue-600 text-white hover:bg-blue-700">
                Go to Sign In
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (dashboardQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-8">
        <div className="mx-auto max-w-lg space-y-4">
          <div className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h1 className="text-base font-bold text-slate-900">Access Unavailable</h1>
                <p className="mt-1 text-sm text-slate-600">
                  {dashboardQuery.error instanceof Error
                    ? dashboardQuery.error.message
                    : "Your staff profile is not active or could not be loaded."}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void dashboardQuery.refetch()}>
                Retry
              </Button>
              <Button variant="outline" onClick={() => void handleSignOut()}>
                <LogOut className="mr-1.5 h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const data = dashboardQuery.data;
  const filteredOrders =
    selectedTableId === "all"
      ? data.activeOrders
      : data.activeOrders.filter((order) => order.tableId === selectedTableId);

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {data.restaurantName}
                </h1>
                <p className="truncate text-xs text-slate-500">
                  {data.staff.fullName} · {data.branchNames.join(", ") || "Assigned Branch"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void dashboardQuery.refetch()}
              disabled={dashboardQuery.isFetching}
              aria-label="Refresh floor dashboard"
            >
              <RefreshCw
                className={`h-4 w-4 ${dashboardQuery.isFetching ? "animate-spin" : ""}`}
              />
            </Button>
            <Button size="sm" variant="outline" onClick={() => void handleSignOut()}>
              <LogOut className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {data.readyToServeCount > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
            <div className="flex items-center gap-2.5">
              <BellRing className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold">
                  {data.readyToServeCount} {data.readyToServeCount === 1 ? "order is" : "orders are"} ready to serve
                </p>
                <p className="text-xs text-emerald-700">
                  Pick up from kitchen pass and tap Mark Served at the table.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
              My Assigned Tables ({data.assignedTables.length})
            </h2>
            {selectedTableId !== "all" ? (
              <button
                type="button"
                onClick={() => setSelectedTableId("all")}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Show all tables
              </button>
            ) : null}
          </div>

          {data.assignedTables.length === 0 ? (
            <EmptyState
              icon={TableProperties}
              title="No tables assigned yet"
              description="Ask your restaurant owner or manager to assign floor tables to your profile."
            />
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {data.assignedTables.map((table) => {
                const tableOrders = data.activeOrders.filter((o) => o.tableId === table.tableId);
                const readyCount = tableOrders.filter((o) => o.status === "ready").length;
                const isSelected = selectedTableId === table.tableId;
                return (
                  <button
                    key={table.tableId}
                    type="button"
                    onClick={() =>
                      setSelectedTableId(isSelected ? "all" : table.tableId)
                    }
                    className={`rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Table {table.tableNumber}
                      </span>
                      {readyCount > 0 ? (
                        <Badge className="bg-emerald-600 text-white">{readyCount} Ready</Badge>
                      ) : tableOrders.length > 0 ? (
                        <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
                          {tableOrders.length} Active
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {table.branchName} · {table.capacity} seats
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
            Active Service Orders ({filteredOrders.length})
          </h2>

          {dashboardQuery.isError ? (
            <ErrorAlert message="Could not load active orders." />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No active orders"
              description="Orders placed at your assigned tables will appear here in realtime."
            />
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const statusMeta = STATUS_STYLE[order.status];
                const isServing = servingOrderId === order.id;
                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl border bg-white p-4 shadow-sm ${
                      order.status === "ready"
                        ? "border-emerald-300 ring-1 ring-emerald-200"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-slate-900">
                            Table {order.tableNumber}
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            #{order.orderNumber}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Placed{" "}
                          {new Date(order.placedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <Badge variant="outline" className={statusMeta.className}>
                        {statusMeta.label}
                      </Badge>
                    </div>

                    <div className="mt-3 space-y-1 border-t border-slate-100 pt-3">
                      {order.itemsSummary.map((line, index) => (
                        <div key={`${order.id}-item-${index}`} className="text-sm font-medium text-slate-800">
                          {line}
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-sm font-bold text-slate-900">
                        {formatCurrency(order.totalAmount)}
                      </span>
                      {order.status === "ready" ? (
                        <Button
                          size="sm"
                          className="bg-emerald-600 text-white hover:bg-emerald-700"
                          disabled={isServing}
                          onClick={() => void handleMarkServed(order.id, order.orderNumber)}
                        >
                          {isServing ? (
                            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                          )}
                          Mark Served
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Waiting for kitchen
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
