import type {
  BranchStatus,
  CustomerSessionStatus,
  GpsCheckStatus,
  JsonObject,
  RestaurantStatus,
  SecurityEventSeverity,
  SessionVerificationStatus,
  TableStatus,
} from "@/types/domain";

export interface GuestSessionContext {
  id: string;
  restaurantId: string;
  branchId: string;
  tableId: string;
  qrTokenId: string;
  status: CustomerSessionStatus;
  verificationStatus: SessionVerificationStatus;
  riskScore: number;
  riskReasons: string[];
  expiresAt: string;
  createdAt: string;
  lastActivityAt: string;
  decisionNote: string | null;
  restaurantName: string;
  restaurantSlug: string;
  restaurantStatus?: RestaurantStatus | undefined;
  restaurantOrderingEnabled?: boolean | undefined;
  restaurantLogoUrl?: string | null | undefined;
  restaurantTaxRatePercent?: number | undefined;
  restaurantServiceChargePercent?: number | undefined;
  branchName: string;
  branchAddress: string | null;
  branchLatitude: number;
  branchLongitude: number;
  branchGeofenceRadiusM: number;
  branchTimezone: string;
  branchStatus?: BranchStatus | undefined;
  branchOrderingEnabled?: boolean | undefined;
  tableNumber: string;
  tableDisplayName: string;
  tableCapacity: number;
  tableStatus?: TableStatus | undefined;
}

/**
 * Public-safe guest session payload returned to the customer's browser.
 * Never exposes session_token_hash, internal qr_token_id, or other tenants' IDs.
 */
export interface PublicGuestSessionView {
  sessionId: string;
  status: CustomerSessionStatus;
  verificationStatus: SessionVerificationStatus;
  riskReasons: string[];
  expiresAt: string;
  decisionNote: string | null;
  restaurant: {
    name: string;
    slug: string;
    logoUrl?: string | null | undefined;
    orderingEnabled?: boolean | undefined;
    taxRatePercent?: number | undefined;
    serviceChargePercent?: number | undefined;
  };
  branch: {
    name: string;
    address: string | null;
    geofenceRadiusM: number;
    timezone: string;
    orderingEnabled?: boolean | undefined;
  };
  table: {
    tableNumber: string;
    displayName: string;
    capacity: number;
  };
}

export interface ScanQrSessionResult {
  session: PublicGuestSessionView;
  reusedExistingSession: boolean;
  setCookieHeader?: string | undefined;
}

export interface SecurityEventInput {
  restaurantId?: string | null | undefined;
  branchId?: string | null | undefined;
  tableId?: string | null | undefined;
  sessionId?: string | null | undefined;
  eventType: string;
  severity: SecurityEventSeverity;
  ipHash?: string | null | undefined;
  metadata?: JsonObject | undefined;
}

export interface SessionVerificationRecordInput {
  restaurantId: string;
  branchId: string;
  sessionId: string;
  attemptNumber: number;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  distanceM: number | null;
  geofenceRadiusM: number;
  gpsStatus: GpsCheckStatus;
  result: "verified" | "pending_staff_approval" | "failed";
  riskScore: number;
  riskReasons: string[];
  metadata?: JsonObject | undefined;
}
