import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/guest/verify-location")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { verifyGuestLocation }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/location-verification/location.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const result = await verifyGuestLocation(request, body);
          return Response.json(
            { ok: true, data: result },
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
