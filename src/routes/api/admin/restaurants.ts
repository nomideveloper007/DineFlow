import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/admin/restaurants")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getRestaurants } = await import("@/modules/restaurants/restaurant.service.server");
        try {
          const url = new URL(request.url);
          const search = url.searchParams.get("search") ?? undefined;
          const status = url.searchParams.get("status") ?? undefined;
          const data = await getRestaurants(request, {
            ...(search ? { search } : {}),
            ...(status ? { status } : {}),
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createRestaurant }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/restaurants/restaurant.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createRestaurant(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { updateRestaurantStatus }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/restaurants/restaurant.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await updateRestaurantStatus(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
