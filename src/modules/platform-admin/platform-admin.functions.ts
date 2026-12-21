import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";

export const getPlatformDashboardStatsFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { getPlatformDashboardStats } = await import("./platform-admin.service.server");
  try {
    const data = await getPlatformDashboardStats(request);
    return { ok: true as const, data };
  } catch (err) {
    return { ok: false as const, error: toPublicError(err) };
  }
});

export const getPlatformUsersOverviewFn = createServerFn({ method: "GET" }).handler(async () => {
  const request = getRequest();
  const { getPlatformUsersOverview } = await import("./platform-admin.service.server");
  try {
    const data = await getPlatformUsersOverview(request);
    return { ok: true as const, data };
  } catch (err) {
    return { ok: false as const, error: toPublicError(err) };
  }
});
