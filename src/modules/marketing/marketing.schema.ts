import { z } from "zod";

export const demoRequestSchema = z.object({
  restaurantName: z
    .string()
    .trim()
    .min(2, "Restaurant name must be at least 2 characters.")
    .max(160, "Restaurant name is too long."),
  ownerName: z
    .string()
    .trim()
    .min(2, "Owner name must be at least 2 characters.")
    .max(120, "Owner name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(180, "Email address is too long."),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone or WhatsApp number.")
    .max(40, "Phone number is too long."),
  city: z
    .string()
    .trim()
    .min(2, "Enter your city.")
    .max(100, "City name is too long."),
  branchCount: z.coerce
    .number()
    .int("Number of branches must be a whole number.")
    .min(1, "Must be at least 1 branch.")
    .max(500, "Maximum 500 branches."),
  message: z
    .string()
    .trim()
    .max(1500, "Message must be 1500 characters or fewer.")
    .optional()
    .or(z.literal("")),
  // Honeypot field for spam protection (must stay empty)
  website: z.string().max(0).optional().or(z.literal("")),
});

export type DemoRequestInput = z.input<typeof demoRequestSchema>;
export type ParsedDemoRequestInput = z.output<typeof demoRequestSchema>;

export interface PublicPricingPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthlyPricePkr: number;
  yearlyPricePkr: number;
  maxBranches: number;
  maxTables: number;
  maxMenuItems: number;
  maxStaff: number;
  trialDays: number;
  features: {
    kitchenDisplay: boolean;
    cashPayments: boolean;
    analytics: boolean;
  };
}

export interface DemoRequestReceipt {
  id: string;
  restaurantName: string;
  submittedAt: string;
}
