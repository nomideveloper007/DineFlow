import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createAuthenticatedSupabaseClient } from "@/lib/authorization/authorization.server";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type { InvitationStatus, RestaurantRole, RestaurantStatus } from "@/types/domain";
import type { AcceptInvitationResult, InvitationRecord } from "./invitation.types";

export interface InvitationRepository {
  findByTokenHash(tokenHash: string): Promise<InvitationRecord | null>;
  findById(invitationId: string): Promise<InvitationRecord | null>;
  listByRestaurant(restaurantId: string): Promise<InvitationRecord[]>;
  markExpired(invitationId: string): Promise<void>;
  createOwnerInvitation(params: {
    actorId: string;
    restaurantId: string;
    email: string;
    tokenHash: string;
    expiresAt: string;
  }): Promise<{ invitationId: string; restaurantName: string }>;
  createManagerInvitation(params: {
    actorId: string;
    restaurantId: string;
    email: string;
    tokenHash: string;
    expiresAt: string;
  }): Promise<{ invitationId: string; restaurantName: string }>;
  revoke(actorId: string, invitationId: string): Promise<void>;
  acceptAtomic(params: {
    tokenHash: string;
    userId: string;
    userEmail: string;
    accessToken?: string | undefined;
  }): Promise<AcceptInvitationResult>;
  createConfirmedUserForInvite(params: {
    email: string;
    password: string;
    fullName: string;
    phone: string | null;
    restaurantId: string;
  }): Promise<{ userId: string }>;
}

type InvitationJoinRow = {
  id: string;
  restaurant_id: string;
  email: string;
  role: string;
  status: string;
  expires_at: string;
  created_by: string;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  restaurants: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
};

function mapInvitationRow(row: InvitationJoinRow): InvitationRecord | null {
  if (!row.restaurants) return null;
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    email: row.email.toLowerCase(),
    role: row.role as RestaurantRole,
    status: row.status as InvitationStatus,
    expiresAt: row.expires_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    acceptedAt: row.accepted_at,
    revokedAt: row.revoked_at,
    restaurant: {
      id: row.restaurants.id,
      name: row.restaurants.name,
      slug: row.restaurants.slug,
      status: row.restaurants.status as RestaurantStatus,
    },
  };
}

