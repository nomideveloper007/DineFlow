import { z } from "zod";

export const invitationRoleSchema = z.enum(["owner", "manager"]);

export const createInvitationSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  role: invitationRoleSchema,
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

export const validateInvitationSchema = z.object({
  token: z.string().trim().min(32, "Invitation token is invalid."),
});

export type ValidateInvitationInput = z.infer<typeof validateInvitationSchema>;

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(32, "Invitation token is invalid."),
});

export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const revokeInvitationSchema = z.object({
  invitationId: z.string().uuid("Invalid invitation ID."),
});

export type RevokeInvitationInput = z.infer<typeof revokeInvitationSchema>;

export const activateInvitedAccountSchema = z
  .object({
    token: z.string().trim().min(32, "Invitation token is invalid."),
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(200, "Full name must be at most 200 characters."),
    phone: z.string().trim().max(40, "Phone number must be at most 40 characters."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be at most 128 characters."),
    confirmPassword: z.string().min(8, "Confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type ActivateInvitedAccountInput = z.infer<typeof activateInvitedAccountSchema>;
