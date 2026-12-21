import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createAuthenticatedSupabaseClient } from "@/lib/authorization/authorization.server";
import { NotFoundError } from "@/lib/errors/app-error";
import type { BranchStatus } from "@/types/domain";
import type { CreateBranchInput, UpdateBranchInput } from "./branch.schema";
import type { BranchRecord } from "./branch.types";

export interface BranchRepository {
  listByRestaurant(restaurantId: string): Promise<BranchRecord[]>;
  findById(branchId: string): Promise<BranchRecord | null>;
  create(
    input: CreateBranchInput,
    actor: {
      userId: string;
      accessToken?: string | undefined;
      isPlatformAdmin?: boolean | undefined;
    },
  ): Promise<BranchRecord>;
  update(
    input: UpdateBranchInput,
    actor: {
      userId: string;
      accessToken?: string | undefined;
      isPlatformAdmin?: boolean | undefined;
    },
  ): Promise<BranchRecord>;
  deactivate(
    branchId: string,
    actor: {
      userId: string;
      accessToken?: string | undefined;
      isPlatformAdmin?: boolean | undefined;
    },
  ): Promise<BranchRecord>;
}

function mapBranchRow(row: {
  id: string;
  restaurant_id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
  timezone: string;
  status: string;
  created_at: string;
  updated_at: string;
}): BranchRecord {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    name: row.name,
    address: row.address,
    latitude: row.latitude,
    longitude: row.longitude,
    geofenceRadiusM: row.geofence_radius_m,
    timezone: row.timezone,
    status: row.status as BranchStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supabaseBranchRepository: BranchRepository = {
  async listByRestaurant(restaurantId: string): Promise<BranchRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("branches")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data.map(mapBranchRow);
  },

  async findById(branchId: string): Promise<BranchRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("branches")
      .select("*")
      .eq("id", branchId)
      .maybeSingle();
    if (error || !data) return null;
    return mapBranchRow(data);
  },

  async create(input, actor): Promise<BranchRecord> {
    // Use authenticated user client for tenant members so Postgres RLS & audit_branch_change() trigger run natively
    const client =
      actor.accessToken && !actor.isPlatformAdmin
        ? createAuthenticatedSupabaseClient(actor.accessToken)
        : supabaseAdmin;

    const { data, error } = await client
      .from("branches")
      .insert({
        restaurant_id: input.restaurantId,
        name: input.name,
        address: input.address.length > 0 ? input.address : null,
        latitude: input.latitude,
        longitude: input.longitude,
        geofence_radius_m: input.geofenceRadiusM,
        timezone: input.timezone,
        status: "active",
      })
      .select("*")
      .single();

    if (error || !data) {
      throw error ?? new Error("Failed to create branch.");
    }

    if (actor.isPlatformAdmin) {
      await supabaseAdmin.from("audit_logs").insert({
        restaurant_id: data.restaurant_id,
        actor_id: actor.userId,
        action: "branch.created",
        entity_type: "branch",
        entity_id: data.id,
        metadata: { name: data.name, status: data.status },
      });
    }

    return mapBranchRow(data);
  },

  async update(input, actor): Promise<BranchRecord> {
    const client =
      actor.accessToken && !actor.isPlatformAdmin
        ? createAuthenticatedSupabaseClient(actor.accessToken)
        : supabaseAdmin;

    const { data, error } = await client
      .from("branches")
      .update({
        name: input.name,
        address: input.address.length > 0 ? input.address : null,
        latitude: input.latitude,
        longitude: input.longitude,
        geofence_radius_m: input.geofenceRadiusM,
        timezone: input.timezone,
        status: input.status,
      })
      .eq("id", input.branchId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Branch not found.");

    if (actor.isPlatformAdmin) {
      await supabaseAdmin.from("audit_logs").insert({
        restaurant_id: data.restaurant_id,
        actor_id: actor.userId,
        action: "branch.updated",
        entity_type: "branch",
        entity_id: data.id,
        metadata: { name: data.name, status: data.status },
      });
    }

    return mapBranchRow(data);
  },

  async deactivate(branchId, actor): Promise<BranchRecord> {
    const client =
      actor.accessToken && !actor.isPlatformAdmin
        ? createAuthenticatedSupabaseClient(actor.accessToken)
        : supabaseAdmin;

    const { data, error } = await client
      .from("branches")
      .update({ status: "inactive" })
      .eq("id", branchId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Branch not found.");

    if (actor.isPlatformAdmin) {
      await supabaseAdmin.from("audit_logs").insert({
        restaurant_id: data.restaurant_id,
        actor_id: actor.userId,
        action: "branch.deactivated",
        entity_type: "branch",
        entity_id: data.id,
        metadata: { name: data.name, status: "inactive" },
      });
    }

    return mapBranchRow(data);
  },
};
