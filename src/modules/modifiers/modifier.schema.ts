import { z } from "zod";
import { nonNegativePriceSchema } from "@/lib/validation/price";

export const modifierSelectionTypeSchema = z.enum(["single", "multiple"]);

const modifierGroupBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Modifier group name is required.")
    .max(120, "Modifier group name must be 120 characters or fewer."),
  selectionType: modifierSelectionTypeSchema.default("single"),
  minSelections: z.coerce.number().int().min(0).max(50).default(0),
  maxSelections: z.coerce.number().int().min(1).max(50).default(1),
  isRequired: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(true),
});

function validateSelectionRules(
  val: {
    selectionType: "single" | "multiple";
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
  },
  ctx: z.RefinementCtx,
) {
  if (val.maxSelections < val.minSelections) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["maxSelections"],
      message: "Maximum selections cannot be less than minimum selections.",
    });
  }
  if (val.selectionType === "single" && val.maxSelections !== 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["maxSelections"],
      message: "Single-selection modifier groups must have max selections equal to 1.",
    });
  }
  if (val.isRequired && val.minSelections < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["minSelections"],
      message: "Required modifier groups must require at least 1 selection.",
    });
  }
}

export const listModifierGroupsSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
});

export const createModifierGroupSchema = modifierGroupBaseSchema
  .extend({
    restaurantId: z.string().uuid("Invalid restaurant ID."),
  })
  .superRefine(validateSelectionRules);

export const updateModifierGroupSchema = modifierGroupBaseSchema
  .extend({
    groupId: z.string().uuid("Invalid modifier group ID."),
  })
  .superRefine(validateSelectionRules);

export const archiveModifierGroupSchema = z.object({
  groupId: z.string().uuid("Invalid modifier group ID."),
});

export const createModifierOptionSchema = z.object({
  modifierGroupId: z.string().uuid("Invalid modifier group ID."),
  name: z
    .string()
    .trim()
    .min(1, "Option name is required.")
    .max(120, "Option name must be 120 characters or fewer."),
  additionalPrice: nonNegativePriceSchema.default(0),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const updateModifierOptionSchema = z.object({
  optionId: z.string().uuid("Invalid modifier option ID."),
  name: z
    .string()
    .trim()
    .min(1, "Option name is required.")
    .max(120, "Option name must be 120 characters or fewer."),
  additionalPrice: nonNegativePriceSchema,
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(10_000),
});

export const deleteModifierOptionSchema = z.object({
  optionId: z.string().uuid("Invalid modifier option ID."),
});

export type ListModifierGroupsInput = z.infer<typeof listModifierGroupsSchema>;
export type CreateModifierGroupInput = z.infer<typeof createModifierGroupSchema>;
export type UpdateModifierGroupInput = z.infer<typeof updateModifierGroupSchema>;
export type ArchiveModifierGroupInput = z.infer<typeof archiveModifierGroupSchema>;
export type CreateModifierOptionInput = z.infer<typeof createModifierOptionSchema>;
export type UpdateModifierOptionInput = z.infer<typeof updateModifierOptionSchema>;
export type DeleteModifierOptionInput = z.infer<typeof deleteModifierOptionSchema>;
