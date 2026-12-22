import { z } from "zod";

export const tableStatusSchema = z.enum(["active", "inactive"]);

export const tableFieldsSchema = z.object({
  tableNumber: z
    .string()
    .trim()
    .min(1, "Table number is required.")
    .max(32, "Table number must be 32 characters or fewer.")
    .regex(/^[A-Za-z0-9-]+$/, "Table number can only contain letters, numbers, and hyphens."),
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required.")
    .max(120, "Display name must be 120 characters or fewer."),
  capacity: z.coerce
    .number()
    .int("Capacity must be a whole number.")
    .min(1, "Capacity must be at least 1 seat.")
    .max(100, "Capacity cannot exceed 100 seats."),
});

export const createTableSchema = tableFieldsSchema.extend({
  branchId: z.string().uuid("Invalid branch ID."),
});

export const updateTableSchema = tableFieldsSchema.extend({
  tableId: z.string().uuid("Invalid table ID."),
  status: tableStatusSchema,
});

export const toggleTableStatusSchema = z.object({
  tableId: z.string().uuid("Invalid table ID."),
  status: tableStatusSchema,
});

export const listTablesSchema = z.object({
  branchId: z.string().uuid("Invalid branch ID."),
});

export type CreateTableInput = z.infer<typeof createTableSchema>;
export type UpdateTableInput = z.infer<typeof updateTableSchema>;
export type ToggleTableStatusInput = z.infer<typeof toggleTableStatusSchema>;
export type ListTablesInput = z.infer<typeof listTablesSchema>;
