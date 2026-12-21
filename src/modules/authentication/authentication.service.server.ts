import { isSupabaseServerConfigured } from "@/config/env.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  createAuthenticatedSupabaseClient,
  getCurrentUser,
  requireCurrentUser,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit, getClientIdentifier } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import type { AuthenticatedUser, RestaurantMembership } from "@/types/domain";
import { updateProfileSchema } from "./authentication.schema";

export interface SessionAccessSummary {
  configured: boolean;
  authenticated: boolean;
  user: AuthenticatedUser | null;
  isPlatformAdmin: boolean;
  canBootstrapSuperAdmin: boolean;
  memberships: RestaurantMembership[];
  defaultDestination: "/super-admin/dashboard" | "/owner/dashboard" | "/login";
}

export async function canUserBootstrapSuperAdmin(
  user: AuthenticatedUser,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<boolean> {
  if (!user.emailConfirmed) return false;

  const normalizedEmail = user.email.trim().toLowerCase();

  if (repo.hasPendingAdminBootstrapForEmail) {
    const matchesTable = await repo.hasPendingAdminBootstrapForEmail(normalizedEmail);
    if (matchesTable) return true;
  }

  const hasAdmins = repo.hasAnyPlatformAdmin ? await repo.hasAnyPlatformAdmin() : true;
  const envBootstrapEmail = process.env["INITIAL_SUPER_ADMIN_EMAIL"]?.trim().toLowerCase();
  if (!hasAdmins && envBootstrapEmail && envBootstrapEmail === normalizedEmail) {
    return true;
  }

  return false;
}

export async function getSessionAccessSummary(
  request?: Request | null,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<SessionAccessSummary> {
  if (!isSupabaseServerConfigured()) {
    return {
      configured: false,
      authenticated: false,
      user: null,
      isPlatformAdmin: false,
      canBootstrapSuperAdmin: false,
      memberships: [],
      defaultDestination: "/login",
    };
  }

  const user = await getCurrentUser(request, repo);
  if (!user) {
    return {
      configured: true,
      authenticated: false,
      user: null,
      isPlatformAdmin: false,
      canBootstrapSuperAdmin: false,
      memberships: [],
      defaultDestination: "/login",
    };
  }

  const [admin, memberships] = await Promise.all([
    repo.isPlatformAdmin(user.id),
    repo.listUserMemberships(user.id),
  ]);

  const canBootstrap = admin ? false : await canUserBootstrapSuperAdmin(user, repo);

  const defaultDestination = admin
    ? "/super-admin/dashboard"
    : memberships.length > 0
      ? "/owner/dashboard"
      : "/login";

  return {
    configured: true,
    authenticated: true,
    user,
    isPlatformAdmin: admin,
    canBootstrapSuperAdmin: canBootstrap,
    memberships,
    defaultDestination,
  };
}

export async function claimInitialSuperAdmin(
  request?: Request | null,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<{ claimed: true }> {
  enforceRateLimit({
    bucket: "auth:bootstrap-super-admin",
    key: getClientIdentifier(request),
    limit: 5,
    windowMs: 60_000,
  });

  const { user, accessToken } = await requireCurrentUser(request, repo);
  if (!user.emailConfirmed) {
    throw new ValidationError(
      "Your email address must be verified before claiming Super Admin access.",
    );
  }

  if (await repo.isPlatformAdmin(user.id)) {
    return { claimed: true };
  }

  // First try the database bootstrap RPC using the authenticated user's JWT
  const userClient = createAuthenticatedSupabaseClient(accessToken);
  const { data: rpcClaimed, error: rpcError } = await userClient.rpc(
    "claim_platform_admin_bootstrap",
  );
  if (!rpcError && rpcClaimed) {
    return { claimed: true };
  }

  // Fallback: check INITIAL_SUPER_ADMIN_EMAIL strictly when zero platform_admins exist
  const envBootstrapEmail = process.env["INITIAL_SUPER_ADMIN_EMAIL"]?.trim().toLowerCase();
  const { count } = await supabaseAdmin
    .from("platform_admins")
    .select("user_id", { count: "exact", head: true });

  if ((count ?? 0) === 0 && envBootstrapEmail && envBootstrapEmail === user.email.toLowerCase()) {
    const { error: insertError } = await supabaseAdmin
      .from("platform_admins")
      .insert({ user_id: user.id });

    if (insertError) {
      throw new AuthorizationError("Unable to claim Super Admin bootstrap access.");
    }

    await supabaseAdmin.from("audit_logs").insert({
      actor_id: user.id,
      action: "platform_admin.bootstrapped",
      entity_type: "platform_admin",
      entity_id: user.id,
      metadata: { source: "env_initial_super_admin_email" },
    });

    return { claimed: true };
  }

  throw new AuthorizationError(
    "Super Admin bootstrap is not available for this account. Unauthorized role escalation is blocked.",
  );
}

export async function updateCurrentUserProfile(
  request: Request | null | undefined,
  rawInput: unknown,
  repo: AuthorizationRepository = supabaseAuthorizationRepository,
): Promise<{ fullName: string; phone: string | null }> {
  const { user, accessToken } = await requireCurrentUser(request, repo);
  const input = parseWithSchema(updateProfileSchema, rawInput);
  const phoneValue = input.phone.length > 0 ? input.phone : null;

  const userClient = createAuthenticatedSupabaseClient(accessToken);
  const { error } = await userClient
    .from("user_profiles")
    .update({
      full_name: input.fullName,
      phone: phoneValue,
    })
    .eq("id", user.id);

  if (error) {
    throw new ValidationError(error.message);
  }

  await supabaseAdmin.from("audit_logs").insert({
    actor_id: user.id,
    action: "user_profile.updated",
    entity_type: "user_profile",
    entity_id: user.id,
    metadata: { full_name: input.fullName },
  });

  return {
    fullName: input.fullName,
    phone: phoneValue,
  };
}
