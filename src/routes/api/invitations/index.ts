import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/invitations/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { validateInvitation, listRestaurantInvitations } =
          await import("@/modules/invitations/invitation.service.server");
        try {
          const url = new URL(request.url);
          const token = url.searchParams.get("token");
          if (token) {
            const data = await validateInvitation({ token }, request);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const restaurantId = url.searchParams.get("restaurantId");
          const data = await listRestaurantInvitations(request, restaurantId);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createInvitation }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/invitations/invitation.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createInvitation(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { acceptInvitation, revokeInvitation }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/invitations/invitation.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "revoke") {
            const data = await revokeInvitation(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const data = await acceptInvitation(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
