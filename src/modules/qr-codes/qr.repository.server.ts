import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { NotFoundError } from "@/lib/errors/app-error";
import type { BranchStatus, QrTokenStatus, RestaurantStatus, TableStatus } from "@/types/domain";
import type { QrLookupRecord, QrTokenRecord } from "./qr.types";

export interface QrRepository {
  regenerateAtomic(input: {
    actorId: string;
    tableId: string;
    tokenHash: string;
    expiresAt: string | null;
  }): Promise<{
    qrTokenId: string;
    tableId: string;
    branchId: string;
    restaurantId: string;
    revokedPreviousCount: number;
  }>;
  findById(qrTokenId: string): Promise<QrTokenRecord | null>;
  findLookupByTokenHash(tokenHash: string): Promise<QrLookupRecord | null>;
  markExpired(qrTokenId: string): Promise<void>;
  revoke(qrTokenId: string, actorId: string): Promise<void>;
}

export const supabaseQrRepository: QrRepository = {
  async regenerateAtomic(input) {
    const { data, error } = await supabaseAdmin.rpc("regenerate_table_qr_token", {
      p_actor_id: input.actorId,
      p_table_id: input.tableId,
      p_token_hash: input.tokenHash,
      p_expires_at: input.expiresAt,
    });

    if (error || !data || typeof data !== "object") {
      throw error ?? new Error("Failed to generate QR code.");
    }

    const row = data as Record<string, unknown>;
    return {
      qrTokenId: String(row["qr_token_id"]),
      tableId: String(row["table_id"]),
      branchId: String(row["branch_id"]),
      restaurantId: String(row["restaurant_id"]),
      revokedPreviousCount: Number(row["revoked_previous_count"] ?? 0),
    };
  },

  async findById(qrTokenId: string): Promise<QrTokenRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("qr_tokens")
      .select(
        "id, restaurant_id, branch_id, table_id, status, expires_at, created_by, created_at, revoked_at, revoked_by",
      )
      .eq("id", qrTokenId)
      .maybeSingle();

    if (error || !data) return null;
    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      branchId: data.branch_id,
      tableId: data.table_id,
      status: data.status as QrTokenStatus,
      expiresAt: data.expires_at,
      createdBy: data.created_by,
      createdAt: data.created_at,
      revokedAt: data.revoked_at,
      revokedBy: data.revoked_by,
    };
  },

  async findLookupByTokenHash(tokenHash: string): Promise<QrLookupRecord | null> {
    const { data: qr, error } = await supabaseAdmin
      .from("qr_tokens")
      .select("id, restaurant_id, branch_id, table_id, token_hash, status, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error || !qr) return null;

    const [tableRes, branchRes, restaurantRes] = await Promise.all([
      supabaseAdmin
        .from("restaurant_tables")
        .select("id, table_number, display_name, capacity, status")
        .eq("id", qr.table_id)
        .maybeSingle(),
      supabaseAdmin
        .from("branches")
        .select("id, name, address, latitude, longitude, geofence_radius_m, timezone, status")
        .eq("id", qr.branch_id)
        .maybeSingle(),
      supabaseAdmin
        .from("restaurants")
        .select("id, name, slug, status")
        .eq("id", qr.restaurant_id)
        .maybeSingle(),
    ]);

    if (!tableRes.data || !branchRes.data || !restaurantRes.data) {
      return null;
    }

    return {
      id: qr.id,
      restaurantId: qr.restaurant_id,
      branchId: qr.branch_id,
      tableId: qr.table_id,
      tokenHash: qr.token_hash,
      status: qr.status as QrTokenStatus,
      expiresAt: qr.expires_at,
      table: {
        id: tableRes.data.id,
        tableNumber: tableRes.data.table_number,
        displayName: tableRes.data.display_name,
        capacity: tableRes.data.capacity,
        status: tableRes.data.status as TableStatus,
      },
      branch: {
        id: branchRes.data.id,
        name: branchRes.data.name,
        address: branchRes.data.address,
        latitude: branchRes.data.latitude,
        longitude: branchRes.data.longitude,
        geofenceRadiusM: branchRes.data.geofence_radius_m,
        timezone: branchRes.data.timezone,
        status: branchRes.data.status as BranchStatus,
      },
      restaurant: {
        id: restaurantRes.data.id,
        name: restaurantRes.data.name,
        slug: restaurantRes.data.slug,
        status: restaurantRes.data.status as RestaurantStatus,
      },
    };
  },

  async markExpired(qrTokenId: string): Promise<void> {
    await supabaseAdmin
      .from("qr_tokens")
      .update({ status: "expired" })
      .eq("id", qrTokenId)
      .eq("status", "active");
  },

  async revoke(qrTokenId: string, actorId: string): Promise<void> {
    const { data, error } = await supabaseAdmin
      .from("qr_tokens")
      .update({
        status: "revoked",
        revoked_at: new Date().toISOString(),
        revoked_by: actorId,
      })
      .eq("id", qrTokenId)
      .eq("status", "active")
      .select("id, restaurant_id, branch_id, table_id")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new NotFoundError("Active QR token not found.");
    }

    await Promise.all([
      supabaseAdmin.from("table_session_events").insert({
        restaurant_id: data.restaurant_id,
        branch_id: data.branch_id,
        table_id: data.table_id,
        actor_id: actorId,
        event_type: "qr.revoked",
        metadata: { qr_token_id: data.id },
      }),
      supabaseAdmin.from("audit_logs").insert({
        restaurant_id: data.restaurant_id,
        actor_id: actorId,
        action: "qr_token.revoked",
        entity_type: "qr_token",
        entity_id: data.id,
        metadata: { table_id: data.table_id, branch_id: data.branch_id },
      }),
    ]);
  },
};
