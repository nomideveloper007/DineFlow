import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/menu/variants")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createItemVariant }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/item-variants/variant.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createItemVariant(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { updateItemVariant, archiveItemVariant }] =
          await Promise.all([
            import("@/lib/security/origin.server"),
            import("@/modules/item-variants/variant.service.server"),
          ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "archive") {
            const data = await archiveItemVariant(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const data = await updateItemVariant(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
