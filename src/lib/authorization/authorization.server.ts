import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/config/env.server";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { AuthenticationError, AuthorizationError, NotFoundError } from "@/lib/errors/app-error";
import type {
  AuthenticatedUser,
  BranchStatus,
  MembershipStatus,
  RestaurantMembership,
  RestaurantRole,
  RestaurantStatus,
} from "@/types/domain";

export interface BranchOwnershipRecord {
  id: string;
  restaurantId: string;
  status: BranchStatus;
  restaurantStatus: RestaurantStatus;
}

export interface AuthorizationRepository {
  resolveUserFromToken(token: string): Promise<AuthenticatedUser | null>;
  isPlatformAdmin(userId: string): Promise<boolean>;
  hasAnyPlatformAdmin?(): Promise<boolean>;
  hasPendingAdminBootstrapForEmail?(email: string): Promise<boolean>;
  getMembership(userId: string, restaurantId: string): Promise<RestaurantMembership | null>;
  listUserMemberships(userId: string): Promise<RestaurantMembership[]>;
  getBranchOwnership(branchId: string): Promise<BranchOwnershipRecord | null>;
}

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

export function createAuthenticatedSupabaseClient(accessToken: string): SupabaseClient<Database> {
  const { supabaseUrl, supabasePublishableKey } = getServerEnv();
  return createClient<Database>(supabaseUrl, supabasePublishableKey, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((v, k) => headers.set(k, v));
        }
        if (
          isNewSupabaseApiKey(supabasePublishableKey) &&
          headers.get("Authorization") === `Bearer ${supabasePublishableKey}`
        ) {
          headers.delete("Authorization");
        }
        headers.set("apikey", supabasePublishableKey);
        headers.set("Authorization", `Bearer ${accessToken}`);
        return fetch(input, { ...init, headers });
      },
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function extractBearerToken(request?: Request | null): string | null {
  if (!request?.headers) return null;
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token || token.split(".").length !== 3) return null;
  return token;
}

type MembershipJoinRow = {
  id: string;
  restaurant_id: string;
  user_id: string;
  role: string;
  status: string;
  created_at: string;
  restaurants: {
    id: string;
    name: string;
    slug: string;
    email: string;
    phone: string | null;
    address: string | null;
    status: string;
  } | null;
};

function mapMembershipRow(row: MembershipJoinRow): RestaurantMembership | null {
  if (!row.restaurants) return null;
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    userId: row.user_id,
    role: row.role as RestaurantRole,
    status: row.status as MembershipStatus,
    createdAt: row.created_at,
    restaurant: {
      id: row.restaurants.id,
      name: row.restaurants.name,
      slug: row.restaurants.slug,
      email: row.restaurants.email,
      phone: row.restaurants.phone,
      address: row.restaurants.address,
      status: row.restaurants.status as RestaurantStatus,
    },
  };
}

export const supabaseAuthorizationRepository: AuthorizationRepository = {
  async resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
    const userClient = createAuthenticatedSupabaseClient(token);
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user || !authData.user.email) {
      return null;
    }

    const { data: profile } = await supabaseAdmin
      .from("user_profiles")
      .select("full_name, phone")
      .eq("id", authData.user.id)
      .maybeSingle();

    const metaFullName =
      typeof authData.user.user_metadata?.["full_name"] === "string"
        ? authData.user.user_metadata["full_name"]
        : "";

    return {
      id: authData.user.id,
      email: authData.user.email.toLowerCase(),
      emailConfirmed: Boolean(authData.user.email_confirmed_at),
      fullName: profile?.full_name || metaFullName || authData.user.email.split("@")[0] || "",
      phone: profile?.phone ?? null,
    };
  },

  async isPlatformAdmin(userId: string): Promise<boolean> {
    const { data, error } = await supabaseAdmin
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return false;
    return Boolean(data?.user_id);
  },

  async hasAnyPlatformAdmin(): Promise<boolean> {
    const { count } = await supabaseAdmin
      .from("platform_admins")
      .select("user_id", { count: "exact", head: true });
    return (count ?? 0) > 0;
  },

  async hasPendingAdminBootstrapForEmail(email: string): Promise<boolean> {
    const normalized = email.trim().toLowerCase();
    const { data } = await supabaseAdmin
      .from("platform_admin_bootstrap")
      .select("email, consumed_at")
      .eq("id", 1)
      .maybeSingle();
    return Boolean(data && !data.consumed_at && data.email.toLowerCase() === normalized);
  },

  async getMembership(userId: string, restaurantId: string): Promise<RestaurantMembership | null> {
    const { data, error } = await supabaseAdmin
      .from("restaurant_members")
      .select(
        "id, restaurant_id, user_id, role, status, created_at, restaurants ( id, name, slug, email, phone, address, status )",
      )
      .eq("user_id", userId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (error || !data) return null;
    return mapMembershipRow(data as unknown as MembershipJoinRow);
  },

  async listUserMemberships(userId: string): Promise<RestaurantMembership[]> {
    const { data, error } = await supabaseAdmin
      .from("restaurant_members")
      .select(
        "id, restaurant_id, user_id, role, status, created_at, restaurants ( id, name, slug, email, phone, address, status )",
      )
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: true });

    if (error || !data) return [];
    return (data as unknown as MembershipJoinRow[])
      .map(mapMembershipRow)
      .filter((m): m is RestaurantMembership => m !== null);
  },

  async getBranchOwnership(branchId: string): Promise<BranchOwnershipRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("branches")
      .select("id, restaurant_id, status, restaurants ( status )")
      .eq("id", branchId)
      .maybeSingle();

    if (error || !data) return null;
    const joined = data as unknown as {
      id: string;
      restaurant_id: string;
      status: string;
      restaurants: { status: string } | null;
    };
    if (!joined.restaurants) return null;

    return {
      id: joined.id,
      restaurantId: joined.restaurant_id,
      status: joined.status as BranchStatus,
      restaurantStatus: joined.restaurants.status as RestaurantStatus,
    };
  },
};

