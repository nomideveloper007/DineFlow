import { z } from "zod";

export const staffRoleSchema = z.enum([
  "waiter",
  "floor_staff",
  "kitchen_staff",
  "kitchen_manager",
  "cashier",
  "restaurant_manager",
]);

export const staffStatusSchema = z.enum(["active", "inactive"]);

export const createStaffMemberSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  fullName: z.string().trim().min(2, "Full name is required.").max(160),
  email: z.string().trim().toLowerCase().email("Valid email address is required."),
  staffRole: staffRoleSchema,
  branchIds: z
    .array(z.string().uuid("Invalid branch ID."))
    .min(1, "Assign at least one branch."),
  status: staffStatusSchema.default("active"),
  temporaryPassword: z
    .string()
    .min(8, "Temporary password must be at least 8 characters.")
    .max(128)
    .optional(),
});

export const updateStaffMemberSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  staffId: z.string().uuid("Invalid staff ID."),
  fullName: z.string().trim().min(2).max(160).optional(),
  staffRole: staffRoleSchema.optional(),
  status: staffStatusSchema.optional(),
  branchIds: z.array(z.string().uuid()).min(1).optional(),
});

export const removeStaffMemberSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  staffId: z.string().uuid("Invalid staff ID."),
});

export const assignTablesSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z.string().uuid("Invalid branch ID."),
  staffId: z.string().uuid("Invalid staff ID."),
  tableIds: z.array(z.string().uuid("Invalid table ID.")).min(1, "Select at least one table."),
});

export const unassignTableSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  tableId: z.string().uuid("Invalid table ID."),
});

export const createStaffInvitationSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z.string().uuid("Invalid branch ID."),
  email: z.string().trim().toLowerCase().email("Valid email address is required."),
  staffRole: staffRoleSchema,
});

export const revokeStaffInvitationSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  invitationId: z.string().uuid("Invalid invitation ID."),
});

export const acceptStaffInvitationSchema = z.object({
  token: z.string().trim().min(24).max(256),
  fullName: z.string().trim().min(2, "Full name is required.").max(160).optional(),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128).optional(),
});

export const waiterMarkOrderServedSchema = z.object({
  orderId: z.string().uuid("Invalid order ID."),
});

export type CreateStaffMemberInput = z.input<typeof createStaffMemberSchema>;
export type UpdateStaffMemberInput = z.input<typeof updateStaffMemberSchema>;
export type RemoveStaffMemberInput = z.input<typeof removeStaffMemberSchema>;
export type AssignTablesInput = z.input<typeof assignTablesSchema>;
export type UnassignTableInput = z.input<typeof unassignTableSchema>;
export type CreateStaffInvitationInput = z.input<typeof createStaffInvitationSchema>;
export type RevokeStaffInvitationInput = z.input<typeof revokeStaffInvitationSchema>;
export type AcceptStaffInvitationInput = z.input<typeof acceptStaffInvitationSchema>;
export type WaiterMarkOrderServedInput = z.input<typeof waiterMarkOrderServedSchema>;
