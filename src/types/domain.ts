import type { Json } from "@/integrations/supabase/types";

export type JsonObject = { [key: string]: Json | undefined };

export type RestaurantRole = "owner" | "manager" | "staff" | "kitchen";

export type RestaurantStatus = "pending" | "active" | "suspended" | "inactive";

export type BranchStatus = "active" | "inactive";

export type MembershipStatus = "active" | "inactive";

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type TableStatus = "active" | "inactive";

export type QrTokenStatus = "active" | "revoked" | "expired";

export type CustomerSessionStatus =
  "pending_verification" | "active" | "pending_staff_approval" | "rejected" | "expired" | "revoked";

export type SessionVerificationStatus =
  "unverified" | "verified" | "failed" | "staff_approved" | "staff_rejected";

export type GpsCheckStatus =
  | "ok"
  | "permission_denied"
  | "position_unavailable"
  | "timeout"
  | "poor_accuracy"
  | "outside_geofence";

export type SecurityEventSeverity = "low" | "medium" | "high" | "critical";

export type MenuPricingMode = "fixed" | "variant";

export type ModifierSelectionType = "single" | "multiple";

export type DietaryLabel = "vegetarian" | "vegan" | "spicy" | "gluten_free" | "contains_nuts";

export type OrderStatus =
  | "placed"
  | "confirmed"
  | "preparing"
  | "ready"
  | "served"
  | "cancelled";

export type OrderPaymentMethod = "cash_at_table" | "cash_at_counter";

export type OrderPaymentStatus = "pending" | "paid" | "void" | "refunded" | "partially_refunded";

export type PaymentTransactionType = "collection" | "cash_refund";

export type SubscriptionBillingCycle = "monthly" | "yearly";

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "suspended"
  | "cancelled"
  | "expired";

export type SubscriptionPaymentMethod = "bank_transfer" | "cash_deposit" | "manual_invoice";

export type SubscriptionPaymentStatus = "pending_verification" | "approved" | "rejected";

export type StaffRole =
  | "waiter"
  | "floor_staff"
  | "kitchen_staff"
  | "kitchen_manager"
  | "cashier"
  | "restaurant_manager";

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
