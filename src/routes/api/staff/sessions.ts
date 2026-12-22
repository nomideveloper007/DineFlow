import { createFileRoute } from "@tanstack/react-router";
import { toPublicError } from "@/lib/errors/app-error";

export const Route = createFileRoute("/api/staff/sessions")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { listSessionsForStaffReview } =
          await import("@/modules/session-approval/approval.service.server");
        try {
          const url = new URL(request.url);
          const restaurantId = url.searchParams.get("restaurantId");
          const branchId = url.searchParams.get("branchId") ?? undefined;
          const statusFilter = url.searchParams.get("statusFilter") ?? "pending_staff_approval";
          const data = await listSessionsForStaffReview(request, {
            restaurantId,
            ...(branchId ? { branchId } : {}),
            statusFilter,
          });
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
      POST: async ({ request }) => {
        const [{ enforceSameOrigin }, { decideSuspiciousSession }] = await Promise.all([
          import("@/lib/security/origin.server"),
          import("@/modules/session-approval/approval.service.server"),
        ]);
        try {
          enforceSameOrigin(request);
          const body = await request.json();
          const data = await decideSuspiciousSession(request, body);
          return Response.json({ ok: true, data }, { status: 200 });
        } catch (err) {
          const pub = toPublicError(err);
          return Response.json({ ok: false, error: pub }, { status: pub.statusCode });
        }
      },
    },
  },
});
