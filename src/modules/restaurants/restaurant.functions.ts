import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";
import {
  createRestaurantSchema,
  restaurantFilterSchema,
  updateRestaurantStatusSchema,
  type CreateRestaurantInput,
  type RestaurantFilterInput,
  type UpdateRestaurantStatusInput,
} from "./restaurant.schema";
import {
  updateRestaurantSettingsSchema,
  type UpdateRestaurantSettingsInput,
} from "./restaurant-settings.server";

const restaurantIdInputSchema = z.object({
  restaurantId: z.string().uuid(),
});

export const createRestaurantFn = createServerFn({ method: "POST" })
  .validator((input: CreateRestaurantInput) => createRestaurantSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createRestaurant } = await import("./restaurant.service.server");
    try {
      const result = await createRestaurant(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getRestaurantsFn = createServerFn({ method: "GET" })
  .validator((input: RestaurantFilterInput) => restaurantFilterSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getRestaurants } = await import("./restaurant.service.server");
    try {
      const result = await getRestaurants(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getRestaurantByIdFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restaurantIdInputSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getRestaurantById } = await import("./restaurant.service.server");
    try {
      const result = await getRestaurantById(request, data.restaurantId);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateRestaurantStatusFn = createServerFn({ method: "POST" })
  .validator((input: UpdateRestaurantStatusInput) => updateRestaurantStatusSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateRestaurantStatus } = await import("./restaurant.service.server");
    try {
      const result = await updateRestaurantStatus(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getOwnerRestaurantSettingsFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) => restaurantIdInputSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getOwnerRestaurantSettings } = await import("./restaurant-settings.server");
    try {
      return { ok: true as const, data: await getOwnerRestaurantSettings(request, data.restaurantId) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateOwnerRestaurantSettingsFn = createServerFn({ method: "POST" })
  .validator((input: UpdateRestaurantSettingsInput) => updateRestaurantSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateOwnerRestaurantSettings } = await import("./restaurant-settings.server");
    try {
      return { ok: true as const, data: await updateOwnerRestaurantSettings(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
