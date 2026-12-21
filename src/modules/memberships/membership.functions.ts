import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";

const optionalRestaurantSchema = z.object({
  restaurantId: z.string().uuid().optional(),
});

const restaurantIdSchema = z.object({
  restaurantId: z.string().uuid(),
});

export const getOwnerWorkspaceFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId?: string | undefined }) =>
    optionalRestaurantSchema.parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getOwnerWorkspace } = await import("./membership.service.server");
    try {
      const result = await getOwnerWorkspace(request, data.restaurantId);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listRestaurantMembersFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restaurantIdSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listRestaurantMembers } = await import("./membership.service.server");
    try {
      const result = await listRestaurantMembers(request, data.restaurantId);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
