import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/analytics/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getRestaurantAnalytics } = await import(
          "@/modules/analytics/analytics.service.server"
        );
        try {
          const url = new URL(request.url);
          const data = await getRestaurantAnalytics(request, {
            restaurantId: url.searchParams.get("restaurantId") ?? "",
            branchId: url.searchParams.get("branchId") || undefined,
            preset: url.searchParams.get("preset") ?? "last_7_days",
            granularity: url.searchParams.get("granularity") ?? "day",
            customStartDate: url.searchParams.get("customStartDate") || undefined,
            customEndDate: url.searchParams.get("customEndDate") || undefined,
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
