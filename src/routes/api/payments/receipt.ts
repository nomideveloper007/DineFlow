import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/payments/receipt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getDigitalReceipt } = await import("@/modules/payments/payment.service.server");
        try {
          const url = new URL(request.url);
          const data = await getDigitalReceipt(request, {
            restaurantId: url.searchParams.get("restaurantId") ?? "",
            paymentId: url.searchParams.get("paymentId") ?? "",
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
    },
  },
});
