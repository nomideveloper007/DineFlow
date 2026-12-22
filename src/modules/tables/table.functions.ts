import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";
import {
  createTableSchema,
  listTablesSchema,
  toggleTableStatusSchema,
  updateTableSchema,
  type CreateTableInput,
  type ListTablesInput,
  type ToggleTableStatusInput,
  type UpdateTableInput,
} from "./table.schema";

const overviewSchema = z.object({
  restaurantId: z.string().uuid(),
});

export const getBranchTablesFn = createServerFn({ method: "GET" })
  .validator((input: ListTablesInput) => listTablesSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getBranchTables } = await import("./table.service.server");
    try {
      const result = await getBranchTables(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getRestaurantTableOverviewFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => overviewSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getRestaurantTableOverview } = await import("./table.service.server");
    try {
      const result = await getRestaurantTableOverview(request, data.restaurantId);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createTableFn = createServerFn({ method: "POST" })
  .validator((input: CreateTableInput) => createTableSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createTable } = await import("./table.service.server");
    try {
      const result = await createTable(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateTableFn = createServerFn({ method: "POST" })
  .validator((input: UpdateTableInput) => updateTableSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateTable } = await import("./table.service.server");
    try {
      const result = await updateTable(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const setTableStatusFn = createServerFn({ method: "POST" })
  .validator((input: ToggleTableStatusInput) => toggleTableStatusSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { setTableStatus } = await import("./table.service.server");
    try {
      const result = await setTableStatus(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
