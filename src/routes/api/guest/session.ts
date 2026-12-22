import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/guest/session")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getPublicGuestSession } =
          await import("@/modules/guest-sessions/guest-session.service.server");
        try {
          const session = await getPublicGuestSession(request);
          return Response.json(
            { ok: true, data: session },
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
      DELETE: async ({ request }) => {
        const [{ enforceSameOrigin }, { buildClearGuestSessionCookieHeader }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/security/session-cookie.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const headers = new Headers({
            "Content-Type": "application/json",
            "Set-Cookie": buildClearGuestSessionCookieHeader(request),
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
