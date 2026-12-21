import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  requirePlatformAdmin,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import type { JsonObject, RestaurantRole, RestaurantStatus } from "@/types/domain";
import type { PlatformDashboardMetrics, PlatformUserOverviewItem } from "./platform-admin.types";

export async function getPlatformDashboardStats(
  request?: Request | null,
  authRepo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<PlatformDashboardMetrics> {
  await requirePlatformAdmin(request, authRepo);

  const [
    totalRes,
    activeRes,
    suspendedRes,
    pendingRes,
    inactiveRes,
    branchesRes,
    recentRestaurantsRes,
    recentAuditRes,
  ] = await Promise.all([
    supabaseAdmin.from("restaurants").select("id", { count: "exact", head: true }),
    supabaseAdmin
      .from("restaurants")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabaseAdmin
      .from("restaurants")
      .select("id", { count: "exact", head: true })
      .eq("status", "suspended"),
    supabaseAdmin
      .from("restaurants")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabaseAdmin
      .from("restaurants")
      .select("id", { count: "exact", head: true })
      .eq("status", "inactive"),
    supabaseAdmin.from("branches").select("id", { count: "exact", head: true }),
    supabaseAdmin
      .from("restaurants")
      .select("id, name, slug, email, status, created_at, branches ( id )")
      .order("created_at", { ascending: false })
      .limit(6),
    supabaseAdmin
      .from("audit_logs")
      .select(
        "id, restaurant_id, actor_id, action, entity_type, entity_id, metadata, created_at, restaurants ( name )",
      )
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const auditRows = (recentAuditRes.data ?? []) as unknown as Array<{
    id: string;
    restaurant_id: string | null;
    actor_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    metadata: Record<string, unknown> | null;
    created_at: string;
    restaurants: { name: string } | null;
  }>;

  const actorIds = Array.from(
    new Set(auditRows.map((r) => r.actor_id).filter((id): id is string => Boolean(id))),
  );
  const actorMap = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profiles } = await supabaseAdmin
      .from("user_profiles")
      .select("id, full_name")
      .in("id", actorIds);
    for (const p of profiles ?? []) {
      actorMap.set(p.id, p.full_name);
    }
  }

  const recentRestaurants = (
    (recentRestaurantsRes.data ?? []) as unknown as Array<{
      id: string;
      name: string;
      slug: string;
      email: string;
      status: string;
      created_at: string;
      branches: Array<{ id: string }> | null;
    }>
  ).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    email: r.email,
    status: r.status as RestaurantStatus,
    branchCount: r.branches?.length ?? 0,
    createdAt: r.created_at,
  }));

  return {
    totalRestaurants: totalRes.count ?? 0,
    activeRestaurants: activeRes.count ?? 0,
    suspendedRestaurants: suspendedRes.count ?? 0,
    pendingRestaurants: pendingRes.count ?? 0,
    inactiveRestaurants: inactiveRes.count ?? 0,
    totalBranches: branchesRes.count ?? 0,
    recentRestaurants,
    recentActivity: auditRows.map((row) => ({
      id: row.id,
      restaurantId: row.restaurant_id,
      actorId: row.actor_id,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      metadata: (row.metadata ?? {}) as JsonObject,
      createdAt: row.created_at,
      restaurantName: row.restaurants?.name ?? null,
      actorName: row.actor_id ? (actorMap.get(row.actor_id) ?? null) : null,
    })),
  };
}

export async function getPlatformUsersOverview(
  request?: Request | null,
  authRepo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<PlatformUserOverviewItem[]> {
  await requirePlatformAdmin(request, authRepo);

  const [profilesRes, adminsRes, membersRes] = await Promise.all([
    supabaseAdmin
      .from("user_profiles")
      .select("id, full_name, phone, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    supabaseAdmin.from("platform_admins").select("user_id"),
    supabaseAdmin
      .from("restaurant_members")
      .select("user_id, restaurant_id, role, status, restaurants ( name, slug )"),
  ]);

  const adminSet = new Set((adminsRes.data ?? []).map((a) => a.user_id));
  const memberRows = (membersRes.data ?? []) as unknown as Array<{
    user_id: string;
    restaurant_id: string;
    role: string;
    status: string;
    restaurants: { name: string; slug: string } | null;
  }>;

  const membershipsByUser = new Map<string, PlatformUserOverviewItem["memberships"]>();
  for (const m of memberRows) {
    if (!m.restaurants) continue;
    const list = membershipsByUser.get(m.user_id) ?? [];
    list.push({
      restaurantId: m.restaurant_id,
      restaurantName: m.restaurants.name,
      restaurantSlug: m.restaurants.slug,
      role: m.role as RestaurantRole,
      status: m.status,
    });
    membershipsByUser.set(m.user_id, list);
  }

  return (profilesRes.data ?? []).map((p) => ({
    userId: p.id,
    fullName: p.full_name || "Unnamed User",
    phone: p.phone,
    createdAt: p.created_at,
    isPlatformAdmin: adminSet.has(p.id),
    memberships: membershipsByUser.get(p.id) ?? [],
  }));
}
