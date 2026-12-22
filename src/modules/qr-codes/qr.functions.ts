import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  generateQrSchema,
  revokeQrSchema,
  type GenerateQrInput,
  type RevokeQrInput,
} from "./qr.schema";

export const generateOrRegenerateTableQrFn = createServerFn({ method: "POST" })
  .validator((input: GenerateQrInput) => generateQrSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { generateOrRegenerateTableQr } = await import("./qr.service.server");
    try {
      const result = await generateOrRegenerateTableQr(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const revokeTableQrFn = createServerFn({ method: "POST" })
  .validator((input: RevokeQrInput) => revokeQrSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { revokeTableQr } = await import("./qr.service.server");
    try {
      const result = await revokeTableQr(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
