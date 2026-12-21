import { z } from "zod";
import { isValidIanaTimezone } from "@/config/timezones";

export const RESTAURANT_SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const restaurantStatusSchema = z.enum(["pending", "active", "suspended", "inactive"]);

export const createRestaurantSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Restaurant name must be at least 2 characters.")
    .max(160, "Restaurant name must be at most 160 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must be at least 2 characters.")
    .max(80, "Slug must be at most 80 characters.")
    .regex(
      RESTAURANT_SLUG_REGEX,
      "Slug must contain only lowercase letters, numbers, and single hyphens (e.g. spice-garden).",
    ),
  email: z.string().trim().toLowerCase().email("Enter a valid contact email."),
  phone: z.string().trim().max(40, "Phone number must be at most 40 characters."),
  address: z.string().trim().max(300, "Address must be at most 300 characters."),
  branchName: z
    .string()
    .trim()
    .min(2, "Initial branch name must be at least 2 characters.")
    .max(160, "Initial branch name must be at most 160 characters."),
  branchAddress: z.string().trim().max(300, "Branch address must be at most 300 characters."),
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
    .refine(isValidIanaTimezone, "Select a valid IANA timezone (e.g. Asia/Karachi, UTC)."),
  geofenceRadiusM: z
    .number({ message: "Geofence radius must be a valid integer." })
    .int("Geofence radius must be a whole number in meters.")
    .min(1, "Geofence radius must be at least 1 meter.")
    .max(5000, "Geofence radius cannot exceed 5,000 meters."),
  ownerEmail: z.string().trim().toLowerCase().email("Enter a valid owner email address."),
});

export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export const restaurantFilterSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", "pending", "active", "suspended", "inactive"]).optional(),
});

export type RestaurantFilterInput = z.infer<typeof restaurantFilterSchema>;

export const updateRestaurantStatusSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  status: restaurantStatusSchema,
});

export type UpdateRestaurantStatusInput = z.infer<typeof updateRestaurantStatusSchema>;

export function slugifyRestaurantName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