export async function getCurrentUser(
  request?: Request | null,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<AuthenticatedUser | null> {
  const token = extractBearerToken(request);
  if (!token) return null;
  return repo.resolveUserFromToken(token);
}

export async function requireCurrentUser(
  request?: Request | null,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<{ user: AuthenticatedUser; accessToken: string }> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new AuthenticationError("Authentication required. Please sign in.");
  }
  const user = await repo.resolveUserFromToken(token);
  if (!user) {
    throw new AuthenticationError("Your session has expired or is invalid. Please sign in again.");
  }
  return { user, accessToken: token };
}

export async function isPlatformAdmin(
  userId: string,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<boolean> {
  if (!userId) return false;
  return repo.isPlatformAdmin(userId);
}

export async function requirePlatformAdmin(
  request?: Request | null,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<AuthenticatedUser> {
  const { user } = await requireCurrentUser(request, repo);
  const admin = await repo.isPlatformAdmin(user.id);
  if (!admin) {
    throw new AuthorizationError("Platform Super Admin privileges are required.");
  }
  return user;
}

export async function getRestaurantMembership(
  userId: string,
  restaurantId: string,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<RestaurantMembership | null> {
  if (!userId || !restaurantId) return null;
  return repo.getMembership(userId, restaurantId);
}

export interface RequireRestaurantRoleInput {
  userId: string;
  restaurantId: string;
  allowedRoles: readonly RestaurantRole[];
  allowSuspendedRead?: boolean | undefined;
}

export async function requireRestaurantRole(
  input: RequireRestaurantRoleInput,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<RestaurantMembership> {
  const membership = await repo.getMembership(input.userId, input.restaurantId);
  if (!membership || membership.status !== "active") {
    throw new AuthorizationError("You do not have active membership in this restaurant.");
  }

  if (!input.allowedRoles.includes(membership.role)) {
    throw new AuthorizationError(
      `Required role (${input.allowedRoles.join(" or ")}) is not assigned to your account.`,
    );
  }

  if (membership.restaurant.status !== "active" && !input.allowSuspendedRead) {
    throw new AuthorizationError(
      `This restaurant is currently ${membership.restaurant.status}. Operations are restricted.`,
    );
  }

  return membership;
}

export async function canAccessRestaurant(
  userId: string,
  restaurantId: string,
  options?: { allowSuspendedRead?: boolean | undefined },
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<boolean> {
  if (!userId || !restaurantId) return false;
  if (await repo.isPlatformAdmin(userId)) {
    return true;
  }
  const membership = await repo.getMembership(userId, restaurantId);
  if (!membership || membership.status !== "active") {
    return false;
  }
  if (!["owner", "manager"].includes(membership.role)) {
    return false;
  }
  if (membership.restaurant.status !== "active" && !options?.allowSuspendedRead) {
    return false;
  }
  return true;
}

export async function canAccessBranch(
  userId: string,
  branchId: string,
  options?: { allowSuspendedRead?: boolean | undefined },
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<boolean> {
  if (!userId || !branchId) return false;
  const branch = await repo.getBranchOwnership(branchId);
  if (!branch) return false;
  return canAccessRestaurant(userId, branch.restaurantId, options, repo);
}

export async function requireBranchAccess(
  userId: string,
  branchId: string,
  allowedRoles: readonly RestaurantRole[] = ["owner", "manager"],
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<BranchOwnershipRecord> {
  const branch = await repo.getBranchOwnership(branchId);
  if (!branch) {
    throw new NotFoundError("Branch not found.");
  }

  const admin = await repo.isPlatformAdmin(userId);
  if (admin) {
    return branch;
  }

  await requireRestaurantRole(
    {
      userId,
      restaurantId: branch.restaurantId,
      allowedRoles,
      allowSuspendedRead: false,
    },
    repo,
  );

  return branch;
}
