import { z } from "zod";

export const listStaffSessionsSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z.string().uuid("Invalid branch ID.").optional(),
  statusFilter: z
    .enum(["pending_staff_approval", "active", "rejected", "revoked", "expired", "all"])
    .default("pending_staff_approval"),
});

export const staffSessionDecisionSchema = z.object({
  sessionId: z.string().uuid("Invalid session ID."),
  decision: z.enum(["approve", "reject", "revoke"]),
  note: z.string().trim().max(500, "Note must be 500 characters or fewer.").optional(),
});

export type ListStaffSessionsInput = z.infer<typeof listStaffSessionsSchema>;
export type StaffSessionDecisionInput = z.infer<typeof staffSessionDecisionSchema>;
