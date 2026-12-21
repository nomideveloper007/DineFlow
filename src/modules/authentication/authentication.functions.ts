import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import { updateProfileSchema, type UpdateProfileInput } from "./authentication.schema";

export const getViewerContextFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { getSessionAccessSummary } = await import("./authentication.service.server");
  return getSessionAccessSummary(request);
});

export const claimSuperAdminBootstrapFn = createServerFn({ method: "POST" }).handler(async () => {
  const request = getRequest();
  const { claimInitialSuperAdmin } = await import("./authentication.service.server");
  try {
    const result = await claimInitialSuperAdmin(request);
    return { ok: true as const, data: result };
  } catch (err) {
    return { ok: false as const, error: toPublicError(err) };
  }
});

export const updateProfileFn = createServerFn({ method: "POST" })
  .validator((input: UpdateProfileInput) => updateProfileSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateCurrentUserProfile } = await import("./authentication.service.server");
    try {
      const result = await updateCurrentUserProfile(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
