import { createFileRoute } from "@tanstack/react-router";
import { toPublicError, ValidationError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/menu/images")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { uploadMenuImage }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-images/image.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const formData = await request.formData();
          const restaurantId = String(formData.get("restaurantId") ?? "");
          const scopeRaw = String(formData.get("scope") ?? "items");
          const scope =
            scopeRaw === "categories" ? "categories" : scopeRaw === "logos" ? "logos" : "items";
          const replaceImageUrl = formData.get("replaceImageUrl");
          const file = formData.get("file");

          if (!(file instanceof File)) {
            throw new ValidationError("Please select an image file to upload.");
          }

          const arrayBuffer = await file.arrayBuffer();
          const data = await uploadMenuImage(request, {
            restaurantId,
            scope,
            bytes: new Uint8Array(arrayBuffer),
            declaredMimeType: file.type,
            replaceImageUrl: typeof replaceImageUrl === "string" ? replaceImageUrl : null,
          });

          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      DELETE: async ({ request }) => {
        const [{ enforceSameOrigin }, { deleteMenuImage }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/menu-images/image.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as {
            restaurantId?: string;
            imageUrlOrPath?: string;
          };
          const data = await deleteMenuImage(request, {
            restaurantId: body.restaurantId ?? "",
            imageUrlOrPath: body.imageUrlOrPath ?? "",
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
