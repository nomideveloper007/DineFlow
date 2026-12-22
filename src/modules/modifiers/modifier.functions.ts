import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  archiveModifierGroupSchema,
  createModifierGroupSchema,
  createModifierOptionSchema,
  deleteModifierOptionSchema,
  listModifierGroupsSchema,
  updateModifierGroupSchema,
  updateModifierOptionSchema,
  type ArchiveModifierGroupInput,
  type CreateModifierGroupInput,
  type CreateModifierOptionInput,
  type DeleteModifierOptionInput,
  type ListModifierGroupsInput,
  type UpdateModifierGroupInput,
  type UpdateModifierOptionInput,
} from "./modifier.schema";

export const listModifierGroupsFn = createServerFn({ method: "GET" })
  .validator((input: ListModifierGroupsInput) => listModifierGroupsSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listModifierGroups } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await listModifierGroups(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createModifierGroupFn = createServerFn({ method: "POST" })
  .validator((input: CreateModifierGroupInput) => createModifierGroupSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createModifierGroup } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await createModifierGroup(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateModifierGroupFn = createServerFn({ method: "POST" })
  .validator((input: UpdateModifierGroupInput) => updateModifierGroupSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateModifierGroup } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await updateModifierGroup(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const archiveModifierGroupFn = createServerFn({ method: "POST" })
  .validator((input: ArchiveModifierGroupInput) => archiveModifierGroupSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { archiveModifierGroup } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await archiveModifierGroup(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createModifierOptionFn = createServerFn({ method: "POST" })
  .validator((input: CreateModifierOptionInput) => createModifierOptionSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createModifierOption } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await createModifierOption(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateModifierOptionFn = createServerFn({ method: "POST" })
  .validator((input: UpdateModifierOptionInput) => updateModifierOptionSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateModifierOption } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await updateModifierOption(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const deleteModifierOptionFn = createServerFn({ method: "POST" })
  .validator((input: DeleteModifierOptionInput) => deleteModifierOptionSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { deleteModifierOption } = await import("./modifier.service.server");
    try {
      return { ok: true as const, data: await deleteModifierOption(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
