import { z } from "zod";
import { isValidIanaTimezone } from "@/config/timezones";

export const branchStatusSchema = z.enum(["active", "inactive"]);

export const branchFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Branch name must be at least 2 characters.")
    .max(160, "Branch name must be at most 160 characters."),
  address: z.string().trim().max(300, "Address must be at most 300 characters."),
  latitude: z
    .number({ message: "Latitude must be a valid number." })
    .finite("Latitude must be finite.")
    .min(-90, "Latitude must be between -90 and 90.")
    .max(90, "Latitude must be between -90 and 90."),
  longitude: z
    .number({ message: "Longitude must be a valid number." })
    .finite("Longitude must be finite.")
    .min(-180, "Longitude must be between -180 and 180.")
    .max(180, "Longitude must be between -180 and 180."),
  timezone: z
    .string()
    .trim()
    .min(1, "Timezone is required.")
    .refine(isValidIanaTimezone, "Select a valid IANA timezone."),
  geofenceRadiusM: z
    .number({ message: "Geofence radius must be a valid integer." })
    .int("Geofence radius must be a whole number in meters.")
    .min(1, "Geofence radius must be at least 1 meter.")
    .max(5000, "Geofence radius cannot exceed 5,000 meters."),
});

export const createBranchSchema = branchFieldsSchema.extend({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;

export const updateBranchSchema = branchFieldsSchema.extend({
  branchId: z.string().uuid("Invalid branch ID."),
  status: branchStatusSchema,
});

export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

export const deactivateBranchSchema = z.object({
  branchId: z.string().uuid("Invalid branch ID."),
});

export type DeactivateBranchInput = z.infer<typeof deactivateBranchSchema>;
