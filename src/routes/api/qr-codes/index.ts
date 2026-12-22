import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/qr-codes/")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { generateOrRegenerateTableQr }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/qr-codes/qr.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await generateOrRegenerateTableQr(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { revokeTableQr }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/qr-codes/qr.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await revokeTableQr(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
