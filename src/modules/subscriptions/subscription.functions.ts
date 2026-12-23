import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { toPublicError } from "@/lib/errors/app-error";
import {
  assignSubscriptionSchema,
  createSubscriptionPlanSchema,
  reviewSubscriptionPaymentSchema,
  submitSubscriptionPaymentSchema,
  transitionSubscriptionStatusSchema,
  updateSubscriptionPlanSchema,
  type AssignSubscriptionInput,
  type CreateSubscriptionPlanInput,
  type ReviewSubscriptionPaymentInput,
  type SubmitSubscriptionPaymentInput,
  type TransitionSubscriptionStatusInput,
  type UpdateSubscriptionPlanInput,
} from "./subscription.schema";

export const listSubscriptionPlansFn = createServerFn({ method: "GET" })
  .validator((input: { includeInactive?: boolean } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listSubscriptionPlans } = await import("./subscription.service.server");
    try {
      return {
        ok: true as const,
        data: await listSubscriptionPlans(request, data.includeInactive ?? true),
      };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createSubscriptionPlanFn = createServerFn({ method: "POST" })
  .validator((input: CreateSubscriptionPlanInput) => createSubscriptionPlanSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createSubscriptionPlan } = await import("./subscription.service.server");
    try {
      return { ok: true as const, data: await createSubscriptionPlan(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateSubscriptionPlanFn = createServerFn({ method: "POST" })
  .validator((input: UpdateSubscriptionPlanInput) => updateSubscriptionPlanSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateSubscriptionPlan } = await import("./subscription.service.server");
    try {
      return { ok: true as const, data: await updateSubscriptionPlan(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listAllSubscriptionsFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { listAllSubscriptions } = await import("./subscription.service.server");
  try {
    return { ok: true as const, data: await listAllSubscriptions(request) };
  } catch (err) {
    return { ok: false as const, error: toPublicError(err) };
  }
});

export const assignRestaurantSubscriptionFn = createServerFn({ method: "POST" })
  .validator((input: AssignSubscriptionInput) => assignSubscriptionSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { assignRestaurantSubscription } = await import("./subscription.service.server");
    try {
      return { ok: true as const, data: await assignRestaurantSubscription(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const transitionSubscriptionStatusFn = createServerFn({ method: "POST" })
  .validator((input: TransitionSubscriptionStatusInput) =>
    transitionSubscriptionStatusSchema.parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const { transitionRestaurantSubscriptionStatus } = await import(
      "./subscription.service.server"
    );
    try {
      return {
        ok: true as const,
        data: await transitionRestaurantSubscriptionStatus(request, data),
      };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listSubscriptionPaymentsAdminFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId?: string } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listSubscriptionPaymentsAdmin } = await import("./subscription.service.server");
    try {
      return {
        ok: true as const,
        data: await listSubscriptionPaymentsAdmin(request, data.restaurantId),
      };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const reviewSubscriptionPaymentFn = createServerFn({ method: "POST" })
  .validator((input: ReviewSubscriptionPaymentInput) =>
    reviewSubscriptionPaymentSchema.parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const { reviewSubscriptionPayment } = await import("./subscription.service.server");
    try {
      return { ok: true as const, data: await reviewSubscriptionPayment(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getOwnerSubscriptionOverviewFn = createServerFn({ method: "GET" })
  .validator((input: { restaurantId: string }) =>
    z.object({ restaurantId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getOwnerSubscriptionOverview } = await import("./subscription.service.server");
    try {
      return {
        ok: true as const,
        data: await getOwnerSubscriptionOverview(request, data.restaurantId),
      };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const submitManualSubscriptionPaymentFn = createServerFn({ method: "POST" })
  .validator((input: SubmitSubscriptionPaymentInput) =>
    submitSubscriptionPaymentSchema.parse(input),
  )
  .handler(async ({ data }) => {
    const request = getRequest();
    const { submitManualSubscriptionPayment } = await import("./subscription.service.server");
    try {
      return { ok: true as const, data: await submitManualSubscriptionPayment(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
