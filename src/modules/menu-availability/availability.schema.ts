import { z } from "zod";

export const listBranchAvailabilitySchema = z.object({
  branchId: z.string().uuid("Invalid branch ID."),
});

export const setBranchAvailabilitySchema = z.object({
  branchId: z.string().uuid("Invalid branch ID."),
  menuItemId: z.string().uuid("Invalid menu item ID."),
  isAvailable: z.boolean(),
  unavailableReason: z.string().trim().max(300).optional(),
});

export type ListBranchAvailabilityInput = z.infer<typeof listBranchAvailabilitySchema>;
export type SetBranchAvailabilityInput = z.infer<typeof setBranchAvailabilitySchema>;
