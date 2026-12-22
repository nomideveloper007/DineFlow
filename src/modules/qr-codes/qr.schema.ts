import { z } from "zod";

export const generateQrSchema = z.object({
  tableId: z.string().uuid("Invalid table ID."),
  expiresInDays: z.coerce
    .number()
    .int("Expiry must be a whole number of days.")
    .min(1, "Expiry must be at least 1 day.")
    .max(3650, "Expiry cannot exceed 10 years.")
    .optional(),
});

export const revokeQrSchema = z.object({
  qrTokenId: z.string().uuid("Invalid QR token ID."),
});

export const validateQrTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(24, "Invalid QR code.")
    .max(256, "Invalid QR code.")
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid QR code format."),
});

export type GenerateQrInput = z.infer<typeof generateQrSchema>;
export type RevokeQrInput = z.infer<typeof revokeQrSchema>;
export type ValidateQrTokenInput = z.infer<typeof validateQrTokenSchema>;
