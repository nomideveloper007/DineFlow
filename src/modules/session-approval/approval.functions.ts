import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  listStaffSessionsSchema,
  staffSessionDecisionSchema,
  type ListStaffSessionsInput,
  type StaffSessionDecisionInput,
} from "./approval.schema";

export const listSessionsForStaffReviewFn = createServerFn({ method: "GET" })
  .validator((input: ListStaffSessionsInput) => listStaffSessionsSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listSessionsForStaffReview } = await import("./approval.service.server");
    try {
      const result = await listSessionsForStaffReview(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const decideSuspiciousSessionFn = createServerFn({ method: "POST" })
  .validator((input: StaffSessionDecisionInput) => staffSessionDecisionSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { decideSuspiciousSession } = await import("./approval.service.server");
    try {
      const result = await decideSuspiciousSession(request, data);
      return { ok: true as const, data: result };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
