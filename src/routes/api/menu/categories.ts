import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/menu/categories")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listMenuCategories } =
          await import("@/modules/menu-categories/category.service.server");
        try {
          const url = new URL(request.url);
          const data = await listMenuCategories(request, {
            restaurantId: url.searchParams.get("restaurantId"),
            search: url.searchParams.get("search") ?? undefined,
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createMenuCategory }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-categories/category.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createMenuCategory(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [
          { enforceSameOrigin },
          { updateMenuCategory, reorderMenuCategories, removeMenuCategory },
        ] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-categories/category.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "reorder") {
            const data = await reorderMenuCategories(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          if (body.action === "remove") {
            const data = await removeMenuCategory(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const data = await updateMenuCategory(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
