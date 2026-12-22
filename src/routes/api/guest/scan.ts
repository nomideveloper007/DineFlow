import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/guest/scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { startGuestSessionFromQr }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/guest-sessions/guest-session.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const result = await startGuestSessionFromQr(request, body);
          const headers = new Headers({
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          });
          if (result.setCookieHeader) {
            headers.set("Set-Cookie", result.setCookieHeader);
          }
          return new Response(
            JSON.stringify({
              ok: true,
              data: {
                session: result.session,
                reusedExistingSession: result.reusedExistingSession,
              },
            }),
            { status: 200, headers },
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
