import { isSupabaseServerConfigured } from "@/config/env.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ParsedDemoRequestInput, PublicPricingPlan } from "./marketing.schema";

export const DEFAULT_CONFIGURED_PLANS: PublicPricingPlan[] = [
  {
    id: "launch",
    code: "launch",
    name: "Launch",
    description: "Essential QR ordering and kitchen workflow for single-branch restaurants.",
    monthlyPricePkr: 4999,
    yearlyPricePkr: 49990,
    maxBranches: 1,
    maxTables: 15,
    maxMenuItems: 60,
    maxStaff: 8,
    trialDays: 14,
    features: {
      kitchenDisplay: true,
      cashPayments: true,
      analytics: false,
    },
  },
  {
    id: "starter",
    code: "starter",
    name: "Starter",
    description: "Multi-branch dining, digital receipts, and sales analytics for growing brands.",
    monthlyPricePkr: 9999,
    yearlyPricePkr: 99990,
    maxBranches: 3,
    maxTables: 45,
    maxMenuItems: 200,
    maxStaff: 25,
    trialDays: 14,
    features: {
      kitchenDisplay: true,
      cashPayments: true,
      analytics: true,
    },
  },
  {
    id: "growth",
    code: "growth",
    name: "Growth",
    description: "High-capacity multi-branch platform with full analytics and priority scale.",
    monthlyPricePkr: 14999,
    yearlyPricePkr: 149990,
    maxBranches: 15,
    maxTables: 250,
    maxMenuItems: 1000,
    maxStaff: 100,
    trialDays: 14,
    features: {
      kitchenDisplay: true,
      cashPayments: true,
      analytics: true,
    },
  },
];

export interface MarketingRepository {
  listActivePublicPlans(): Promise<PublicPricingPlan[]>;
  createDemoRequest(input: ParsedDemoRequestInput): Promise<{ id: string; createdAt: string }>;
}

export const supabaseMarketingRepository: MarketingRepository = {
  async listActivePublicPlans(): Promise<PublicPricingPlan[]> {
    if (!isSupabaseServerConfigured()) {
      return DEFAULT_CONFIGURED_PLANS;
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("subscription_plans")
        .select(
          "id, code, name, description, monthly_price_pkr, yearly_price_pkr, max_branches, max_tables, max_menu_items, max_staff, trial_days, features",
        )
        .eq("is_active", true)
        .order("monthly_price_pkr", { ascending: true });

      if (error || !data || data.length === 0) {
        return DEFAULT_CONFIGURED_PLANS;
      }

      return data.map((row) => {
        const feat = (row.features ?? {}) as Record<string, unknown>;
        return {
          id: row.id,
          code: row.code,
          name: row.name,
          description: row.description,
          monthlyPricePkr: Number(row.monthly_price_pkr),
          yearlyPricePkr: Number(row.yearly_price_pkr),
          maxBranches: row.max_branches,
          maxTables: row.max_tables,
          maxMenuItems: row.max_menu_items,
          maxStaff: row.max_staff,
          trialDays: row.trial_days,
          features: {
            kitchenDisplay: feat["kitchen_display"] !== false,
            cashPayments: feat["cash_payments"] !== false,
            analytics: Boolean(feat["analytics"]),
          },
        };
      });
    } catch {
      return DEFAULT_CONFIGURED_PLANS;
    }
  },

  async createDemoRequest(input: ParsedDemoRequestInput) {
    if (!isSupabaseServerConfigured()) {
      throw new Error("Supabase is not configured. Add environment variables to store demo requests.");
    }

    const { data, error } = await supabaseAdmin
      .from("demo_requests")
      .insert({
        restaurant_name: input.restaurantName,
        owner_name: input.ownerName,
        email: input.email,
        phone: input.phone,
        city: input.city,
        branch_count: input.branchCount,
        message: input.message?.trim() ? input.message.trim() : null,
        status: "new",
        source: "marketing_website",
      })
      .select("id, created_at")
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Unable to save your demo request right now.");
    }

    return {
      id: data.id,
      createdAt: data.created_at,
    };
  },
};
