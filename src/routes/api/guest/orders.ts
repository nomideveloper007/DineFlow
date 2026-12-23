import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/guest/orders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listGuestSessionOrders } = await import("@/modules/orders/order.service.server");
        try {
          const data = await listGuestSessionOrders(request);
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
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { placeGuestOrder }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/orders/order.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await placeGuestOrder(request, body);
          return Response.json(
            { ok: true, data },
            { status: data.deduplicated ? 200 : 201, headers: { "Cache-Control": "no-store" } },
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
