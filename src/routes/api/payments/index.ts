import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/payments/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listUnpaidOrders, listPaymentHistory } = await import(
          "@/modules/payments/payment.service.server"
        );
        try {
          const url = new URL(request.url);
          const mode = url.searchParams.get("mode") ?? "unpaid";
          const restaurantId = url.searchParams.get("restaurantId") ?? "";
          const branchId = url.searchParams.get("branchId") || undefined;
          const paymentMethod = url.searchParams.get("paymentMethod") || undefined;
          const search = url.searchParams.get("search") || undefined;

          if (mode === "history") {
            const data = await listPaymentHistory(request, {
              restaurantId,
              branchId,
              paymentMethod,
              paymentStatus: url.searchParams.get("paymentStatus") || undefined,
              dateFrom: url.searchParams.get("dateFrom") || undefined,
              dateTo: url.searchParams.get("dateTo") || undefined,
              search,
            });
            return Response.json(
              { ok: true, data },
              { status: 200, headers: { "Cache-Control": "no-store" } },
            );
          }

          const data = await listUnpaidOrders(request, {
            restaurantId,
            branchId,
            paymentMethod,
            tableNumber: url.searchParams.get("tableNumber") || undefined,
            date: url.searchParams.get("date") || undefined,
            search,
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
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { collectCashPayment }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/payments/payment.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await collectCashPayment(request, body);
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