export const supabaseInvitationRepository: InvitationRepository = {
  async findByTokenHash(tokenHash: string): Promise<InvitationRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("restaurant_invitations")
      .select(
        "id, restaurant_id, email, role, status, expires_at, created_by, created_at, accepted_at, revoked_at, restaurants ( id, name, slug, status )",
      )
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error || !data) return null;
    return mapInvitationRow(data as unknown as InvitationJoinRow);
  },

  async findById(invitationId: string): Promise<InvitationRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("restaurant_invitations")
      .select(
        "id, restaurant_id, email, role, status, expires_at, created_by, created_at, accepted_at, revoked_at, restaurants ( id, name, slug, status )",
      )
      .eq("id", invitationId)
      .maybeSingle();

    if (error || !data) return null;
    return mapInvitationRow(data as unknown as InvitationJoinRow);
  },

  async listByRestaurant(restaurantId: string): Promise<InvitationRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("restaurant_invitations")
      .select(
        "id, restaurant_id, email, role, status, expires_at, created_by, created_at, accepted_at, revoked_at, restaurants ( id, name, slug, status )",
      )
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return (data as unknown as InvitationJoinRow[])
      .map(mapInvitationRow)
      .filter((inv): inv is InvitationRecord => inv !== null);
  },

  async markExpired(invitationId: string): Promise<void> {
    await supabaseAdmin
      .from("restaurant_invitations")
      .update({ status: "expired" })
      .eq("id", invitationId)
      .eq("status", "pending");
  },

  async createOwnerInvitation(params): Promise<{ invitationId: string; restaurantName: string }> {
    const { data: restaurant, error: restErr } = await supabaseAdmin
      .from("restaurants")
      .select("id, name, status")
      .eq("id", params.restaurantId)
      .maybeSingle();

    if (restErr || !restaurant) {
      throw new NotFoundError("Restaurant not found.");
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("restaurant_invitations")
      .insert({
        restaurant_id: params.restaurantId,
        email: params.email.toLowerCase(),
        role: "owner",
        token_hash: params.tokenHash,
        expires_at: params.expiresAt,
        created_by: params.actorId,
      })
      .select("id")
      .single();

    if (insertErr) {
      if (insertErr.code === "23505") {
        throw new ConflictError("A pending owner invitation already exists for this email.");
      }
      throw insertErr;
    }

    await supabaseAdmin.from("audit_logs").insert({
      restaurant_id: params.restaurantId,
      actor_id: params.actorId,
      action: "invitation.created",
      entity_type: "invitation",
      entity_id: inserted.id,
      metadata: { role: "owner", email: params.email.toLowerCase() },
    });

    return {
      invitationId: inserted.id,
      restaurantName: restaurant.name,
    };
  },

  async createManagerInvitation(params): Promise<{ invitationId: string; restaurantName: string }> {
    const { data: restaurant, error: restErr } = await supabaseAdmin
      .from("restaurants")
      .select("id, name, status")
      .eq("id", params.restaurantId)
      .maybeSingle();

    if (restErr || !restaurant) {
      throw new NotFoundError("Restaurant not found.");
    }

    const { data: invId, error } = await supabaseAdmin.rpc("create_manager_invitation", {
      p_actor_id: params.actorId,
      p_restaurant_id: params.restaurantId,
      p_email: params.email.toLowerCase(),
      p_token_hash: params.tokenHash,
      p_expires_at: params.expiresAt,
    });

    if (error) {
      if (error.code === "23505") {
        throw new ConflictError("A pending manager invitation already exists for this email.");
      }
      throw error;
    }

    return {
      invitationId: String(invId),
      restaurantName: restaurant.name,
    };
  },

  async revoke(actorId: string, invitationId: string): Promise<void> {
    const { error } = await supabaseAdmin.rpc("revoke_restaurant_invitation", {
      p_actor_id: actorId,
      p_invitation_id: invitationId,
    });

    if (error) {
      if (/not found or no longer pending/i.test(error.message)) {
        throw new ValidationError("Invitation is not found or is no longer pending.");
      }
      throw error;
    }
  },

  async acceptAtomic(params): Promise<AcceptInvitationResult> {
    if (!params.accessToken) {
      throw new ValidationError(
        "Authenticated user session token is required to accept invitation.",
      );
    }

    const userClient = createAuthenticatedSupabaseClient(params.accessToken);
    const { data, error } = await userClient.rpc("accept_restaurant_invitation", {
      p_token_hash: params.tokenHash,
    });

    if (error) {
      throw error;
    }

    const payload = data as unknown as { restaurant_id: string; role: string };
    return {
      restaurantId: payload.restaurant_id,
      role: payload.role as RestaurantRole,
    };
  },

  async createConfirmedUserForInvite(params): Promise<{ userId: string }> {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: params.email.toLowerCase(),
      password: params.password,
      email_confirm: true,
      user_metadata: {
        full_name: params.fullName,
        ...(params.phone ? { phone: params.phone } : {}),
      },
    });

    if (error) {
      if (/already been registered|already exists|duplicate/i.test(error.message)) {
        throw new ConflictError(
          "An account already exists for this email address. Switch to 'Sign in with existing account' to accept your invitation.",
        );
      }
      throw new ValidationError(error.message);
    }

    if (!data.user) {
      throw new ValidationError("Failed to create invited account.");
    }

    await supabaseAdmin.from("user_profiles").upsert({
      id: data.user.id,
      full_name: params.fullName,
      phone: params.phone,
    });

    await supabaseAdmin.from("audit_logs").insert({
      restaurant_id: params.restaurantId,
      actor_id: data.user.id,
      action: "user.invited_account_activated",
      entity_type: "user_profile",
      entity_id: data.user.id,
      metadata: { email: params.email.toLowerCase() },
    });

    return { userId: data.user.id };
  },
};
