import { z } from "zod";

export const verifyLocationSchema = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("coordinates"),
    latitude: z.coerce
      .number()
      .min(-90, "Latitude must be between -90 and 90.")
      .max(90, "Latitude must be between -90 and 90."),
    longitude: z.coerce
      .number()
      .min(-180, "Longitude must be between -180 and 180.")
      .max(180, "Longitude must be between -180 and 180."),
    accuracyM: z.coerce
      .number()
      .min(0, "GPS accuracy cannot be negative.")
      .max(100_000, "GPS accuracy value is out of range."),
  }),
  z.object({
    outcome: z.enum(["permission_denied", "position_unavailable", "timeout"]),
    errorMessage: z.string().trim().max(300).optional(),
  }),
]);

export type VerifyLocationInput = z.infer<typeof verifyLocationSchema>;
