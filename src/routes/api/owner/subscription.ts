import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/owner/subscription")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getOwnerSubscriptionOverview } = await import(
          "@/modules/subscriptions/subscription.service.server"
        );
        try {
          const url = new URL(request.url);
          const restaurantId = url.searchParams.get("restaurantId") ?? "";
          return Response.json({
            ok: true,
            data: await getOwnerSubscriptionOverview(request, restaurantId),
          });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { submitManualSubscriptionPayment }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/subscriptions/subscription.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await submitManualSubscriptionPayment(request, body);
          return Response.json(
            { ok: true, data },
            { status: data.deduplicated ? 200 : 201 },
          );
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
