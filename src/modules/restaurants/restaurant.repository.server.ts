import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import type {
  BranchStatus,
  InvitationStatus,
  JsonObject,
  RestaurantRole,
  RestaurantStatus,
} from "@/types/domain";
import type { CreateRestaurantInput, RestaurantFilterInput } from "./restaurant.schema";
import type { RestaurantDetail, RestaurantListItem, RestaurantRecord } from "./restaurant.types";

export interface TransactionalCreateParams extends CreateRestaurantInput {
  actorId: string;
  tokenHash: string;
  expiresAt: string;
}

export interface TransactionalCreateIds {
  restaurantId: string;
  branchId: string;
  invitationId: string;
}

export interface RestaurantRepository {
  findBySlug(slug: string): Promise<RestaurantRecord | null>;
  createTransactional(params: TransactionalCreateParams): Promise<TransactionalCreateIds>;
  listRestaurants(filter: RestaurantFilterInput): Promise<RestaurantListItem[]>;
  findDetailById(restaurantId: string): Promise<RestaurantDetail | null>;
  updateStatus(actorId: string, restaurantId: string, status: RestaurantStatus): Promise<void>;
}

function mapRestaurantRow(row: {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string | null;
  address: string | null;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}): RestaurantRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    email: row.email,
    phone: row.phone,
    address: row.address,
    status: row.status as RestaurantStatus,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supabaseRestaurantRepository: RestaurantRepository = {
  async findBySlug(slug: string): Promise<RestaurantRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("restaurants")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error || !data) return null;
    return mapRestaurantRow(data);
  },

  async createTransactional(params: TransactionalCreateParams): Promise<TransactionalCreateIds> {
    const { data, error } = await supabaseAdmin.rpc("admin_create_restaurant", {
      p_actor_id: params.actorId,
      p_name: params.name,
      p_slug: params.slug,
      p_email: params.email,
      p_phone: params.phone,
      p_address: params.address,
      p_branch_name: params.branchName,
      p_branch_address: params.branchAddress,
      p_latitude: params.latitude,
      p_longitude: params.longitude,
      p_geofence_radius_m: params.geofenceRadiusM,
      p_timezone: params.timezone,
      p_owner_email: params.ownerEmail,
      p_token_hash: params.tokenHash,
      p_expires_at: params.expiresAt,
    });

    if (error) {
      if (error.code === "23505" || /duplicate key/i.test(error.message)) {
        throw new ConflictError("A restaurant with this slug already exists.");
      }
      throw error;
    }

    const payload = data as unknown as {
      restaurant_id: string;
      branch_id: string;
      invitation_id: string;
    };

    return {
      restaurantId: payload.restaurant_id,
      branchId: payload.branch_id,
      invitationId: payload.invitation_id,
    };
  },

  async listRestaurants(filter: RestaurantFilterInput): Promise<RestaurantListItem[]> {
    let query = supabaseAdmin
      .from("restaurants")
      .select(
        "*, branches ( id ), restaurant_members ( user_id, role, status ), restaurant_invitations ( email, role, status )",
      )
      .order("created_at", { ascending: false });

    if (filter.status && filter.status !== "all") {
      query = query.eq("status", filter.status);
    }

    if (filter.search && filter.search.length > 0) {
      const escaped = filter.search.replace(/[%_]/g, "");
      if (escaped.length > 0) {
        query = query.or(
          `name.ilike.%${escaped}%,slug.ilike.%${escaped}%,email.ilike.%${escaped}%`,
        );
      }
    }

    const { data, error } = await query;
    if (error || !data) return [];

    const rows = data as unknown as Array<{
      id: string;
      name: string;
      slug: string;
      email: string;
      phone: string | null;
      address: string | null;
      status: string;
      created_by: string;
      created_at: string;
      updated_at: string;
      branches: Array<{ id: string }> | null;
      restaurant_members: Array<{ user_id: string; role: string; status: string }> | null;
      restaurant_invitations: Array<{ email: string; role: string; status: string }> | null;
    }>;

    const ownerUserIds = Array.from(
      new Set(
        rows.flatMap((r) =>
          (r.restaurant_members ?? [])
            .filter((m) => m.role === "owner" && m.status === "active")
            .map((m) => m.user_id),
        ),
      ),
    );

    const ownerNames = new Map<string, string>();
    if (ownerUserIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("user_profiles")
        .select("id, full_name")
        .in("id", ownerUserIds);
      for (const p of profiles ?? []) {
        ownerNames.set(p.id, p.full_name);
      }
    }

    return rows.map((row) => {
      const activeOwner = (row.restaurant_members ?? []).find(
        (m) => m.role === "owner" && m.status === "active",
      );
      const pendingOwnerInvite = (row.restaurant_invitations ?? []).find(
        (inv) => inv.role === "owner" && inv.status === "pending",
      );

      return {
        ...mapRestaurantRow(row),
        branchCount: row.branches?.length ?? 0,
        ownerSummary: {
          hasActiveOwner: Boolean(activeOwner),
          ownerName: activeOwner ? (ownerNames.get(activeOwner.user_id) ?? "Assigned Owner") : null,
          pendingOwnerEmail: pendingOwnerInvite?.email ?? null,
        },
      };
    });
  },

  async findDetailById(restaurantId: string): Promise<RestaurantDetail | null> {
    const { data: restaurantRow, error: restaurantError } = await supabaseAdmin
      .from("restaurants")
      .select("*")
      .eq("id", restaurantId)
      .maybeSingle();

    if (restaurantError || !restaurantRow) {
      return null;
    }

    const [branchesRes, membersRes, invitationsRes, auditRes] = await Promise.all([
      supabaseAdmin
        .from("branches")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("restaurant_members")
        .select("id, user_id, role, status, created_at")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: true }),
      supabaseAdmin
        .from("restaurant_invitations")
        .select("id, email, role, status, expires_at, created_at, accepted_at, revoked_at")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("audit_logs")
        .select("id, restaurant_id, actor_id, action, entity_type, entity_id, metadata, created_at")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    const memberRows = membersRes.data ?? [];
    const auditRows = auditRes.data ?? [];
    const profileIds = Array.from(
      new Set([
        ...memberRows.map((m) => m.user_id),
        ...auditRows.map((a) => a.actor_id).filter((id): id is string => Boolean(id)),
      ]),
    );

    const profileMap = new Map<string, { full_name: string; phone: string | null }>();
    if (profileIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("user_profiles")
        .select("id, full_name, phone")
        .in("id", profileIds);
      for (const p of profiles ?? []) {
        profileMap.set(p.id, { full_name: p.full_name, phone: p.phone });
      }
    }

    return {
      restaurant: mapRestaurantRow(restaurantRow),
      branches: (branchesRes.data ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        address: b.address,
        latitude: b.latitude,
        longitude: b.longitude,
        geofenceRadiusM: b.geofence_radius_m,
        timezone: b.timezone,
        status: b.status as BranchStatus,
        createdAt: b.created_at,
        updatedAt: b.updated_at,
      })),
      members: memberRows.map((m) => {
        const profile = profileMap.get(m.user_id);
        return {
          id: m.id,
          userId: m.user_id,
          role: m.role as RestaurantRole,
          status: m.status as "active" | "inactive",
          fullName: profile?.full_name || "Member",
          phone: profile?.phone ?? null,
          createdAt: m.created_at,
        };
      }),
      invitations: (invitationsRes.data ?? []).map((inv) => ({
        id: inv.id,
        email: inv.email,
        role: inv.role as RestaurantRole,
        status: inv.status as InvitationStatus,
        expiresAt: inv.expires_at,
        createdAt: inv.created_at,
        acceptedAt: inv.accepted_at,
        revokedAt: inv.revoked_at,
      })),
      activityHistory: auditRows.map((a) => ({
        id: a.id,
        restaurantId: a.restaurant_id,
        actorId: a.actor_id,
        action: a.action,
        entityType: a.entity_type,
        entityId: a.entity_id,
        metadata: (a.metadata ?? {}) as JsonObject,
        createdAt: a.created_at,
        actorName: a.actor_id ? (profileMap.get(a.actor_id)?.full_name ?? null) : null,
      })),
    };
  },

  async updateStatus(
    actorId: string,
    restaurantId: string,
    status: RestaurantStatus,
  ): Promise<void> {
    const { error } = await supabaseAdmin.rpc("admin_update_restaurant_status", {
      p_actor_id: actorId,
      p_restaurant_id: restaurantId,
      p_status: status,
    });

    if (error) {
      if (/Restaurant not found/i.test(error.message)) {
        throw new NotFoundError("Restaurant not found.");
      }
      throw error;
    }
  },
};
