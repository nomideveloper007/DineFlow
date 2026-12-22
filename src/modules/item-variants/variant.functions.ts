import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  archiveItemVariantSchema,
  createItemVariantSchema,
  updateItemVariantSchema,
  type ArchiveItemVariantInput,
  type CreateItemVariantInput,
  type UpdateItemVariantInput,
} from "./variant.schema";

export const createItemVariantFn = createServerFn({ method: "POST" })
  .validator((input: CreateItemVariantInput) => createItemVariantSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createItemVariant } = await import("./variant.service.server");
    try {
      return { ok: true as const, data: await createItemVariant(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateItemVariantFn = createServerFn({ method: "POST" })
  .validator((input: UpdateItemVariantInput) => updateItemVariantSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateItemVariant } = await import("./variant.service.server");
    try {
      return { ok: true as const, data: await updateItemVariant(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const archiveItemVariantFn = createServerFn({ method: "POST" })
  .validator((input: ArchiveItemVariantInput) => archiveItemVariantSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { archiveItemVariant } = await import("./variant.service.server");
    try {
      return { ok: true as const, data: await archiveItemVariant(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
