import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";
import {
  acceptStaffInvitationSchema,
  assignTablesSchema,
  createStaffInvitationSchema,
  createStaffMemberSchema,
  removeStaffMemberSchema,
  revokeStaffInvitationSchema,
  unassignTableSchema,
  updateStaffMemberSchema,
  waiterMarkOrderServedSchema,
  type AcceptStaffInvitationInput,
  type AssignTablesInput,
  type CreateStaffInvitationInput,
  type CreateStaffMemberInput,
  type RemoveStaffMemberInput,
  type RevokeStaffInvitationInput,
  type UnassignTableInput,
  type UpdateStaffMemberInput,
  type WaiterMarkOrderServedInput,
} from "./staff.schema";

const restIdSchema = z.object({ restaurantId: z.string().uuid() });

export const listRestaurantStaffFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restIdSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listRestaurantStaff } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await listRestaurantStaff(request, data.restaurantId) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createStaffMemberFn = createServerFn({ method: "POST" })
  .validator((input: CreateStaffMemberInput) => createStaffMemberSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createStaffMember } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await createStaffMember(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateStaffMemberFn = createServerFn({ method: "POST" })
  .validator((input: UpdateStaffMemberInput) => updateStaffMemberSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateStaffMember } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await updateStaffMember(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const removeStaffMemberFn = createServerFn({ method: "POST" })
  .validator((input: RemoveStaffMemberInput) => removeStaffMemberSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { removeStaffMember } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await removeStaffMember(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getTableAssignmentsOverviewFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string; branchId?: string | null }) =>
    z
      .object({
        restaurantId: z.string().uuid(),
        branchId: z.string().uuid().optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getTableAssignmentsOverview } = await import("./staff.service.server");
    try {
      return {
        ok: true as const,
        data: await getTableAssignmentsOverview(request, data.restaurantId, data.branchId),
      };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const assignTablesToStaffFn = createServerFn({ method: "POST" })
  .validator((input: AssignTablesInput) => assignTablesSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { assignTablesToStaff } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await assignTablesToStaff(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const unassignTableFromStaffFn = createServerFn({ method: "POST" })
  .validator((input: UnassignTableInput) => unassignTableSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { unassignTableFromStaff } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await unassignTableFromStaff(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createStaffInvitationLinkFn = createServerFn({ method: "POST" })
  .validator((input: CreateStaffInvitationInput) => createStaffInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createStaffInvitationLink } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await createStaffInvitationLink(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listStaffInvitationsFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restIdSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listStaffInvitations } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await listStaffInvitations(request, data.restaurantId) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const revokeStaffInvitationFn = createServerFn({ method: "POST" })
  .validator((input: RevokeStaffInvitationInput) => revokeStaffInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { revokeStaffInvitation } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await revokeStaffInvitation(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const validateStaffInvitationTokenFn = createServerFn({ method: "GET" })
  .validator((input: { token: string }) => z.object({ token: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const { validateStaffInvitationToken } = await import("./staff.service.server");
    return validateStaffInvitationToken(data.token);
  });

export const acceptStaffInvitationFn = createServerFn({ method: "POST" })
  .validator((input: AcceptStaffInvitationInput) => acceptStaffInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { acceptStaffInvitation } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await acceptStaffInvitation(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listStaffActivityLogsFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restIdSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listStaffActivityLogs } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await listStaffActivityLogs(request, data.restaurantId) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getWaiterDashboardFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { getWaiterDashboard } = await import("./staff.service.server");
  try {
    return { ok: true as const, data: await getWaiterDashboard(request) };
  } catch (err) {
    return { ok: false as const, error: toPublicError(err) };
  }
});

export const markWaiterOrderServedFn = createServerFn({ method: "POST" })
  .validator((input: WaiterMarkOrderServedInput) => waiterMarkOrderServedSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { markWaiterOrderServed } = await import("./staff.service.server");
    try {
      return { ok: true as const, data: await markWaiterOrderServed(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const resolveKitchenPortalContextFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { resolveKitchenPortalContext } = await import("./staff.service.server");
  try {
    return { ok: true as const, data: await resolveKitchenPortalContext(request) };
  } catch (err) {
    return { ok: false as const, error: toPublicError(err) };
  }
});
