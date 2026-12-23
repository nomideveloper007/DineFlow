import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { CustomerSessionStatus, JsonObject, SessionVerificationStatus } from "@/types/domain";
import type {
  GuestSessionContext,
  SecurityEventInput,
  SessionVerificationRecordInput,
} from "./guest-session.types";

export interface GuestSessionRepository {
  findBySessionTokenHash(tokenHash: string): Promise<GuestSessionContext | null>;
  findById(sessionId: string): Promise<GuestSessionContext | null>;
  createSession(input: {
    restaurantId: string;
    branchId: string;
    tableId: string;
    qrTokenId: string;
    sessionTokenHash: string;
    clientFingerprintHash: string | null;
    ipHash: string | null;
    userAgent: string | null;
    expiresAt: string;
  }): Promise<GuestSessionContext>;
  markExpired(sessionId: string): Promise<void>;
  touchActivity(sessionId: string): Promise<void>;
  updateAfterVerification(input: {
    sessionId: string;
    status: CustomerSessionStatus;
    verificationStatus: SessionVerificationStatus;
    riskScore: number;
    riskReasons: string[];
  }): Promise<GuestSessionContext>;
  recordVerificationAttempt(input: SessionVerificationRecordInput): Promise<void>;
  countVerificationAttempts(sessionId: string): Promise<{ total: number; failed: number }>;
  countRecentSessionsFromIp(ipHash: string, sinceIso: string): Promise<number>;
  countActiveSessionsOnTable(
    tableId: string,
    nowIso: string,
    excludeSessionId?: string,
  ): Promise<number>;
  countRecentInvalidQrScansFromIp(ipHash: string, sinceIso: string): Promise<number>;
  recordSecurityEvent(input: SecurityEventInput): Promise<void>;
  recordTableSessionEvent(input: {
    restaurantId: string;
    branchId: string;
    tableId: string;
    sessionId?: string | null | undefined;
    actorId?: string | null | undefined;
    eventType: string;
    metadata?: JsonObject | undefined;
  }): Promise<void>;
}

async function hydrateSessionContext(row: {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string;
  qr_token_id: string;
  status: string;
  verification_status: string;
  risk_score: number;
  risk_reasons: unknown;
  expires_at: string;
  created_at: string;
  last_activity_at: string;
  decision_note: string | null;
}): Promise<GuestSessionContext | null> {
  const [restaurantRes, branchRes, tableRes] = await Promise.all([
    supabaseAdmin
      .from("restaurants")
      .select("name, slug, status, ordering_enabled, logo_url, tax_rate_percent, service_charge_percent")
      .eq("id", row.restaurant_id)
      .maybeSingle(),
    supabaseAdmin
      .from("branches")
      .select("name, address, latitude, longitude, geofence_radius_m, timezone, status, ordering_enabled")
      .eq("id", row.branch_id)
      .maybeSingle(),
    supabaseAdmin
      .from("restaurant_tables")
      .select("table_number, display_name, capacity, status")
      .eq("id", row.table_id)
      .maybeSingle(),
  ]);

  if (!restaurantRes.data || !branchRes.data || !tableRes.data) {
    return null;
  }

  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    branchId: row.branch_id,
    tableId: row.table_id,
    qrTokenId: row.qr_token_id,
    status: row.status as CustomerSessionStatus,
    verificationStatus: row.verification_status as SessionVerificationStatus,
    riskScore: row.risk_score,
    riskReasons: Array.isArray(row.risk_reasons) ? row.risk_reasons.map(String) : [],
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
    decisionNote: row.decision_note,
    restaurantName: restaurantRes.data.name,
    restaurantSlug: restaurantRes.data.slug,
    restaurantStatus: restaurantRes.data.status as GuestSessionContext["restaurantStatus"],
    restaurantOrderingEnabled: restaurantRes.data.ordering_enabled,
    restaurantLogoUrl: restaurantRes.data.logo_url,
    restaurantTaxRatePercent: Number(restaurantRes.data.tax_rate_percent ?? 0),
    restaurantServiceChargePercent: Number(restaurantRes.data.service_charge_percent ?? 0),
    branchName: branchRes.data.name,
    branchAddress: branchRes.data.address,
    branchLatitude: branchRes.data.latitude,
    branchLongitude: branchRes.data.longitude,
    branchGeofenceRadiusM: branchRes.data.geofence_radius_m,
    branchTimezone: branchRes.data.timezone,
    branchStatus: branchRes.data.status as GuestSessionContext["branchStatus"],
    branchOrderingEnabled: branchRes.data.ordering_enabled,
    tableNumber: tableRes.data.table_number,
    tableDisplayName: tableRes.data.display_name,
    tableCapacity: tableRes.data.capacity,
    tableStatus: tableRes.data.status as GuestSessionContext["tableStatus"],
  };
}

