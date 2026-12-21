import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";
import {
  createBranchSchema,
  deactivateBranchSchema,
  updateBranchSchema,
  type CreateBranchInput,
  type DeactivateBranchInput,
  type UpdateBranchInput,
} from "./branch.schema";

const restaurantIdInputSchema = z.object({
  restaurantId: z.string().uuid(),
});

export const getBranchesFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restaurantIdInputSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getBranches } = await import("./branch.service.server");
    try {
      const result = await getBranches(request, data.restaurantId);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createBranchFn = createServerFn({ method: "POST" })
  .validator((input: CreateBranchInput) => createBranchSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createBranch } = await import("./branch.service.server");
    try {
      const result = await createBranch(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateBranchFn = createServerFn({ method: "POST" })
  .validator((input: UpdateBranchInput) => updateBranchSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateBranch } = await import("./branch.service.server");
    try {
      const result = await updateBranch(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const deactivateBranchFn = createServerFn({ method: "POST" })
  .validator((input: DeactivateBranchInput) => deactivateBranchSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { deactivateBranch } = await import("./branch.service.server");
    try {
      const result = await deactivateBranch(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
