import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createAuthenticatedSupabaseClient } from "@/lib/authorization/authorization.server";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import type { CustomerSessionStatus, QrTokenStatus, TableStatus } from "@/types/domain";
import type { RestaurantTableOverview, TableRecord, TableWithStatus } from "./table.types";

export interface TableMutationActor {
  userId: string;
  accessToken: string;
  isPlatformAdmin: boolean;
}

export interface TableRepository {
  findById(tableId: string): Promise<TableRecord | null>;
  findByBranchAndNumber(branchId: string, tableNumber: string): Promise<TableRecord | null>;
  listByBranchWithStatus(branchId: string): Promise<TableWithStatus[]>;
  getRestaurantOverview(restaurantId: string): Promise<RestaurantTableOverview>;
  create(
    input: {
      restaurantId: string;
      branchId: string;
      tableNumber: string;
      displayName: string;
      capacity: number;
    },
    actor: TableMutationActor,
  ): Promise<TableRecord>;
  update(
    input: {
      tableId: string;
      tableNumber: string;
      displayName: string;
      capacity: number;
      status: TableStatus;
    },
    actor: TableMutationActor,
  ): Promise<TableRecord>;
  updateStatus(
    tableId: string,
    status: TableStatus,
    actor: TableMutationActor,
  ): Promise<TableRecord>;
}

interface RawTableRow {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_number: string;
  display_name: string;
  capacity: number;
  status: string;
  created_at: string;
  updated_at: string;
}

