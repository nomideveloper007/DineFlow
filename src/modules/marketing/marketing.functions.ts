import { createServerFn } from "@tanstack/react-start";
import { toPublicError, type PublicErrorPayload } from "@/lib/errors/app-error";
import type { DemoRequestReceipt, PublicPricingPlan } from "./marketing.schema";

export type MarketingActionResult<T> =
  | { ok: true; data: T; error?: never }
  | { ok: false; error: PublicErrorPayload; data?: never };

export const getPublicPricingPlansFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicPricingPlan[]> => {
    const { getPublicPricingPlans } = await import("./marketing.service.server");
    return getPublicPricingPlans();
  },
);

export const submitDemoRequestFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => data)
  .handler(async ({ data }): Promise<MarketingActionResult<DemoRequestReceipt>> => {
    try {
      const { submitDemoRequest } = await import("./marketing.service.server");
      const receipt = await submitDemoRequest(data);
      return { ok: true, data: receipt };
    } catch (error) {
      return { ok: false, error: toPublicError(error) };
    }
  });
