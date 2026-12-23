import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";

export const updateRestaurantSettingsSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  name: z.string().trim().min(2, "Restaurant name must be at least 2 characters.").max(160),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  address: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  orderingEnabled: z.boolean().default(true),
  taxRatePercent: z.number().min(0).max(100).default(0),
  serviceChargePercent: z.number().min(0).max(100).default(0),
  logoUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type UpdateRestaurantSettingsInput = z.input<typeof updateRestaurantSettingsSchema>;

export interface OwnerRestaurantSettingsView {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string | null;
  address: string | null;
  orderingEnabled: boolean;
  taxRatePercent: number;
  serviceChargePercent: number;
  logoUrl: string | null;
}

export async function getOwnerRestaurantSettings(
  request: Request | null | undefined,
  restaurantId: string,
): Promise<OwnerRestaurantSettingsView> {
  const { user } = await requireCurrentUser(request, supabaseAuthorizationRepository);
  await requireRestaurantRole({
    userId: user.id,
    restaurantId,
    allowedRoles: ["owner", "manager"],
    allowSuspendedRead: true,
  });

  const { data, error } = await supabaseAdmin
    .from("restaurants")
    .select(
      "id, name, slug, email, phone, address, ordering_enabled, tax_rate_percent, service_charge_percent, logo_url",
    )
    .eq("id", restaurantId)
    .maybeSingle();

  if (error || !data) {
    throw new NotFoundError("Restaurant not found.");
  }

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    email: data.email,
    phone: data.phone,
    address: data.address,
    orderingEnabled: data.ordering_enabled,
    taxRatePercent: Number(data.tax_rate_percent ?? 0),
    serviceChargePercent: Number(data.service_charge_percent ?? 0),
    logoUrl: data.logo_url,
  };
}

export async function updateOwnerRestaurantSettings(
  request: Request | null | undefined,
  rawInput: unknown,
): Promise<OwnerRestaurantSettingsView> {
  const { user } = await requireCurrentUser(request, supabaseAuthorizationRepository);
  const input = parseWithSchema(updateRestaurantSettingsSchema, rawInput);

  await requireRestaurantRole({
    userId: user.id,
    restaurantId: input.restaurantId,
    allowedRoles: ["owner", "manager"],
  });

  const { data, error } = await supabaseAdmin
    .from("restaurants")
    .update({
      name: input.name,
      phone: input.phone,
      address: input.address,
      ordering_enabled: input.orderingEnabled,
      tax_rate_percent: Number(input.taxRatePercent.toFixed(2)),
      service_charge_percent: Number(input.serviceChargePercent.toFixed(2)),
      logo_url: input.logoUrl,
    })
    .eq("id", input.restaurantId)
    .select(
      "id, name, slug, email, phone, address, ordering_enabled, tax_rate_percent, service_charge_percent, logo_url",
    )
    .maybeSingle();

  if (error || !data) {
    throw new NotFoundError("Restaurant not found.");
  }

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    email: data.email,
    phone: data.phone,
    address: data.address,
    orderingEnabled: data.ordering_enabled,
    taxRatePercent: Number(data.tax_rate_percent ?? 0),
    serviceChargePercent: Number(data.service_charge_percent ?? 0),
    logoUrl: data.logo_url,
  };
}
