import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/menu/availability")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listBranchMenuAvailability } =
          await import("@/modules/menu-availability/availability.service.server");
        try {
          const url = new URL(request.url);
          const data = await listBranchMenuAvailability(request, {
            branchId: url.searchParams.get("branchId"),
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { setBranchMenuItemAvailability }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-availability/availability.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await setBranchMenuItemAvailability(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
