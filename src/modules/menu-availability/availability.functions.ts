import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  listBranchAvailabilitySchema,
  setBranchAvailabilitySchema,
  type ListBranchAvailabilityInput,
  type SetBranchAvailabilityInput,
} from "./availability.schema";

export const listBranchMenuAvailabilityFn = createServerFn({ method: "GET" })
  .validator((input: ListBranchAvailabilityInput) => listBranchAvailabilitySchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listBranchMenuAvailability } = await import("./availability.service.server");
    try {
      return { ok: true as const, data: await listBranchMenuAvailability(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const setBranchMenuItemAvailabilityFn = createServerFn({ method: "POST" })
  .validator((input: SetBranchAvailabilityInput) => setBranchAvailabilitySchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { setBranchMenuItemAvailability } = await import("./availability.service.server");
    try {
      return { ok: true as const, data: await setBranchMenuItemAvailability(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
