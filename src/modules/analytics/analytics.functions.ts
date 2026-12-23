import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  exportAnalyticsCsvSchema,
  getAnalyticsSchema,
  type ExportAnalyticsCsvInput,
  type GetAnalyticsInput,
} from "./analytics.schema";

export const getRestaurantAnalyticsFn = createServerFn({ method: "GET" })
  .validator((input: GetAnalyticsInput) => getAnalyticsSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getRestaurantAnalytics } = await import("./analytics.service.server");
    try {
      return { ok: true as const, data: await getRestaurantAnalytics(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const exportAnalyticsCsvFn = createServerFn({ method: "GET" })
  .validator((input: ExportAnalyticsCsvInput) => exportAnalyticsCsvSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { exportRestaurantAnalyticsCsv } = await import("./analytics.service.server");
    try {
      return { ok: true as const, data: await exportRestaurantAnalyticsCsv(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
