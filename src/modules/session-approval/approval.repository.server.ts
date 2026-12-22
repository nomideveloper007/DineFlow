import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type {
  CustomerSessionStatus,
  GpsCheckStatus,
  SessionVerificationStatus,
} from "@/types/domain";
import type {
  SessionVerificationHistoryItem,
  StaffDecisionResult,
  StaffSessionReviewItem,
} from "./approval.types";

export interface SessionApprovalRepository {
  findSessionOwnership(sessionId: string): Promise<{
    id: string;
    restaurantId: string;
    branchId: string;
    status: CustomerSessionStatus;
  } | null>;
  listSessionsForReview(input: {
    restaurantId: string;
    branchId?: string | undefined;
    statusFilter: string;
  }): Promise<StaffSessionReviewItem[]>;
  decideSessionAtomic(input: {
    actorId: string;
    sessionId: string;
    decision: "approve" | "reject" | "revoke";
    note?: string | undefined;
  }): Promise<StaffDecisionResult>;
}

export const supabaseSessionApprovalRepository: SessionApprovalRepository = {
  async findSessionOwnership(sessionId: string) {
    const { data, error } = await supabaseAdmin
      .from("customer_sessions")
      .select("id, restaurant_id, branch_id, status")
      .eq("id", sessionId)
      .maybeSingle();

    if (error || !data) return null;
    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      branchId: data.branch_id,
      status: data.status as CustomerSessionStatus,
    };
  },

  async listSessionsForReview(input): Promise<StaffSessionReviewItem[]> {
    let query = supabaseAdmin
      .from("customer_sessions")
      .select(
        "id, restaurant_id, branch_id, table_id, status, verification_status, risk_score, risk_reasons, decision_note, approved_by, approved_at, rejected_by, rejected_at, expires_at, created_at, last_activity_at",
      )
      .eq("restaurant_id", input.restaurantId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (input.branchId) {
      query = query.eq("branch_id", input.branchId);
    }
    if (input.statusFilter !== "all") {
      query = query.eq("status", input.statusFilter);
    }

    const { data: sessions, error } = await query;
    if (error || !sessions || sessions.length === 0) return [];

    const branchIds = Array.from(new Set(sessions.map((s) => s.branch_id)));
    const tableIds = Array.from(new Set(sessions.map((s) => s.table_id)));
    const sessionIds = sessions.map((s) => s.id);

    const [branchesRes, tablesRes, verificationsRes] = await Promise.all([
      supabaseAdmin.from("branches").select("id, name").in("id", branchIds),
      supabaseAdmin
        .from("restaurant_tables")
        .select("id, table_number, display_name")
        .in("id", tableIds),
      supabaseAdmin
        .from("session_verifications")
        .select(
          "id, session_id, attempt_number, latitude, longitude, accuracy_m, distance_m, geofence_radius_m, gps_status, result, risk_score, risk_reasons, created_at",
        )
        .in("session_id", sessionIds)
        .order("created_at", { ascending: false }),
    ]);

    const branchMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
    const tableMap = new Map(
      (tablesRes.data ?? []).map((t) => [
        t.id,
        { tableNumber: t.table_number, displayName: t.display_name },
      ]),
    );
    const verificationsBySession = new Map<string, SessionVerificationHistoryItem[]>();
    for (const v of verificationsRes.data ?? []) {
      const list = verificationsBySession.get(v.session_id) ?? [];
      list.push({
        id: v.id,
        attemptNumber: v.attempt_number,
        latitude: v.latitude,
        longitude: v.longitude,
        accuracyM: v.accuracy_m,
        distanceM: v.distance_m,
        geofenceRadiusM: v.geofence_radius_m,
        gpsStatus: v.gps_status as GpsCheckStatus,
        result: v.result as "verified" | "pending_staff_approval" | "failed",
        riskScore: v.risk_score,
        riskReasons: Array.isArray(v.risk_reasons) ? v.risk_reasons.map(String) : [],
        createdAt: v.created_at,
      });
      verificationsBySession.set(v.session_id, list);
    }

    return sessions.map((s) => {
      const table = tableMap.get(s.table_id);
      return {
        id: s.id,
        restaurantId: s.restaurant_id,
        branchId: s.branch_id,
        branchName: branchMap.get(s.branch_id) ?? "Branch",
        tableId: s.table_id,
        tableNumber: table?.tableNumber ?? "—",
        tableDisplayName: table?.displayName ?? "Table",
        status: s.status as CustomerSessionStatus,
        verificationStatus: s.verification_status as SessionVerificationStatus,
        riskScore: s.risk_score,
        riskReasons: Array.isArray(s.risk_reasons) ? s.risk_reasons.map(String) : [],
        decisionNote: s.decision_note,
        approvedBy: s.approved_by,
        approvedAt: s.approved_at,
        rejectedBy: s.rejected_by,
        rejectedAt: s.rejected_at,
        expiresAt: s.expires_at,
        createdAt: s.created_at,
        lastActivityAt: s.last_activity_at,
        verifications: verificationsBySession.get(s.id) ?? [],
      };
    });
  },

  async decideSessionAtomic(input): Promise<StaffDecisionResult> {
    const { data, error } = await supabaseAdmin.rpc("staff_decide_customer_session", {
      p_actor_id: input.actorId,
      p_session_id: input.sessionId,
      p_decision: input.decision,
      p_note: input.note ?? null,
    });

    if (error || !data || typeof data !== "object") {
      throw error ?? new Error("Failed to update customer session.");
    }

    const row = data as Record<string, unknown>;
    return {
      sessionId: String(row["session_id"]),
      status: String(row["status"]) as CustomerSessionStatus,
      verificationStatus: String(row["verification_status"]) as SessionVerificationStatus,
    };
  },
};
