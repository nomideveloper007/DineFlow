import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";
import {
  acceptInvitationSchema,
  activateInvitedAccountSchema,
  createInvitationSchema,
  revokeInvitationSchema,
  validateInvitationSchema,
  type AcceptInvitationInput,
  type ActivateInvitedAccountInput,
  type CreateInvitationInput,
  type RevokeInvitationInput,
  type ValidateInvitationInput,
} from "./invitation.schema";

const restaurantIdInputSchema = z.object({
  restaurantId: z.string().uuid(),
});

export const createInvitationFn = createServerFn({ method: "POST" })
  .validator((input: CreateInvitationInput) => createInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createInvitation } = await import("./invitation.service.server");
    try {
      const result = await createInvitation(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const validateInvitationFn = createServerFn({ method: "GET" })
  .validator((input: ValidateInvitationInput) => validateInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { validateInvitation } = await import("./invitation.service.server");
    try {
      const result = await validateInvitation(data, request);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const activateInvitedAccountFn = createServerFn({ method: "POST" })
  .validator((input: ActivateInvitedAccountInput) => activateInvitedAccountSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { activateInvitedAccount } = await import("./invitation.service.server");
    try {
      const result = await activateInvitedAccount(data, request);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const acceptInvitationFn = createServerFn({ method: "POST" })
  .validator((input: AcceptInvitationInput) => acceptInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { acceptInvitation } = await import("./invitation.service.server");
    try {
      const result = await acceptInvitation(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const revokeInvitationFn = createServerFn({ method: "POST" })
  .validator((input: RevokeInvitationInput) => revokeInvitationSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { revokeInvitation } = await import("./invitation.service.server");
    try {
      const result = await revokeInvitation(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listRestaurantInvitationsFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restaurantIdInputSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listRestaurantInvitations } = await import("./invitation.service.server");
    try {
      const result = await listRestaurantInvitations(request, data.restaurantId);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
