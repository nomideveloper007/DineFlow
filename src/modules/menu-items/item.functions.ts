import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  archiveMenuItemSchema,
  createMenuItemSchema,
  listMenuItemsSchema,
  menuDashboardStatsSchema,
  updateMenuItemSchema,
  type ArchiveMenuItemInput,
  type CreateMenuItemInput,
  type ListMenuItemsInput,
  type MenuDashboardStatsInput,
  type UpdateMenuItemInput,
} from "./item.schema";

export const listMenuItemsFn = createServerFn({ method: "GET" })
  .validator((input: ListMenuItemsInput) => listMenuItemsSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listMenuItems } = await import("./item.service.server");
    try {
      return { ok: true as const, data: await listMenuItems(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getMenuDashboardStatsFn = createServerFn({ method: "GET" })
  .validator((input: MenuDashboardStatsInput) => menuDashboardStatsSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getMenuDashboardStats } = await import("./item.service.server");
    try {
      return { ok: true as const, data: await getMenuDashboardStats(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createMenuItemFn = createServerFn({ method: "POST" })
  .validator((input: CreateMenuItemInput) => createMenuItemSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createMenuItem } = await import("./item.service.server");
    try {
      return { ok: true as const, data: await createMenuItem(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateMenuItemFn = createServerFn({ method: "POST" })
  .validator((input: UpdateMenuItemInput) => updateMenuItemSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateMenuItem } = await import("./item.service.server");
    try {
      return { ok: true as const, data: await updateMenuItem(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const archiveMenuItemFn = createServerFn({ method: "POST" })
  .validator((input: ArchiveMenuItemInput) => archiveMenuItemSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { archiveMenuItem } = await import("./item.service.server");
    try {
      return { ok: true as const, data: await archiveMenuItem(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
