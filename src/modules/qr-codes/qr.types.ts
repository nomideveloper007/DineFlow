import type { BranchStatus, QrTokenStatus, RestaurantStatus, TableStatus } from "@/types/domain";

export interface QrTokenRecord {
  id: string;
  restaurantId: string;
  branchId: string;
  tableId: string;
  status: QrTokenStatus;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
  revokedBy: string | null;
}

export interface GeneratedQrResult {
  qrTokenId: string;
  tableId: string;
  branchId: string;
  restaurantId: string;
  status: QrTokenStatus;
  expiresAt: string | null;
  revokedPreviousCount: number;
  /**
   * Returned ONLY once at generation / regeneration time. Never stored in plaintext.
   */
  rawToken: string;
  scanPath: string;
  scanUrl: string;
}

export interface QrLookupRecord {
  id: string;
  restaurantId: string;
  branchId: string;
  tableId: string;
  tokenHash: string;
  status: QrTokenStatus;
  expiresAt: string | null;
  table: {
    id: string;
    tableNumber: string;
    displayName: string;
    capacity: number;
    status: TableStatus;
  };
  branch: {
    id: string;
    name: string;
    address: string | null;
    latitude: number;
    longitude: number;
    geofenceRadiusM: number;
    timezone: string;
    status: BranchStatus;
  };
  restaurant: {
    id: string;
    name: string;
    slug: string;
    status: RestaurantStatus;
  };
}

export type QrValidationFailureReason =
  | "invalid_token"
  | "revoked"
  | "expired"
  | "table_inactive"
  | "branch_inactive"
  | "restaurant_inactive";

export type QrValidationResult =
  | {
      valid: true;
      qr: QrLookupRecord;
    }
  | {
      valid: false;
      reason: QrValidationFailureReason;
      message: string;
      qr?: QrLookupRecord | undefined;
    };
