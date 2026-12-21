import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError } from "@/lib/errors/app-error";
import type { AuditLogEntry, JsonObject, RestaurantRole } from "@/types/domain";
import type { OwnerWorkspaceOverview, RestaurantMemberDetail } from "./membership.types";

export async function getOwnerWorkspace(
  request?: Request | null,
  requestedRestaurantId?: string,
  authRepo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<OwnerWorkspaceOverview> {
  const { user } = await requireCurrentUser(request, authRepo);
  const memberships = await authRepo.listUserMemberships(user.id);
  const eligible = memberships.filter((m) => m.role === "owner" || m.role === "manager");

  if (eligible.length === 0) {
    throw new AuthorizationError("No active restaurant owner or manager membership found.");
  }

  let selected = eligible[0];
  if (requestedRestaurantId) {
    const matched = eligible.find((m) => m.restaurantId === requestedRestaurantId);
    if (!matched) {
      throw new AuthorizationError("You do not have permission to access this restaurant.");
    }
    selected = matched;
  }

  if (!selected) {
    throw new AuthorizationError("No restaurant workspace available.");
  }

  // Allow viewing the dashboard banner if suspended, while mutations remain blocked
  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: selected.restaurantId,
      allowedRoles: ["owner", "manager"],
      allowSuspendedRead: true,
    },
    authRepo,
  );

  const [branchesRes, membersCountRes, invitesCountRes, auditRes] = await Promise.all([
    supabaseAdmin
      .from("branches")
      .select(
        "id, name, address, timezone, geofence_radius_m, latitude, longitude, status, created_at",
      )
      .eq("restaurant_id", selected.restaurantId)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("restaurant_members")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", selected.restaurantId)
      .eq("status", "active"),
    supabaseAdmin
      .from("restaurant_invitations")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", selected.restaurantId)
      .eq("status", "pending"),
    supabaseAdmin
      .from("audit_logs")
      .select("id, restaurant_id, actor_id, action, entity_type, entity_id, metadata, created_at")
      .eq("restaurant_id", selected.restaurantId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const allBranches = branchesRes.data ?? [];
  const activeBranches = allBranches.filter((b) => b.status === "active").length;

  const recentActivity: AuditLogEntry[] = (auditRes.data ?? []).map((row) => ({
    id: row.id,
    restaurantId: row.restaurant_id,
    actorId: row.actor_id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: (row.metadata ?? {}) as JsonObject,
    createdAt: row.created_at,
  }));

  return {
    membership: selected,
    totalBranches: allBranches.length,
    activeBranches,
    inactiveBranches: allBranches.length - activeBranches,
    totalMembers: membersCountRes.count ?? 0,
    pendingInvitations: invitesCountRes.count ?? 0,
    recentBranches: allBranches.slice(0, 6).map((b) => ({
      id: b.id,
      name: b.name,
      address: b.address,
      timezone: b.timezone,
      geofenceRadiusM: b.geofence_radius_m,
      latitude: b.latitude,
      longitude: b.longitude,
      status: b.status as "active" | "inactive",
      createdAt: b.created_at,
    })),
    recentActivity,
  };
}

export async function listRestaurantMembers(
  request: Request | null | undefined,
  restaurantId: string,
  authRepo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<RestaurantMemberDetail[]> {
  const { user } = await requireCurrentUser(request, authRepo);
  const admin = await authRepo.isPlatformAdmin(user.id);
  if (!admin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: true,
      },
      authRepo,
    );
  }

  const { data: members, error } = await supabaseAdmin
    .from("restaurant_members")
    .select("id, user_id, restaurant_id, role, status, created_at")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: true });

  if (error || !members) return [];

  const userIds = members.map((m) => m.user_id);
  const profileMap = new Map<string, { full_name: string; phone: string | null }>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabaseAdmin
      .from("user_profiles")
      .select("id, full_name, phone")
      .in("id", userIds);
    for (const p of profiles ?? []) {
      profileMap.set(p.id, { full_name: p.full_name, phone: p.phone });
    }
  }

  return members.map((m) => {
    const profile = profileMap.get(m.user_id);
    return {
      id: m.id,
      userId: m.user_id,
      restaurantId: m.restaurant_id,
      role: m.role as RestaurantRole,
      status: m.status as "active" | "inactive",
      createdAt: m.created_at,
      fullName: profile?.full_name || "Member",
      phone: profile?.phone ?? null,
    };
  });
}
