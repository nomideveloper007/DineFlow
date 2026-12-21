import type { Json } from "@/integrations/supabase/types";

export type JsonObject = { [key: string]: Json | undefined };

export type RestaurantRole = "owner" | "manager" | "staff" | "kitchen";

export type RestaurantStatus = "pending" | "active" | "suspended" | "inactive";

export type BranchStatus = "active" | "inactive";

export type MembershipStatus = "active" | "inactive";

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export interface AuthenticatedUser {
  id: string;
  email: string;
  emailConfirmed: boolean;
  fullName: string;
  phone: string | null;
}

export interface RestaurantMembership {
  id: string;
  restaurantId: string;
  userId: string;
  role: RestaurantRole;
  status: MembershipStatus;
  createdAt: string;
  restaurant: {
    id: string;
    name: string;
    slug: string;
    email: string;
    phone: string | null;
    address: string | null;
    status: RestaurantStatus;
  };
}

export interface AuditLogEntry {
  id: string;
  restaurantId: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: JsonObject;
  createdAt: string;
}