export const supabaseGuestSessionRepository: GuestSessionRepository = {
  async findBySessionTokenHash(tokenHash: string): Promise<GuestSessionContext | null> {
    const { data, error } = await supabaseAdmin
      .from("customer_sessions")
      .select(
        "id, restaurant_id, branch_id, table_id, qr_token_id, status, verification_status, risk_score, risk_reasons, expires_at, created_at, last_activity_at, decision_note",
      )
      .eq("session_token_hash", tokenHash)
      .maybeSingle();

    if (error || !data) return null;
    return hydrateSessionContext(data);
  },

  async findById(sessionId: string): Promise<GuestSessionContext | null> {
    const { data, error } = await supabaseAdmin
      .from("customer_sessions")
      .select(
        "id, restaurant_id, branch_id, table_id, qr_token_id, status, verification_status, risk_score, risk_reasons, expires_at, created_at, last_activity_at, decision_note",
      )
      .eq("id", sessionId)
      .maybeSingle();

    if (error || !data) return null;
    return hydrateSessionContext(data);
  },

  async createSession(input): Promise<GuestSessionContext> {
    const { data, error } = await supabaseAdmin
      .from("customer_sessions")
      .insert({
        restaurant_id: input.restaurantId,
        branch_id: input.branchId,
        table_id: input.tableId,
        qr_token_id: input.qrTokenId,
        session_token_hash: input.sessionTokenHash,
        status: "pending_verification",
        verification_status: "unverified",
        risk_score: 0,
        risk_reasons: [],
        client_fingerprint_hash: input.clientFingerprintHash,
        ip_hash: input.ipHash,
        user_agent: input.userAgent,
        expires_at: input.expiresAt,
      })
      .select(
        "id, restaurant_id, branch_id, table_id, qr_token_id, status, verification_status, risk_score, risk_reasons, expires_at, created_at, last_activity_at, decision_note",
      )
      .single();

    if (error || !data) {
      throw error ?? new Error("Failed to create guest session.");
    }

    const hydrated = await hydrateSessionContext(data);
    if (!hydrated) {
      throw new Error("Failed to hydrate created guest session.");
    }
    return hydrated;
  },

  async markExpired(sessionId: string): Promise<void> {
    await supabaseAdmin
      .from("customer_sessions")
      .update({ status: "expired", last_activity_at: new Date().toISOString() })
      .eq("id", sessionId)
      .in("status", ["pending_verification", "pending_staff_approval", "active"]);
  },

  async touchActivity(sessionId: string): Promise<void> {
    await supabaseAdmin
      .from("customer_sessions")
      .update({ last_activity_at: new Date().toISOString() })
      .eq("id", sessionId);
  },

  async updateAfterVerification(input): Promise<GuestSessionContext> {
    const { data, error } = await supabaseAdmin
      .from("customer_sessions")
      .update({
        status: input.status,
        verification_status: input.verificationStatus,
        risk_score: input.riskScore,
        risk_reasons: input.riskReasons,
        last_activity_at: new Date().toISOString(),
      })
      .eq("id", input.sessionId)
      .select(
        "id, restaurant_id, branch_id, table_id, qr_token_id, status, verification_status, risk_score, risk_reasons, expires_at, created_at, last_activity_at, decision_note",
      )
      .single();

    if (error || !data) {
      throw error ?? new Error("Failed to update session verification.");
    }

    const hydrated = await hydrateSessionContext(data);
    if (!hydrated) {
      throw new Error("Failed to hydrate updated guest session.");
    }
    return hydrated;
  },

  async recordVerificationAttempt(input): Promise<void> {
    await supabaseAdmin.from("session_verifications").insert({
      restaurant_id: input.restaurantId,
      branch_id: input.branchId,
      session_id: input.sessionId,
      attempt_number: input.attemptNumber,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracy_m: input.accuracyM,
      distance_m: input.distanceM,
      geofence_radius_m: input.geofenceRadiusM,
      gps_status: input.gpsStatus,
      result: input.result,
      risk_score: input.riskScore,
      risk_reasons: input.riskReasons,
      metadata: input.metadata ?? {},
    });
  },

  async countVerificationAttempts(sessionId: string): Promise<{ total: number; failed: number }> {
    const { data } = await supabaseAdmin
      .from("session_verifications")
      .select("result")
      .eq("session_id", sessionId);
    const rows = data ?? [];
    return {
      total: rows.length,
      failed: rows.filter((r) => r.result !== "verified").length,
    };
  },

  async countRecentSessionsFromIp(ipHash: string, sinceIso: string): Promise<number> {
    const { count } = await supabaseAdmin
      .from("customer_sessions")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", sinceIso);
    return count ?? 0;
  },

  async countActiveSessionsOnTable(
    tableId: string,
    nowIso: string,
    excludeSessionId?: string,
  ): Promise<number> {
    let query = supabaseAdmin
      .from("customer_sessions")
      .select("id", { count: "exact", head: true })
      .eq("table_id", tableId)
      .in("status", ["pending_verification", "active", "pending_staff_approval"])
      .gt("expires_at", nowIso);

    if (excludeSessionId) {
      query = query.neq("id", excludeSessionId);
    }

    const { count } = await query;
    return count ?? 0;
  },

  async countRecentInvalidQrScansFromIp(ipHash: string, sinceIso: string): Promise<number> {
    const { count } = await supabaseAdmin
      .from("security_events")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .eq("event_type", "qr.invalid_scan")
      .gte("created_at", sinceIso);
    return count ?? 0;
  },

  async recordSecurityEvent(input): Promise<void> {
    await supabaseAdmin.from("security_events").insert({
      restaurant_id: input.restaurantId ?? null,
      branch_id: input.branchId ?? null,
      table_id: input.tableId ?? null,
      session_id: input.sessionId ?? null,
      event_type: input.eventType,
      severity: input.severity,
      ip_hash: input.ipHash ?? null,
      metadata: input.metadata ?? {},
    });
  },

  async recordTableSessionEvent(input): Promise<void> {
    await supabaseAdmin.from("table_session_events").insert({
      restaurant_id: input.restaurantId,
      branch_id: input.branchId,
      table_id: input.tableId,
      session_id: input.sessionId ?? null,
      actor_id: input.actorId ?? null,
      event_type: input.eventType,
      metadata: input.metadata ?? {},
    });
  },
};