function mapTable(row: RawTableRow): TableRecord {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    branchId: row.branch_id,
    tableNumber: row.table_number,
    displayName: row.display_name,
    capacity: row.capacity,
    status: row.status as TableStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supabaseTableRepository: TableRepository = {
  async findById(tableId: string): Promise<TableRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("restaurant_tables")
      .select(
        "id, restaurant_id, branch_id, table_number, display_name, capacity, status, created_at, updated_at",
      )
      .eq("id", tableId)
      .maybeSingle();

    if (error || !data) return null;
    return mapTable(data);
  },

  async findByBranchAndNumber(branchId: string, tableNumber: string): Promise<TableRecord | null> {
    const normalized = tableNumber.trim().toLowerCase();
    const { data, error } = await supabaseAdmin
      .from("restaurant_tables")
      .select(
        "id, restaurant_id, branch_id, table_number, display_name, capacity, status, created_at, updated_at",
      )
      .eq("branch_id", branchId);

    if (error || !data) return null;
    const match = data.find((row) => row.table_number.trim().toLowerCase() === normalized);
    return match ? mapTable(match) : null;
  },

  async listByBranchWithStatus(branchId: string): Promise<TableWithStatus[]> {
    const [tablesRes, qrsRes, sessionsRes] = await Promise.all([
      supabaseAdmin
        .from("restaurant_tables")
        .select(
          "id, restaurant_id, branch_id, table_number, display_name, capacity, status, created_at, updated_at",
        )
        .eq("branch_id", branchId)
        .order("table_number", { ascending: true }),
      supabaseAdmin
        .from("qr_tokens")
        .select("id, table_id, status, expires_at, created_at")
        .eq("branch_id", branchId)
        .eq("status", "active"),
      supabaseAdmin
        .from("customer_sessions")
        .select("id, table_id, status, verification_status, risk_score, created_at, expires_at")
        .eq("branch_id", branchId)
        .in("status", ["pending_verification", "active", "pending_staff_approval"])
        .order("created_at", { ascending: false }),
    ]);

    if (tablesRes.error) throw tablesRes.error;

    const qrByTable = new Map<string, TableWithStatus["activeQr"]>();
    for (const qr of qrsRes.data ?? []) {
      qrByTable.set(qr.table_id, {
        id: qr.id,
        status: qr.status as QrTokenStatus,
        expiresAt: qr.expires_at,
        createdAt: qr.created_at,
      });
    }

    const nowMs = Date.now();
    const sessionsByTable = new Map<
      string,
      {
        activeCount: number;
        pendingApprovalCount: number;
        latest: TableWithStatus["latestSession"];
      }
    >();

    for (const s of sessionsRes.data ?? []) {
      if (new Date(s.expires_at).getTime() <= nowMs) continue;
      const entry = sessionsByTable.get(s.table_id) ?? {
        activeCount: 0,
        pendingApprovalCount: 0,
        latest: null,
      };
      if (s.status === "active") entry.activeCount += 1;
      if (s.status === "pending_staff_approval") entry.pendingApprovalCount += 1;
      if (!entry.latest) {
        entry.latest = {
          id: s.id,
          status: s.status as CustomerSessionStatus,
          verificationStatus: s.verification_status,
          riskScore: s.risk_score,
          createdAt: s.created_at,
          expiresAt: s.expires_at,
        };
      }
      sessionsByTable.set(s.table_id, entry);
    }

    return (tablesRes.data ?? []).map((row) => {
      const stats = sessionsByTable.get(row.id);
      return {
        ...mapTable(row),
        activeQr: qrByTable.get(row.id) ?? null,
        activeSessionCount: stats?.activeCount ?? 0,
        pendingApprovalCount: stats?.pendingApprovalCount ?? 0,
        latestSession: stats?.latest ?? null,
      };
    });
  },

  async getRestaurantOverview(restaurantId: string): Promise<RestaurantTableOverview> {
    const nowIso = new Date().toISOString();
    const [tablesRes, qrsRes, sessionsRes] = await Promise.all([
      supabaseAdmin
        .from("restaurant_tables")
        .select("id, status")
        .eq("restaurant_id", restaurantId),
      supabaseAdmin
        .from("qr_tokens")
        .select("table_id")
        .eq("restaurant_id", restaurantId)
        .eq("status", "active"),
      supabaseAdmin
        .from("customer_sessions")
        .select("id, status, expires_at")
        .eq("restaurant_id", restaurantId)
        .in("status", ["active", "pending_staff_approval"])
        .gt("expires_at", nowIso),
    ]);

    const tables = tablesRes.data ?? [];
    const activeTables = tables.filter((t) => t.status === "active").length;
    const qrTableIds = new Set((qrsRes.data ?? []).map((q) => q.table_id));
    const sessions = sessionsRes.data ?? [];

    return {
      totalTables: tables.length,
      activeTables,
      inactiveTables: tables.length - activeTables,
      tablesWithActiveQr: qrTableIds.size,
      tablesWithoutQr: Math.max(0, tables.length - qrTableIds.size),
      pendingStaffApprovals: sessions.filter((s) => s.status === "pending_staff_approval").length,
      activeGuestSessions: sessions.filter((s) => s.status === "active").length,
    };
  },

  async create(input, actor): Promise<TableRecord> {
    const client = actor.isPlatformAdmin
      ? supabaseAdmin
      : createAuthenticatedSupabaseClient(actor.accessToken);

    const { data, error } = await client
      .from("restaurant_tables")
      .insert({
        restaurant_id: input.restaurantId,
        branch_id: input.branchId,
        table_number: input.tableNumber,
        display_name: input.displayName,
        capacity: input.capacity,
        status: "active",
      })
      .select(
        "id, restaurant_id, branch_id, table_number, display_name, capacity, status, created_at, updated_at",
      )
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new ConflictError(`Table "${input.tableNumber}" already exists in this branch.`);
      }
      throw error ?? new Error("Failed to create table.");
    }

    if (actor.isPlatformAdmin) {
      await supabaseAdmin.from("audit_logs").insert({
        restaurant_id: data.restaurant_id,
        actor_id: actor.userId,
        action: "table.created",
        entity_type: "table",
        entity_id: data.id,
        metadata: {
          branch_id: data.branch_id,
          table_number: data.table_number,
          display_name: data.display_name,
        },
      });
    }

    return mapTable(data);
  },

  async update(input, actor): Promise<TableRecord> {
    const client = actor.isPlatformAdmin
      ? supabaseAdmin
      : createAuthenticatedSupabaseClient(actor.accessToken);

    const { data, error } = await client
      .from("restaurant_tables")
      .update({
        table_number: input.tableNumber,
        display_name: input.displayName,
        capacity: input.capacity,
        status: input.status,
      })
      .eq("id", input.tableId)
      .select(
        "id, restaurant_id, branch_id, table_number, display_name, capacity, status, created_at, updated_at",
      )
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        throw new ConflictError(`Table "${input.tableNumber}" already exists in this branch.`);
      }
      throw error;
    }

    if (!data) {
      throw new NotFoundError("Table not found or access denied.");
    }

    return mapTable(data);
  },

  async updateStatus(tableId, status, actor): Promise<TableRecord> {
    const client = actor.isPlatformAdmin
      ? supabaseAdmin
      : createAuthenticatedSupabaseClient(actor.accessToken);

    const { data, error } = await client
      .from("restaurant_tables")
      .update({ status })
      .eq("id", tableId)
      .select(
        "id, restaurant_id, branch_id, table_number, display_name, capacity, status, created_at, updated_at",
      )
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new NotFoundError("Table not found or access denied.");
    }

    return mapTable(data);
  },
};
