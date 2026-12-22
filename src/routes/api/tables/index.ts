import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/tables/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getBranchTables } = await import("@/modules/tables/table.service.server");
        try {
          const url = new URL(request.url);
          const branchId = url.searchParams.get("branchId");
          const data = await getBranchTables(request, { branchId });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { createTable }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/tables/table.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await createTable(request, body);
          return Response.json({ ok: true, data }, { status: 201 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      PATCH: async ({ request }) => {
        const [{ enforceSameOrigin }, { updateTable, setTableStatus }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/tables/table.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = (await request.json()) as { action?: string } & Record<string, unknown>;
          if (body.action === "status") {
            const data = await setTableStatus(request, body);
            return Response.json({ ok: true, data }, { status: 200 });
          }
          const data = await updateTable(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
