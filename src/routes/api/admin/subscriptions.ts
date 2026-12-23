import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/admin/subscriptions")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const {
          listAllSubscriptions,
          listSubscriptionPaymentsAdmin,
          listSubscriptionPlans,
        } = await import("@/modules/subscriptions/subscription.service.server");
        try {
          const url = new URL(request.url);
          const view = url.searchParams.get("view") ?? "subscriptions";
          if (view === "plans") {
            return Response.json({ ok: true, data: await listSubscriptionPlans(request, true) });
          }
          if (view === "payments") {
            return Response.json({
              ok: true,
              data: await listSubscriptionPaymentsAdmin(
                request,
                url.searchParams.get("restaurantId") || undefined,
              ),
            });
          }
          return Response.json({ ok: true, data: await listAllSubscriptions(request) });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [
          { enforceSameOrigin },
          {
            assignRestaurantSubscription,
            createSubscriptionPlan,
            reviewSubscriptionPayment,
            transitionRestaurantSubscriptionStatus,
          },
        ] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/subscriptions/subscription.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string };
          if (body.action === "create_plan") {
            return Response.json(
              { ok: true, data: await createSubscriptionPlan(request, body) },
              { status: 201 },
            );
          }
          if (body.action === "assign_subscription") {
            return Response.json({
              ok: true,
              data: await assignRestaurantSubscription(request, body),
            });
          }
          if (body.action === "transition_status") {
            return Response.json({
              ok: true,
              data: await transitionRestaurantSubscriptionStatus(request, body),
            });
          }
          if (body.action === "review_payment") {
            return Response.json({
              ok: true,
              data: await reviewSubscriptionPayment(request, body),
            });
          }
          return Response.json(
            { ok: false, error: { message: "Unsupported subscription admin action." } },
            { status: 400 },
          );
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
