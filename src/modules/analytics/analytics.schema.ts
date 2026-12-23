import { z } from "zod";

export const analyticsPresetSchema = z.enum([
  "today",
  "yesterday",
  "last_7_days",
  "last_30_days",
  "this_month",
  "previous_month",
  "custom",
]);

export const analyticsGranularitySchema = z.enum(["day", "week", "month"]);

export const analyticsCsvReportTypeSchema = z.enum([
  "summary",
  "items",
  "cancellations_refunds",
  "staff_cash",
]);

export const getAnalyticsSchema = z
  .object({
    restaurantId: z.string().uuid("Invalid restaurant ID."),
    branchId: z
      .string()
      .uuid("Invalid branch ID.")
      .optional()
      .nullable()
      .transform((v) => v || null),
    preset: analyticsPresetSchema.default("last_7_days"),
    granularity: analyticsGranularitySchema.default("day"),
    customStartDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD.")
      .optional()
      .nullable()
      .transform((v) => v || null),
    customEndDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD.")
      .optional()
      .nullable()
      .transform((v) => v || null),
  })
  .superRefine((val, ctx) => {
    if (val.preset === "custom") {
      if (!val.customStartDate || !val.customEndDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Custom date range requires both start and end dates.",
        });
        return;
      }
      if (val.customStartDate > val.customEndDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Start date must be on or before end date.",
        });
      }
    }
  });

export const exportAnalyticsCsvSchema = getAnalyticsSchema.and(
  z.object({
    reportType: analyticsCsvReportTypeSchema.default("summary"),
  }),
);

export type GetAnalyticsInput = z.input<typeof getAnalyticsSchema>;
export type ExportAnalyticsCsvInput = z.input<typeof exportAnalyticsCsvSchema>;
