import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/menu/items")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listMenuItems } = await import("@/modules/menu-items/item.service.server");
        try {
          const url = new URL(request.url);
          const data = await listMenuItems(request, {
            restaurantId: url.searchParams.get("restaurantId"),
            categoryId: url.searchParams.get("categoryId") ?? undefined,
            search: url.searchParams.get("search") ?? undefined,
            statusFilter: url.searchParams.get("statusFilter") ?? "all",
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createMenuItem }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-items/item.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createMenuItem(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { updateMenuItem, archiveMenuItem }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-items/item.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "archive") {
            const data = await archiveMenuItem(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const data = await updateMenuItem(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
