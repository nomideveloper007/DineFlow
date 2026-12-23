import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  getKitchenOrderDetailSchema,
  listKitchenOrdersSchema,
  transitionOrderStatusSchema,
  type GetKitchenOrderDetailInput,
  type ListKitchenOrdersInput,
  type TransitionOrderStatusInput,
} from "./kitchen.schema";

export const listKitchenOrdersFn = createServerFn({ method: "GET" })
  .validator((input: ListKitchenOrdersInput) => listKitchenOrdersSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listKitchenOrders } = await import("./kitchen.service.server");
    try {
      return { ok: true as const, data: await listKitchenOrders(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getKitchenOrderDetailFn = createServerFn({ method: "GET" })
  .validator((input: GetKitchenOrderDetailInput) => getKitchenOrderDetailSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getKitchenOrderDetail } = await import("./kitchen.service.server");
    try {
      return { ok: true as const, data: await getKitchenOrderDetail(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const transitionOrderStatusFn = createServerFn({ method: "POST" })
  .validator((input: TransitionOrderStatusInput) => transitionOrderStatusSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { transitionKitchenOrderStatus } = await import("./kitchen.service.server");
    try {
      return { ok: true as const, data: await transitionKitchenOrderStatus(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
