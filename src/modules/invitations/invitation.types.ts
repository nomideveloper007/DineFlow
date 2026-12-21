import type { EmailDeliveryResult } from "@/lib/email/resend.server";
import type { InvitationStatus, RestaurantRole, RestaurantStatus } from "@/types/domain";

export interface InvitationRecord {
  id: string;
  restaurantId: string;
  email: string;
  role: RestaurantRole;
  status: InvitationStatus;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  restaurant: {
    id: string;
    name: string;
    slug: string;
    status: RestaurantStatus;
  };
}

export type InvitationInvalidReason =
  "not_found" | "expired" | "revoked" | "already_accepted" | "restaurant_inactive";

export type InvitationValidationResult =
  | {
      valid: true;
      invitation: {
        id: string;
        email: string;
        role: RestaurantRole;
        expiresAt: string;
        restaurant: {
          id: string;
          name: string;
          slug: string;
        };
      };
    }
  | {
      valid: false;
      reason: InvitationInvalidReason;
      invitation?:
        | {
            email: string;
            role: RestaurantRole;
            restaurantName: string;
          }
        | undefined;
    };

export interface CreateInvitationResult {
  invitationId: string;
  emailDelivery: EmailDeliveryResult;
}

export interface AcceptInvitationResult {
  restaurantId: string;
  role: RestaurantRole;
}
