import { z } from "zod";
import { centsToNumericPrice, parsePriceToCents } from "@/lib/validation/price";

const subscriptionPlanPriceSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    const str = typeof val === "number" ? String(val) : val.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Price must be a non-negative amount with up to 2 decimal places.",
      });
      return z.NEVER;
    }
    const cents = parsePriceToCents(str);
    if (cents < 0 || cents > 1_000_000_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Plan price must be between 0.00 and 10,000,000.00 PKR.",
      });
      return z.NEVER;
    }
    return centsToNumericPrice(cents);
  });

export const subscriptionBillingCycleSchema = z.enum(["monthly", "yearly"]);

export const subscriptionStatusSchema = z.enum([
  "trialing",
  "active",
  "past_due",
  "suspended",
  "cancelled",
  "expired",
]);

export const subscriptionPaymentMethodSchema = z.enum([
  "bank_transfer",
  "cash_deposit",
  "manual_invoice",
]);

export const createSubscriptionPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Code must be lowercase alphanumeric with hyphens."),
  name: z.string().trim().min(2, "Plan name is required.").max(100),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  monthlyPricePkr: subscriptionPlanPriceSchema,
  yearlyPricePkr: subscriptionPlanPriceSchema,
  maxBranches: z.number().int().min(1).max(500),
  maxTables: z.number().int().min(1).max(5000),
  maxMenuItems: z.number().int().min(1).max(10000),
  maxStaff: z.number().int().min(1).max(2000),
  trialDays: z.number().int().min(0).max(90).default(14),
  gracePeriodDays: z.number().int().min(0).max(30).default(7),
  features: z
    .object({
      kitchen_display: z.boolean().default(true),
      cash_payments: z.boolean().default(true),
      analytics: z.boolean().default(false),
    })
    .default({ kitchen_display: true, cash_payments: true, analytics: false }),
});

export const updateSubscriptionPlanSchema = z.object({
  planId: z.string().uuid("Invalid plan ID."),
  name: z.string().trim().min(2).max(100).optional(),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  monthlyPricePkr: subscriptionPlanPriceSchema.optional(),
  yearlyPricePkr: subscriptionPlanPriceSchema.optional(),
  maxBranches: z.number().int().min(1).max(500).optional(),
  maxTables: z.number().int().min(1).max(5000).optional(),
  maxMenuItems: z.number().int().min(1).max(10000).optional(),
  maxStaff: z.number().int().min(1).max(2000).optional(),
  trialDays: z.number().int().min(0).max(90).optional(),
  gracePeriodDays: z.number().int().min(0).max(30).optional(),
  isActive: z.boolean().optional(),
  features: z
    .object({
      kitchen_display: z.boolean(),
      cash_payments: z.boolean(),
      analytics: z.boolean(),
    })
    .optional(),
});

export const assignSubscriptionSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  planId: z.string().uuid("Invalid plan ID."),
  billingCycle: subscriptionBillingCycleSchema.default("monthly"),
  startAsTrial: z.boolean().default(false),
  extendDays: z.number().int().min(1).max(730).optional(),
});

export const transitionSubscriptionStatusSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  newStatus: subscriptionStatusSchema,
  reason: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  extendDays: z.number().int().min(1).max(730).optional(),
});

export const submitSubscriptionPaymentSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  planId: z.string().uuid("Invalid plan ID."),
  billingCycle: subscriptionBillingCycleSchema,
  paymentMethod: subscriptionPaymentMethodSchema,
  submittedAmountPkr: subscriptionPlanPriceSchema.refine(
    (v) => v > 0,
    "Submitted payment amount must be greater than zero.",
  ),
  paymentReference: z
    .string()
    .trim()
    .min(2, "Payment reference / transaction ID is required.")
    .max(120),
  proofNote: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  idempotencyKey: z
    .string()
    .trim()
    .min(16)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/),
});

export const reviewSubscriptionPaymentSchema = z
  .object({
    paymentId: z.string().uuid("Invalid payment ID."),
    decision: z.enum(["approved", "rejected"]),
    verifiedAmountPkr: subscriptionPlanPriceSchema.optional(),
    rejectionReason: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((val, ctx) => {
    if (val.decision === "approved" && (!val.verifiedAmountPkr || val.verifiedAmountPkr <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Verified amount in PKR must be greater than zero when approving.",
      });
    }
    if (
      val.decision === "rejected" &&
      (!val.rejectionReason || val.rejectionReason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please provide a rejection reason (at least 3 characters).",
      });
    }
  });

export type CreateSubscriptionPlanInput = z.input<typeof createSubscriptionPlanSchema>;
export type UpdateSubscriptionPlanInput = z.input<typeof updateSubscriptionPlanSchema>;
export type AssignSubscriptionInput = z.input<typeof assignSubscriptionSchema>;
export type TransitionSubscriptionStatusInput = z.input<typeof transitionSubscriptionStatusSchema>;
export type SubmitSubscriptionPaymentInput = z.input<typeof submitSubscriptionPaymentSchema>;
export type ReviewSubscriptionPaymentInput = z.input<typeof reviewSubscriptionPaymentSchema>;
