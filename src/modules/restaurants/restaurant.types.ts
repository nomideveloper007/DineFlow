import type { EmailDeliveryResult } from "@/lib/email/resend.server";
import type {
  AuditLogEntry,
  BranchStatus,
  InvitationStatus,
  RestaurantRole,
  RestaurantStatus,
} from "@/types/domain";

export interface RestaurantRecord {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string | null;
  address: string | null;
  status: RestaurantStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantListItem extends RestaurantRecord {
  branchCount: number;
  ownerSummary: {
    hasActiveOwner: boolean;
    ownerName: string | null;
    pendingOwnerEmail: string | null;
  };
}

export interface RestaurantDetail {
  restaurant: RestaurantRecord;
  branches: Array<{
    id: string;
    name: string;
    address: string | null;
    latitude: number;
    longitude: number;
    geofenceRadiusM: number;
    timezone: string;
    status: BranchStatus;
    createdAt: string;
    updatedAt: string;
  }>;
  members: Array<{
    id: string;
    userId: string;
    role: RestaurantRole;
    status: "active" | "inactive";
    fullName: string;
    phone: string | null;
    createdAt: string;
  }>;
  invitations: Array<{
    id: string;
    email: string;
    role: RestaurantRole;
    status: InvitationStatus;
    expiresAt: string;
    createdAt: string;
    acceptedAt: string | null;
    revokedAt: string | null;
  }>;
  activityHistory: Array<
    AuditLogEntry & {
      actorName: string | null;
    }
  >;
}

export interface CreateRestaurantResult {
  restaurantId: string;
  branchId: string;
  invitationId: string;
  emailDelivery: EmailDeliveryResult;
}
