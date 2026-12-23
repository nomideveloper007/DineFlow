import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/guest/orders/$orderId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { getGuestOrderConfirmation } = await import("@/modules/orders/order.service.server");
        try {
          const data = await getGuestOrderConfirmation(request, params.orderId);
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
