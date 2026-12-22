import { z } from "zod";

export const scanQrRequestSchema = z.object({
  token: z
    .string()
    .trim()
    .min(24, "Invalid QR code.")
    .max(256, "Invalid QR code.")
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid QR code format."),
  clientFingerprint: z.string().trim().max(256).optional(),
});

export type ScanQrRequestInput = z.infer<typeof scanQrRequestSchema>;
