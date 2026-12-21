import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/branches/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getBranches } = await import("@/modules/branches/branch.service.server");
        try {
          const url = new URL(request.url);
          const restaurantId = url.searchParams.get("restaurantId");
          const data = await getBranches(request, restaurantId);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createBranch }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/branches/branch.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createBranch(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { updateBranch, deactivateBranch }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/branches/branch.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "deactivate") {
            const data = await deactivateBranch(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const data = await updateBranch(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
