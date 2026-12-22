import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/menu/modifiers")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listModifierGroups } = await import("@/modules/modifiers/modifier.service.server");
        try {
          const url = new URL(request.url);
          const data = await listModifierGroups(request, {
            restaurantId: url.searchParams.get("restaurantId"),
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createModifierGroup, createModifierOption }] =
          await Promise.all([
            import("@/lib/security/origin.server"),
            import("@/modules/modifiers/modifier.service.server"),
          ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { entity?: string } & Record<string, unknown>;
          const data =
            body.entity === "option"
              ? await createModifierOption(request, body)
              : await createModifierGroup(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [
          { enforceSameOrigin },
          { updateModifierGroup, archiveModifierGroup, updateModifierOption, deleteModifierOption },
        ] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/modifiers/modifier.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "archive_group") {
            return Response.json({ ok: true, data: await archiveModifierGroup(request, body) });
          }
          if (body.action === "update_option") {
            return Response.json({ ok: true, data: await updateModifierOption(request, body) });
          }
          if (body.action === "delete_option") {
            return Response.json({ ok: true, data: await deleteModifierOption(request, body) });
          }
          return Response.json({ ok: true, data: await updateModifierGroup(request, body) });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
