import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/kitchen/orders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listKitchenOrders } = await import("@/modules/kitchen/kitchen.service.server");
        try {
          const url = new URL(request.url);
          const data = await listKitchenOrders(request, {
            restaurantId: url.searchParams.get("restaurantId") ?? "",
            branchId: url.searchParams.get("branchId") || undefined,
            statusFilter: url.searchParams.get("statusFilter") ?? "active",
            search: url.searchParams.get("search") || undefined,
          });
          return Response.json(
            { ok: true, data },
            { status: 200, headers: { "Cache-Control": "no-store" } },
          );
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json(
            { ok: false, error: pub },
            { status: pub.statusCode, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { transitionKitchenOrderStatus }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/kitchen/kitchen.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await transitionKitchenOrderStatus(request, body);
          return Response.json(
            { ok: true, data },
            { status: 200, headers: { "Cache-Control": "no-store" } },
          );
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json(
            { ok: false, error: pub },
            { status: pub.statusCode, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
